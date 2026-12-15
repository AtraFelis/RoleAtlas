import { execFileSync } from 'node:child_process';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { needsTests } from './change-scope.mjs';

// Local replacements and legacy grafts can hide parents or substitute blob contents.
const originalObjects = { GIT_NO_REPLACE_OBJECTS: '1', GIT_GRAFT_FILE: '' };

function runGit(args, options) {
  return execFileSync('git', ['--no-replace-objects', ...args], {
    encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, ...originalObjects },
    ...options,
  });
}

const git = (...args) => runGit(args);

// Read raw blobs. Neither checkout filters nor unstaged attributes may change the snapshot.
function snapshot(root, commit) {
  // write-tree honors Git's temporary GIT_INDEX_FILE and omits intent-to-add entries.
  const tree = commit ?? git('write-tree').trim();
  const listing = git('ls-tree', '-rz', tree);
  for (const entry of listing.split('\0').filter(Boolean)) {
    const tab = entry.indexOf('\t');
    const path = entry.slice(tab + 1);
    const [mode, , blob] = entry.slice(0, tab).split(' ');
    if (!['100644', '100755'].includes(mode) ||
        path.includes('\\') || path.includes(':') || path.split('/').some(p => !p || p === '.' || p === '..')) {
      throw new Error('일반 파일과 충돌이 해결된 경로만 검사할 수 있습니다. ' + path);
    }
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    const fd = openSync(target, 'wx', mode === '100755' ? 0o755 : 0o644);
    try {
      runGit(['cat-file', 'blob', blob], { stdio: ['ignore', fd, 'inherit'] });
    } finally {
      closeSync(fd);
    }
  }
}

function check(commit, runTests = false) {
  const root = mkdtempSync(join(tmpdir(), 'roleatlas-'));
  try {
    snapshot(root, commit);
    const env = { ...process.env };
    for (const name of git('rev-parse', '--local-env-vars').trim().split(/\r?\n/).filter(Boolean)) delete env[name];
    Object.assign(env, originalObjects);
    const nodeDir = dirname(process.execPath);
    env.PATH = env.PATH ? nodeDir + delimiter + env.PATH : nodeDir;
    const run = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit', env });
    run('scripts/check-docs.mjs');
    if (commit) {
      if (!runTests) {
        console.log('문서 전용 변경 — 로컬 테스트 생략');
        return;
      }
      const tests = readdirSync(join(root, 'scripts')).filter(f => f.endsWith('.test.mjs'));
      if (!tests.length) throw new Error('검사할 테스트 파일이 없습니다.');
      run('--test', ...tests.map(name => 'scripts/' + name));
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

function remoteBaselineCommits(remoteName, remoteUrl) {
  if (!remoteName || !remoteUrl) return null;
  const remotes = git('remote').split(/\r?\n/).filter(Boolean);
  if (!remotes.includes(remoteName)) return null;
  const fetchUrls = git('remote', 'get-url', '--all', '--', remoteName).split(/\r?\n/).filter(Boolean);
  const pushUrls = git('remote', 'get-url', '--push', '--all', '--', remoteName).split(/\r?\n/).filter(Boolean);
  if (!fetchUrls.length || fetchUrls.length !== pushUrls.length ||
      !fetchUrls.every((url, index) => url === pushUrls[index]) ||
      !pushUrls.includes(remoteUrl)) {
    return null;
  }
  const refs = git('for-each-ref', '--format=%(objecttype) %(objectname)', 'refs/remotes/' + remoteName);
  const commits = refs.split(/\r?\n/).filter(line => line.startsWith('commit ')).map(line => line.slice(7));
  return commits.length ? commits : null;
}

function changedFiles(tip, old, remoteName, remoteUrl) {
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') return null;
  if (!/^0+$/.test(old)) {
    try {
      old = git('rev-parse', '--verify', old + '^{commit}').trim();
    } catch {
      return null;
    }
    if (old === tip) return [];
    const output = git('diff', '-z', '--no-renames', '--name-only', old, tip);
    return output.split('\0').filter(Boolean);
  }
  const baseline = remoteBaselineCommits(remoteName, remoteUrl);
  if (!baseline) return null;
  const newCommits = runGit(['rev-list', '--stdin'], {
    input: [tip, ...baseline.map(sha => '^' + sha)].join('\n') + '\n',
  }).split(/\r?\n/).filter(Boolean);
  if (!newCommits.length) return [];
  const output = runGit(['diff-tree', '-z', '--no-commit-id', '--no-renames', '--name-only', '-r', '-m', '--root', '--stdin'],
    { input: newCommits.join('\n') + '\n' });
  return [...new Set(output.split('\0').filter(Boolean))];
}

function pushedTargets(input, remoteName, remoteUrl) {
  const targets = new Map();
  for (const line of input.split(/\r?\n/).filter(Boolean)) {
    const [, sha, , old] = line.split(' ');
    if (![sha, old].every(id => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id))) {
      throw new Error('푸시 대상 SHA 확인 필요');
    }
    if (/^0+$/.test(sha)) continue;
    const tip = git('rev-parse', '--verify', sha + '^{commit}').trim();
    const files = changedFiles(tip, old, remoteName, remoteUrl);
    const runTests = files === null ? true : (files.length > 0 && needsTests(files));
    targets.set(tip, Boolean(targets.get(tip)) || runTests);
  }
  return targets;
}

try {
  if (process.argv[2] === 'pre-commit') check();
  else if (process.argv[2] === 'pre-push') {
    for (const [sha, runTests] of pushedTargets(readFileSync(0, 'utf8'), process.argv[3], process.argv[4])) {
      console.log('푸시 대상 검사 ' + sha);
      check(sha, runTests);
    }
  } else throw new Error('pre-commit 또는 pre-push를 지정하세요.');
} catch (error) {
  console.error('Git 검사 중단', error.message);
  process.exitCode = 1;
}
