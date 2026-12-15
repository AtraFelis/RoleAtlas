import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), 'roleatlas hooks '));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const cwd = join(root, '작업 폴더');
  mkdirSync(cwd);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(GIT_|NODE_TEST_CONTEXT)/i.test(key)));
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = join(root, 'global');
  env.GIT_ALLOW_PROTOCOL = 'file';
  env.TMPDIR = env.TEMP = env.TMP = root;
  function run(success, command, ...args) {
    const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' });
    assert.ifError(result.error);
    const output = result.stdout + result.stderr;
    assert.equal(result.status === 0, success, args.join(' ') + '\n' + output);
    return output.trim();
  }
  const git = (...args) => run(true, 'git', ...args);
  const reject = (...args) => run(false, 'git', ...args);
  const configure = (action, success = true) => run(success, process.execPath, 'scripts/hooks.mjs', action);
  const write = (path, text) => writeFileSync(join(cwd, path), text);
  const read = path => readFileSync(join(cwd, path), 'utf8');
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('init', '-q', '--bare', '../remote.git');
  git('remote', 'add', 'origin', '../remote.git');
  for (const dir of ['scripts', '.githooks']) mkdirSync(join(cwd, dir));
  for (const path of ['scripts/hooks.mjs', 'scripts/run-hook.mjs', 'scripts/change-scope.mjs', '.gitattributes', '.githooks/pre-commit', '.githooks/pre-push']) {
    copyFileSync(new URL('../' + path, import.meta.url), join(cwd, path));
    if (path.startsWith('.githooks/')) chmodSync(join(cwd, path), 0o755);
  }
  write('scripts/check-docs.mjs', "import {readFileSync} from 'node:fs'; if (readFileSync('README.md', 'utf8') !== 'ok') throw Error('invalid document');");
  write('scripts/example.test.mjs', "import {existsSync, writeFileSync} from 'node:fs'; if (process.env.TEST_MARKER) writeFileSync(process.env.TEST_MARKER, 'ran'); if (existsSync('bad-test') || process.env.GIT_DIR) throw Error('test failed');");
  write('README.md', 'ok');
  git('add', '.');
  function pushHook(url, input, remoteName = 'origin') {
    const result = spawnSync(process.execPath, ['scripts/run-hook.mjs', 'pre-push', remoteName, url],
      { cwd, env, input, encoding: 'utf8' });
    assert.ifError(result.error);
    return result;
  }
  return { root, cwd, env, git, reject, configure, read, write, pushHook };
}

test('설치와 복구는 기존 훅, 다른 설정과 설치 후 바뀐 값을 보존한다', t => {
  const { git, reject, configure, write, read } = repository(t);
  const key = 'core.hooksPath';
  for (const scope of ['--global', '--local']) {
    git('config', scope, key, 'custom');
    assert.match(configure('install', false), /hooksPath/);
    assert.equal(git('config', '--get', key), 'custom');
    git('config', scope, '--unset', key);
  }
  configure('install');
  assert.equal(git('config', '--local', '--get', key), '.githooks');
  git('config', '--local', key, 'changed');
  assert.match(configure('remove', false), /설치 기록/);
  assert.equal(git('config', '--get', key), 'changed');
  git('config', '--local', key, '.githooks');
  configure('remove');
  reject('config', '--get', key);
  write('.git/hooks/commit-msg', 'original');
  assert.match(configure('install', false), /기존 Git 훅/);
  assert.equal(read('.git/hooks/commit-msg'), 'original');
  reject('config', '--get', key);
});

test('커밋은 인덱스의 실패만 차단하고 작업 폴더와 스테이징을 보존한다', t => {
  const { git, reject, configure, read, write } = repository(t);
  configure('install');
  write('README.md', 'invalid');
  git('add', 'README.md');
  write('README.md', 'ok');
  const before = git('status', '--porcelain');
  assert.match(reject('commit', '-m', 'invalid'), /invalid document/);
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(git('show', ':README.md'), 'invalid');
  assert.equal(read('README.md'), 'ok');
  git('add', 'README.md');
  write('README.md', 'unstaged');
  git('commit', '-m', 'valid');
  assert.equal(git('show', 'HEAD:README.md'), 'ok');
  assert.equal(read('README.md'), 'unstaged');
  assert.match(git('ls-files', '--eol', '.githooks'), /attr\/text eol=lf/);
});

test('문서 전용 다중 커밋 푸시는 끝 커밋만 문서 검사하고 테스트를 생략하며 삭제와 중복을 제외한다', t => {
  const { root, env, git, configure, write, read } = repository(t);
  git('commit', '-m', 'base');
  git('push', 'origin', 'main');
  git('fetch', 'origin');
  git('branch', 'good');
  git('tag', '-a', 'same', '-m', 'alias');

  // First commit has broken docs; second (tip) fixes docs. Tip-only inspection checks tip once and skips tests.
  write('README.md', 'invalid');
  git('commit', '-am', 'middle bad docs');
  write('README.md', 'ok');
  git('commit', '-am', 'tip valid docs');
  const tip = git('rev-parse', 'main');

  const marker = join(root, 'test-ran');
  env.TEST_MARKER = marker;
  configure('install');

  write('README.md', 'dirty');
  git('add', 'README.md');
  write('README.md', 'unstaged');

  const output = git('push', 'origin', 'good', 'same', 'main');
  assert.equal(git('ls-remote', 'origin', 'refs/heads/main'), tip + '\trefs/heads/main');
  assert.equal(output.match(/푸시 대상 검사/g)?.length, 2);
  assert.match(output, /문서 전용 변경 — 로컬 테스트 생략/);
  assert.equal(existsSync(marker), false);

  assert.doesNotMatch(git('push', 'origin', ':good'), /푸시 대상 검사/);
  assert.equal(git('push', 'origin', 'main:alias').match(/푸시 대상 검사/g)?.length, 1);
  assert.equal(read('README.md'), 'unstaged');
  assert.equal(git('show', ':README.md'), 'dirty');
});

test('코드 변경이나 혼합 변경, 코드 파일의 문서 이름 변경이 포함되면 끝 커밋에서 전체 테스트를 실행한다', t => {
  const { root, env, git, reject, configure, write } = repository(t);
  write('scripts/helper.mjs', 'export const x = 1;\n');
  git('add', 'scripts/helper.mjs');
  git('commit', '-m', 'base');
  git('push', 'origin', 'main');
  git('fetch', 'origin');

  // Earlier commit changes code; tip commit only touches README.md -> mixed change runs tests on tip.
  git('switch', '-c', 'mixed-fail');
  write('bad-test', 'invalid');
  git('add', 'bad-test');
  git('commit', '-m', 'add failing test trigger');
  write('README.md', 'ok');
  git('commit', '--allow-empty', '-m', 'doc tip');

  configure('install');
  assert.match(reject('push', 'origin', 'mixed-fail'), /test failed/);
  assert.equal(git('ls-remote', 'origin', 'refs/heads/mixed-fail'), '');

  // Rename of a code file into a doc file must still trigger tests via --no-renames.
  git('switch', '-c', 'rename-bypass', 'main');
  git('mv', 'scripts/helper.mjs', 'docs-note.md');
  git('commit', '-m', 'rename code to doc');
  const marker = join(root, 'rename-ran');
  env.TEST_MARKER = marker;
  git('push', 'origin', 'rename-bypass');
  assert.equal(existsSync(marker), true);
});

test('다른 원격·직접 URL 푸시와 fetch·push URL 분리에서는 안전하게 전체 테스트를 실행한다', t => {
  const { root, env, git, reject, configure, write } = repository(t);
  git('commit', '-m', 'base');
  git('init', '-q', '--bare', '../mirror.git');
  git('remote', 'add', 'mirror', '../mirror.git');
  git('push', 'mirror', 'main');
  git('fetch', 'mirror');

  // Code commit is pushed to origin (so refs/remotes/origin/main includes it), while mirror lacks it.
  write('bad-test', 'invalid');
  git('add', 'bad-test');
  git('commit', '-m', 'code on origin only');
  git('push', 'origin', 'main');
  git('fetch', 'origin');

  configure('install');
  // New branch to mirror has refs/remotes/origin/main ahead of mirror, so mirror must NOT skip tests.
  assert.match(reject('push', 'mirror', 'main:feature'), /test failed/);
  assert.equal(git('ls-remote', 'mirror', 'refs/heads/feature'), '');

  // Clean commit, then test direct URL push and split fetch/push URLs both fail closed and run tests.
  git('rm', 'bad-test');
  git('commit', '-m', 'clean');
  git('push', 'origin', 'main');
  git('fetch', 'origin');

  git('init', '-q', '--bare', '../direct.git');
  const directMarker = join(root, 'direct-ran');
  env.TEST_MARKER = directMarker;
  git('push', '../direct.git', 'main');
  assert.equal(existsSync(directMarker), true);

  git('init', '-q', '--bare', '../fetch.git');
  git('push', '../fetch.git', 'main');
  git('remote', 'set-url', 'origin', '../fetch.git');
  git('remote', 'set-url', '--push', 'origin', '../remote.git');
  git('fetch', 'origin');
  const splitMarker = join(root, 'split-ran');
  env.TEST_MARKER = splitMarker;
  git('push', 'origin', 'main:split-branch');
  assert.equal(existsSync(splitMarker), true);
});

test('첫 푸시처럼 원격 추적 기준이 없으면 안전하게 전체 테스트를 실행한다', t => {
  const { root, env, git, reject, configure, write } = repository(t);
  git('commit', '-m', 'initial');
  const marker = join(root, 'initial-ran');
  env.TEST_MARKER = marker;
  configure('install');
  git('push', 'origin', 'main');
  assert.equal(existsSync(marker), true);

  write('bad-test', 'invalid');
  git('add', 'bad-test');
  git('commit', '-m', 'broken');
  git('update-ref', '-d', 'refs/remotes/origin/main');
  assert.match(reject('push', 'origin', 'main:other'), /test failed/);
});

test('커밋 예정 트리에서 intent-to-add와 실제 빈 파일을 구분한다', t => {
  const { git, reject, configure, write, read } = repository(t);
  configure('install');
  write('scripts/check-docs.mjs', "import {existsSync} from 'node:fs'; if (!existsSync('asset')) throw Error('missing asset');");
  git('add', 'scripts/check-docs.mjs');
  write('asset', '');
  git('add', '-N', 'asset');
  const before = git('status', '--porcelain');
  assert.match(reject('commit', '-m', 'missing'), /missing asset/);
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(read('asset'), '');
  git('add', 'asset');
  git('commit', '-m', 'included');
  assert.equal(git('ls-tree', '--name-only', 'HEAD', 'asset'), 'asset');
});

function checkBrokenTip(t, replace) {
  const { git, reject, configure, write, read } = repository(t);
  git('commit', '-m', 'base');
  git('push', 'origin', 'main');
  const base = git('rev-parse', 'HEAD');
  git('commit', '--allow-empty', '-m', 'middle');
  write('bad-test', 'invalid');
  git('add', 'bad-test');
  git('commit', '-m', 'broken tip');
  const broken = git('rev-parse', 'HEAD');
  replace?.(git, base, broken, write);
  write('README.md', 'staged');
  git('add', 'README.md');
  write('README.md', 'unstaged');
  const index = git('ls-files', '--stage');
  const replacements = git('replace', '-l');
  configure('install');
  for (const ref of ['main', 'main:other']) {
    const output = reject('push', 'origin', ref);
    assert.match(output, /test failed/);
    assert.ok(output.includes('푸시 대상 검사 ' + broken));
    assert.ok(!output.includes('푸시 대상 검사 ' + base));
    assert.equal(git('ls-remote', 'origin'), base + '\trefs/heads/main');
    assert.equal(git('ls-files', '--stage'), index);
    assert.equal(read('README.md'), 'unstaged');
  }
  assert.equal(git('replace', '-l'), replacements);
}

test('끝 커밋의 부모나 트리를 로컬에서 바꿔도 원본 커밋의 실패를 차단한다', t => {
  checkBrokenTip(t);
  checkBrokenTip(t, (git, base) => {
    git('replace', '--graft', 'HEAD', base);
    assert.equal(git('rev-parse', 'HEAD^'), base);
  });
  checkBrokenTip(t, (git, base, broken) => {
    const clean = git('commit-tree', base + '^{tree}', '-p', base, '-m', 'replacement');
    git('replace', broken, clean);
    assert.equal(git('ls-tree', broken, 'bad-test'), '');
  });
  checkBrokenTip(t, (git, base, broken) => {
    git('replace', broken + '^{tree}', base + '^{tree}');
    assert.equal(git('ls-tree', broken, 'bad-test'), '');
  });
});

test('경로를 지정한 커밋은 Git이 전달한 임시 인덱스를 검사한다', t => {
  const { git, reject, configure, write } = repository(t);
  git('commit', '-m', 'base');
  configure('install');
  write('README.md', 'invalid');
  write('other', 'staged');
  git('add', 'other');
  assert.match(reject('commit', '--only', '-m', 'invalid', '--', 'README.md'), /invalid document/);
  assert.equal(git('show', ':other'), 'staged');
  assert.equal(git('show', ':README.md'), 'ok');
  write('README.md', 'ok');
  git('commit', '-m', 'other');
  assert.equal(git('show', 'HEAD:other'), 'staged');
});

test('잘못된 SHA는 중단하고 로컬에 없는 기존 원격 SHA는 안전하게 테스트를 실행해 검사한다', t => {
  const { root, env, git, pushHook, write } = repository(t);
  git('commit', '-m', 'base');
  const head = git('rev-parse', 'HEAD');
  const invalid = pushHook('../remote.git', 'HEAD not-a-sha refs/heads/main ' + '0'.repeat(head.length) + '\n');
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /푸시 대상 SHA 확인 필요/);

  const marker = join(root, 'missing-old-ran');
  env.TEST_MARKER = marker;
  const missingOld = pushHook('../remote.git', 'HEAD ' + head + ' refs/heads/main ' + 'a'.repeat(head.length) + '\n');
  assert.equal(missingOld.status, 0);
  assert.equal(existsSync(marker), true);

  write('bad-test', 'invalid');
  git('add', 'bad-test');
  git('commit', '-m', 'broken');
  const broken = git('rev-parse', 'HEAD');
  const missingOldBlocked = pushHook('../remote.git', 'HEAD ' + broken + ' refs/heads/main ' + 'a'.repeat(head.length) + '\n');
  assert.equal(missingOldBlocked.status, 1);
});

test('파일 대체가 있어도 인덱스와 전송 커밋의 원본 내용을 검사한다', t => {
  const { git, reject, configure, write, read } = repository(t);
  git('commit', '-m', 'base');
  const good = git('rev-parse', 'HEAD:README.md');
  write('README.md', 'invalid');
  git('commit', '-am', 'broken');
  const bad = git('rev-parse', 'HEAD:README.md');
  git('replace', bad, good);
  assert.equal(git('show', 'HEAD:README.md'), 'ok');
  configure('install');
  const index = git('ls-files', '--stage');
  assert.match(reject('commit', '--allow-empty', '-m', 'still broken'), /invalid document/);
  const output = reject('push', 'origin', 'main');
  assert.match(output, /invalid document/);
  assert.ok(output.includes('푸시 대상 검사 ' + git('rev-parse', 'HEAD')));
  assert.equal(git('ls-files', '--stage'), index);
  assert.equal(read('README.md'), 'invalid');
  assert.equal(git('ls-remote', 'origin'), '');
  assert.equal(git('show', 'HEAD:README.md'), 'ok');
});

test('원본이 정상이면 로컬 파일 대체와 관계없이 정확한 커밋을 전송한다', t => {
  const { git, configure, write, read } = repository(t);
  const checkEnv = `
    if (process.env.GIT_NO_REPLACE_OBJECTS !== '1' || process.env.GIT_GRAFT_FILE !== '') {
      throw Error('local history overrides enabled');
    }
  `;
  for (const path of ['scripts/check-docs.mjs', 'scripts/example.test.mjs']) {
    write(path, read(path) + checkEnv);
    git('add', path);
  }
  const good = git('rev-parse', ':README.md');
  const other = git('rev-parse', ':.gitattributes');
  git('replace', good, other);
  configure('install');
  git('commit', '-m', 'valid');
  const tip = git('rev-parse', 'HEAD');
  git('push', 'origin', 'main');
  assert.equal(git('ls-remote', 'origin'), tip + '\trefs/heads/main');
  assert.equal(git('--git-dir=../remote.git', 'show', 'main:README.md'), 'ok');
  assert.equal(git('show', 'HEAD:README.md'), read('.gitattributes').trim());
});

test('PATH에 node가 없어도 NVM_DIR의 기본 Node를 찾아 훅을 실행한다', t => {
  const { root, cwd, env } = repository(t);
  const nvmDir = join(root, 'nvm');
  const binDir = join(nvmDir, 'versions/node/v99.0.0/bin');
  mkdirSync(binDir, { recursive: true });
  mkdirSync(join(nvmDir, 'alias'), { recursive: true });
  symlinkSync(process.execPath, join(binDir, 'node'));
  writeFileSync(join(nvmDir, 'alias/default'), 'v99.0.0\n');

  const minimalEnv = {
    ...env,
    NVM_DIR: nvmDir,
    PATH: '/usr/local/bin:/usr/bin:/bin',
  };
  const result = spawnSync('sh', ['.githooks/pre-commit'], { cwd, env: minimalEnv, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
