import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  for (const path of ['scripts/hooks.mjs', 'scripts/run-hook.mjs', '.gitattributes', '.githooks/pre-commit', '.githooks/pre-push']) {
    copyFileSync(new URL('../' + path, import.meta.url), join(cwd, path));
    if (path.startsWith('.githooks/')) chmodSync(join(cwd, path), 0o755);
  }
  write('scripts/check-docs.mjs', "import {readFileSync} from 'node:fs'; if (readFileSync('data', 'utf8') !== 'ok') throw Error('invalid document');");
  write('scripts/example.test.mjs', "import {existsSync} from 'node:fs'; if (existsSync('bad-test') || process.env.GIT_DIR) throw Error('test failed');");
  write('data', 'ok');
  git('add', '.');
  function pushHook(url, input) {
    const result = spawnSync(process.execPath, ['scripts/run-hook.mjs', 'pre-push', url],
      { cwd, env, input, encoding: 'utf8' });
    assert.ifError(result.error);
    return result;
  }
  return { git, reject, configure, read, write, pushHook };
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
  write('data', 'invalid');
  git('add', 'data');
  write('data', 'ok');
  const before = git('status', '--porcelain');
  assert.match(reject('commit', '-m', 'invalid'), /invalid document/);
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(git('show', ':data'), 'invalid');
  assert.equal(read('data'), 'ok');
  git('add', 'data');
  write('data', 'unstaged');
  git('commit', '-m', 'valid');
  assert.equal(git('show', 'HEAD:data'), 'ok');
  assert.equal(read('data'), 'unstaged');
  assert.match(git('ls-files', '--eol', '.githooks'), /attr\/text eol=lf/);
});

test('푸시는 참조별 커밋에서 문서와 테스트를 검사하고 삭제와 중복을 제외한다', t => {
  const { git, reject, configure, write, read } = repository(t);
  git('commit', '-m', 'valid');
  git('branch', 'good');
  git('tag', '-a', 'same', '-m', 'alias');
  git('switch', '-c', 'bad-docs');
  write('data', 'invalid');
  git('commit', '-am', 'bad docs');
  git('switch', '-c', 'bad-tests', 'good');
  write('bad-test', 'invalid');
  git('add', '.');
  git('commit', '-m', 'bad tests');
  git('switch', 'main');
  git('commit', '--allow-empty', '-m', 'clean');
  configure('install');
  assert.match(reject('push', 'origin', 'main', 'bad-docs'), /invalid document/);
  assert.match(reject('push', 'origin', 'bad-tests'), /test failed/);
  assert.equal(git('ls-remote', 'origin'), '');
  write('data', 'dirty');
  git('add', 'data');
  write('data', 'unstaged');
  const output = git('push', 'origin', 'good', 'same', 'main');
  assert.equal(git('ls-remote', 'origin', 'refs/heads/main'), git('rev-parse', 'main') + '\trefs/heads/main');
  assert.equal(output.match(/푸시 대상 검사/g)?.length, 2);
  assert.doesNotMatch(git('push', 'origin', ':good'), /푸시 대상 검사/);
  assert.equal(git('push', 'origin', 'main:alias').match(/푸시 대상 검사/g)?.length, 1);
  assert.equal(read('data'), 'unstaged');
  assert.equal(git('show', ':data'), 'dirty');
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

function checkBrokenHistory(t, replace) {
  const { git, reject, configure, write, read } = repository(t);
  git('commit', '-m', 'base');
  git('push', 'origin', 'main');
  const base = git('rev-parse', 'HEAD');
  write('bad-test', 'invalid');
  git('add', 'bad-test');
  git('commit', '-m', 'broken');
  const broken = git('rev-parse', 'HEAD');
  git('rm', 'bad-test');
  git('commit', '-m', 'clean');
  replace?.(git, base, broken, write);
  write('data', 'staged');
  git('add', 'data');
  write('data', 'unstaged');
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
    assert.equal(read('data'), 'unstaged');
  }
  assert.equal(git('replace', '-l'), replacements);
}

test('새 참조와 기존 참조 모두 끝이 정상이어도 미전송 중간 커밋의 실패를 차단한다', t => {
  checkBrokenHistory(t);
});

test('끝 커밋의 부모를 로컬에서 바꿔도 원본 이력의 실패를 차단한다', t => {
  checkBrokenHistory(t, (git, base) => {
    git('replace', '--graft', 'HEAD', base);
    assert.equal(git('rev-parse', 'HEAD^'), base);
  });
});

test('실패한 중간 커밋을 정상 객체로 대체해도 원본 커밋을 검사한다', t => {
  checkBrokenHistory(t, (git, base, broken) => {
    const clean = git('commit-tree', 'HEAD^{tree}', '-p', base, '-m', 'replacement');
    git('replace', broken, clean);
    assert.equal(git('ls-tree', broken, 'bad-test'), '');
  });
});

test('경로를 지정한 커밋은 Git이 전달한 임시 인덱스를 검사한다', t => {
  const { git, reject, configure, write } = repository(t);
  git('commit', '-m', 'base');
  configure('install');
  write('data', 'invalid');
  write('other', 'staged');
  git('add', 'other');
  assert.match(reject('commit', '--only', '-m', 'invalid', '--', 'data'), /invalid document/);
  assert.equal(git('show', ':other'), 'staged');
  assert.equal(git('show', ':data'), 'ok');
  write('data', 'ok');
  git('commit', '-m', 'other');
  assert.equal(git('show', 'HEAD:other'), 'staged');
});

test('혼합 푸시는 실제 push URL의 공통 이력을 빼고 각 중간 커밋과 끝을 한 번씩 검사한다', t => {
  const { git, configure } = repository(t);
  git('commit', '-m', 'base');
  git('init', '--bare', '-q', '../fetch.git');
  git('remote', 'set-url', 'origin', '../fetch.git');
  git('remote', 'set-url', '--push', 'origin', '../remote.git');
  git('branch', 'side');
  git('commit', '--allow-empty', '-m', 'published');
  git('push', 'origin', 'main', 'side');
  const published = git('rev-parse', 'HEAD');
  git('commit', '--allow-empty', '-m', 'middle');
  const middle = git('rev-parse', 'HEAD');
  git('commit', '--allow-empty', '-m', 'tip');
  const tip = git('rev-parse', 'HEAD');
  configure('install');
  const output = git('push', 'origin', 'main:side', 'main:extra');
  assert.ok(!output.includes('푸시 대상 검사 ' + published));
  assert.deepEqual([...output.matchAll(/푸시 대상 검사 ([a-f0-9]+)/g)].map(m => m[1]), [middle, tip]);
});

test('푸시 대상 조회가 실패하거나 기존 원격 객체를 찾을 수 없으면 중단한다', t => {
  const { git, pushHook, write } = repository(t);
  git('commit', '-m', 'base');
  const head = git('rev-parse', 'HEAD');
  const prefix = 'HEAD ' + head + ' refs/heads/main ';
  const unavailable = pushHook('../unavailable.git', prefix + '0'.repeat(head.length) + '\n');
  assert.equal(unavailable.status, 1);
  assert.match(unavailable.stderr, /참조 조회 실패/);
  assert.doesNotMatch(unavailable.stderr, /unavailable/);
  const missing = pushHook('../remote.git', prefix + 'a'.repeat(head.length) + '\n');
  assert.equal(missing.status, 1);
  write('.git/shallow', head + '\n');
  const shallow = pushHook('../remote.git', prefix + '0'.repeat(head.length) + '\n');
  assert.equal(shallow.status, 1);
  assert.match(shallow.stderr, /전체 커밋 이력 필요/);
});

test('파일 대체가 있어도 인덱스와 전송 커밋의 원본 내용을 검사한다', t => {
  const { git, reject, configure, write, read } = repository(t);
  git('commit', '-m', 'base');
  const good = git('rev-parse', 'HEAD:data');
  write('data', 'invalid');
  git('commit', '-am', 'broken');
  const bad = git('rev-parse', 'HEAD:data');
  git('replace', bad, good);
  assert.equal(git('show', 'HEAD:data'), 'ok');
  configure('install');
  const index = git('ls-files', '--stage');
  assert.match(reject('commit', '--allow-empty', '-m', 'still broken'), /invalid document/);
  const output = reject('push', 'origin', 'main');
  assert.match(output, /invalid document/);
  assert.ok(output.includes('푸시 대상 검사 ' + git('rev-parse', 'HEAD')));
  assert.equal(git('ls-files', '--stage'), index);
  assert.equal(read('data'), 'invalid');
  assert.equal(git('ls-remote', 'origin'), '');
  assert.equal(git('show', 'HEAD:data'), 'ok');
});

test('중간 커밋의 트리를 정상 트리로 대체해도 실패를 차단한다', t => {
  checkBrokenHistory(t, (git, base, broken) => {
    git('replace', broken + '^{tree}', 'HEAD^{tree}');
    assert.equal(git('ls-tree', broken, 'bad-test'), '');
  });
});

test('구형 grafts가 중간 커밋을 숨겨도 실제 전송 이력을 검사한다', t => {
  checkBrokenHistory(t, (git, base, broken, write) => {
    git('config', 'advice.graftFileDeprecated', 'false');
    write('.git/info/grafts', git('rev-parse', 'HEAD') + ' ' + base + '\n');
  });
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
  const good = git('rev-parse', ':data');
  const other = git('rev-parse', ':.gitattributes');
  git('replace', good, other);
  configure('install');
  git('commit', '-m', 'valid');
  const tip = git('rev-parse', 'HEAD');
  git('push', 'origin', 'main');
  assert.equal(git('ls-remote', 'origin'), tip + '\trefs/heads/main');
  assert.equal(git('--git-dir=../remote.git', 'show', 'main:data'), 'ok');
  assert.equal(git('show', 'HEAD:data'), read('.gitattributes').trim());
});
