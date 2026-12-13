import { execFileSync } from 'node:child_process';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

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

function check(commit) {
  const root = mkdtempSync(join(tmpdir(), 'roleatlas-'));
  try {
    snapshot(root, commit);
    const env = { ...process.env };
    for (const name of git('rev-parse', '--local-env-vars').trim().split(/\r?\n/)) delete env[name];
    Object.assign(env, originalObjects);
    const run = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit', env });
    run('scripts/check-docs.mjs');
    if (commit) {
      const tests = readdirSync(join(root, 'scripts')).filter(f => f.endsWith('.test.mjs'));
      if (!tests.length) throw new Error('검사할 테스트 파일이 없습니다.');
      run('--test', ...tests.map(name => 'scripts/' + name));
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

function remoteCommits(url) {
  if (!url) throw new Error('새 참조의 푸시 대상 URL 필요');
  let refs;
  try {
    refs = runGit(['ls-remote', '--refs', '--heads', '--tags', '--', url],
      { stdio: 'pipe' });
  } catch {
    // The URL can contain credentials.
    throw new Error('푸시 대상 참조 조회 실패');
  }
  // Unknown remote histories cannot safely be subtracted. Check a superset instead.
  const ids = refs.split(/\r?\n/).filter(Boolean).map(line => line.split('\t')[0] + '^{commit}');
  if (!ids.length) return [];
  const objects = runGit(['cat-file', '--batch-check=%(objectname) %(objecttype)'],
    { input: ids.join('\n') + '\n', stdio: 'pipe' });
  return objects.split(/\r?\n/).filter(line => line.endsWith(' commit')).map(line => line.split(' ')[0]);
}

function pushedCommits(input, url) {
  const tips = new Set();
  const bases = new Set();
  let creating = false;
  for (const line of input.split(/\r?\n/).filter(Boolean)) {
    const [, sha, , old] = line.split(' ');
    if (![sha, old].every(id => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id))) {
      throw new Error('푸시 대상 SHA 확인 필요');
    }
    if (/^0+$/.test(sha)) continue;
    tips.add(git('rev-parse', '--verify', sha + '^{commit}').trim());
    if (/^0+$/.test(old)) creating = true;
    else bases.add(git('rev-parse', '--verify', old + '^{commit}').trim());
  }
  if (!tips.size) return tips;
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('푸시 검사에 전체 커밋 이력 필요');
  }
  if (creating) for (const sha of remoteCommits(url)) bases.add(sha);
  const revisions = [...tips, ...[...bases].map(sha => '^' + sha)];
  const range = runGit(['rev-list', '--reverse', '--topo-order', '--stdin'],
    { input: revisions.join('\n') + '\n' });
  // Always check the destination tips, even when publishing another name for an existing commit.
  return new Set([...range.split(/\r?\n/).filter(Boolean), ...tips]);
}

try {
  if (process.argv[2] === 'pre-commit') check();
  else if (process.argv[2] === 'pre-push') {
    for (const sha of pushedCommits(readFileSync(0, 'utf8'), process.argv[3])) {
      console.log('푸시 대상 검사 ' + sha);
      check(sha);
    }
  } else throw new Error('pre-commit 또는 pre-push를 지정하세요.');
} catch (error) {
  console.error('Git 검사 중단', error.message);
  process.exitCode = 1;
}
