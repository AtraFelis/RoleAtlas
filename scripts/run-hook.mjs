import { execFileSync } from 'node:child_process';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

// Read raw blobs. Neither checkout filters nor unstaged attributes may change the snapshot.
function snapshot(root, commit) {
  const listing = commit ? git('ls-tree', '-rz', commit) : git('ls-files', '--stage', '-z');
  for (const entry of listing.split('\0').filter(Boolean)) {
    const tab = entry.indexOf('\t');
    const path = entry.slice(tab + 1);
    const [mode, second, third] = entry.slice(0, tab).split(' ');
    if (!['100644', '100755'].includes(mode) || (!commit && third !== '0') ||
        path.includes('\\') || path.includes(':') || path.split('/').some(p => !p || p === '.' || p === '..')) {
      throw new Error('일반 파일과 충돌이 해결된 경로만 검사할 수 있습니다. ' + path);
    }
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    const fd = openSync(target, 'wx', mode === '100755' ? 0o755 : 0o644);
    try {
      execFileSync('git', ['cat-file', 'blob', commit ? third : second], { stdio: ['ignore', fd, 'inherit'] });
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

function pushedCommits(input) {
  const commits = new Set();
  for (const line of input.split(/\r?\n/).filter(Boolean)) {
    const [, sha] = line.split(' ');
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha)) throw new Error('푸시 대상 SHA 확인 필요');
    if (!/^0+$/.test(sha)) commits.add(git('rev-parse', '--verify', sha + '^{commit}').trim());
  }
  return commits;
}

try {
  if (process.argv[2] === 'pre-commit') check();
  else if (process.argv[2] === 'pre-push') {
    for (const sha of pushedCommits(readFileSync(0, 'utf8'))) {
      console.log('푸시 대상 검사 ' + sha);
      check(sha);
    }
  } else throw new Error('pre-commit 또는 pre-push를 지정하세요.');
} catch (error) {
  console.error('Git 검사 중단', error.message);
  process.exitCode = 1;
}
