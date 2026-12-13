import { execFileSync, spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const path = '.githooks';
const key = 'core.hooksPath';

function configured(...scope) {
  const result = spawnSync('git', ['config', ...scope, '--get-all', key], { encoding: 'utf8' });
  if (result.status === 1) return null;
  if (result.status !== 0) throw result.error ?? new Error(result.stderr);
  return result.stdout.replace(/\r?\n$/, '');
}

function main(action) {
  if (git('rev-parse', '--show-prefix')) throw new Error('저장소 루트에서 실행하세요.');
  const common = git('rev-parse', '--git-common-dir');
  const marker = join(common, 'roleatlas-hooks-installed');
  if (action === 'remove') {
    if (configured('--local') !== path || configured() !== path || !existsSync(marker) ||
        readFileSync(marker, 'utf8') !== path) throw new Error('설치 기록과 현재 설정이 일치하지 않습니다.');
    git('config', '--local', '--unset', key);
    unlinkSync(marker);
    return;
  }
  if (action !== 'install') throw new Error('install 또는 remove를 지정하세요.');
  if (configured() !== null || existsSync(marker)) throw new Error('기존 hooksPath 또는 설치 기록을 확인하세요.');
  const hooks = join(common, 'hooks');
  if (existsSync(hooks) && readdirSync(hooks).some(name => !name.endsWith('.sample'))) {
    throw new Error('기존 Git 훅이 있습니다.');
  }
  for (const hook of ['pre-commit', 'pre-push']) {
    const file = join(path, hook);
    accessSync(file, constants.X_OK);
    if (readFileSync(file, 'utf8').includes('\r')) throw new Error(file + ' LF 확인 필요');
  }
  writeFileSync(marker, path, { flag: 'wx' });
  try {
    git('config', '--local', key, path);
  } catch (error) {
    unlinkSync(marker);
    throw error;
  }
}

try {
  main(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
