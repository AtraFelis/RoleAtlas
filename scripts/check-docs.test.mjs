import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDocs } from './check-docs.mjs';

const agents = 'AGENTS.md';
const skill = '.agents/skills/roleatlas-plan/SKILL.md';

// Build a separate in-memory project so a test can never change real docs.
function fixture() {
  const docs = new Map([
    ['README.md', '# RoleAtlas'],
    ['intent.md', '# 기획 초안\n## 검토할 사항'],
    ['ARCHITECTURE.md', '# 구조'],
  ]);
  for (const name of [
    'intents/README', 'specs/README', 'design-docs/README', 'decisions/README',
    'exec-plans/README', 'exec-plans/active/README', 'exec-plans/completed/README',
    'DESIGN', 'SECURITY', 'GLOSSARY',
  ]) {
    docs.set('docs/' + name + '.md', '# ' + name);
  }
  const links = [];
  for (const task of ['plan', 'verify', 'sync']) {
    const name = 'roleatlas-' + task;
    const path = '.agents/skills/' + name + '/SKILL.md';
    docs.set(path, '---\nname: ' + name + '\ndescription: 검사 예시\n---\n# ' + task);
    links.push('[' + name + '](' + path + ')');
  }
  docs.set(agents, links.join('\n'));
  return docs;
}

const check = docs => checkDocs(docs, () => false);

test('필수 문서와 3개 스킬이 갖추어지면 통과한다', () => {
  const result = check(fixture());
  assert.deepEqual(result.errors, []);
  assert.equal(result.skills, 3);
});

test('동결된 기획·명세·설계·실행 계획의 형식 체인 없이도 링크만 유효하면 통과한다', () => {
  const docs = fixture();
  docs.set('docs/intents/accepted/005-dashboard.md', '# 대시보드');
  docs.set('docs/specs/role.md', '# 직무\n## 목적\n');
  docs.set('docs/design-docs/topic.md', '# 설계');
  docs.set('docs/exec-plans/completed/done.md', '# 완료 기록');
  assert.deepEqual(check(docs).errors, []);
});

test('끊어진 파일과 앵커의 위치를 찾고 코드와 외부 URL은 제외한다', () => {
  const docs = fixture();
  docs.set('README.md', [
    '```md', '[예시](a.md)', '```', '[외부](https://example.org)',
    '[기획](intent.md#없는-제목)', '![그림](lost.png)', '[삭제됨](gone.md)',
  ].join('\n'));
  const { errors } = check(docs);
  assert.equal(errors.length, 3);
  for (const line of [5, 6, 7]) assert.ok(errors.some(e => e.startsWith('README.md:' + line + ' ')));
});

test('한글 앵커와 공백을 인코딩한 대상, 제목이 있는 링크를 허용한다', () => {
  const docs = fixture();
  docs.set('README.md', '[기획](intent.md#' + encodeURIComponent('검토할-사항') + ') ![예시](a%20b.png "참고")');
  assert.deepEqual(checkDocs(docs, path => path === 'a b.png').errors, []);
});

test('잘못된 인코딩이나 프로젝트 바깥 링크를 명시한다', () => {
  const docs = fixture();
  docs.set('README.md', '[깨짐](%.md) [외부 파일](../private.txt)');
  assert.equal(checkDocs(docs, () => true).errors.length, 2);
});

test('필수 문서 누락, 비어 있는 문서, 잘못된 스킬과 연결 누락을 진단한다', () => {
  const docs = fixture();
  docs.delete('ARCHITECTURE.md');
  docs.set('docs/SECURITY.md', ' ');
  docs.set(skill, docs.get(skill).replace('name: roleatlas-plan', 'name: other'));
  docs.set(agents, docs.get(agents).split('\n').slice(1).join('\n'));
  const { errors } = check(docs);
  assert.equal(errors.length, 4);
  for (const path of ['ARCHITECTURE.md', 'docs/SECURITY.md', skill, agents]) {
    assert.ok(errors.some(e => e.startsWith(path + ':')));
  }
});

test('인라인 코드 속 주석 기호 뒤의 실제 링크와 오류 위치를 확인한다', () => {
  const docs = fixture();
  docs.set('README.md', '\x60<!--\x60\n[없음](missing.md)');
  assert.match(check(docs).errors.join(), /README.md:2 끊어진 링크/);
});

test('디스크 검사에서 PR 양식을 읽고 다른 숨김 폴더는 순회하지 않는다', t => {
  const root = mkdtempSync(join(tmpdir(), 'roleatlas-docs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = join(root, 'scripts/check-docs.mjs');
  mkdirSync(join(root, 'scripts'));
  copyFileSync(fileURLToPath(new URL('./check-docs.mjs', import.meta.url)), script);
  for (const [file, text] of fixture()) {
    mkdirSync(join(root, file, '..'), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  mkdirSync(join(root, '.github'));
  mkdirSync(join(root, '.other'));
  writeFileSync(join(root, '.other/ignored.md'), '[없음](missing.md)');
  writeFileSync(join(root, '.github/ignored.md'), '[없음](missing.md)');
  const path = '.github/pull_request_template.md';
  writeFileSync(join(root, 'README.md'), '[양식](' + path + ')');
  writeFileSync(join(root, path), '[지침](../AGENTS.md)');
  const checkProject = () => execFileSync(process.execPath, [script], { stdio: 'pipe' });
  checkProject();
  writeFileSync(join(root, path), '[없음](missing.md)');
  assert.throws(checkProject, /pull_request_template.md:1 끊어진 링크/);
});

test('필수 스킬 세 경로와 추가 스킬 및 references 상대 링크를 검사한다', () => {
  const docs = fixture();
  assert.equal(check(docs).skills, 3);

  const sync = '.agents/skills/roleatlas-sync/SKILL.md';
  docs.delete(sync);
  assert.ok(check(docs).errors.some(e => e === sync + ': 필수 문서 없음'));

  const extra = '.agents/skills/roleatlas-extra/SKILL.md';
  const docsWithExtra = fixture();
  docsWithExtra.set(extra, '---\nname: wrong-name\ndescription: 추가 스킬\n---\n# 추가');
  const { errors } = check(docsWithExtra);
  assert.ok(errors.some(e => e.startsWith(extra + ':')));
  assert.ok(errors.some(e => e === 'AGENTS.md: 스킬 연결 누락 → ' + extra));

  docsWithExtra.set(extra, '---\nname: roleatlas-extra\ndescription: 추가 스킬\n---\n# 추가\n[가이드](references/guide.md)');
  docsWithExtra.set('.agents/skills/roleatlas-extra/references/guide.md', '# 참고 문서\n[깨짐](missing.md)');
  docsWithExtra.set(agents, docsWithExtra.get(agents) + '\n[roleatlas-extra](' + extra + ')');
  const badRef = check(docsWithExtra);
  assert.equal(badRef.errors.length, 1);
  assert.match(badRef.errors[0], /guide\.md:2 끊어진 링크/);

  docsWithExtra.set('.agents/skills/roleatlas-extra/references/guide.md', '# 참고 문서\n[지침](../../../../AGENTS.md)');
  const ok = check(docsWithExtra);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.skills, 4);
});

test('동결 문서의 등록된 구버전·이동 링크만 예외 허용하고 다른 깨진 링크는 실패한다', () => {
  const docs = fixture();
  docs.set('intent.md', '[훅](scripts/run-hook.mjs)\n[필터](docs/intents/draft/009-job-filters.md)');
  docs.set('docs/decisions/0001-job-posting-sources.md', '[필터](../intents/draft/009-job-filters.md)');
  assert.deepEqual(check(docs).errors, []);

  docs.set('intent.md', '[훅](scripts/run-hook.mjs)\n[없음](scripts/missing.mjs)');
  docs.set('docs/decisions/0001-job-posting-sources.md', '[없음](../intents/draft/999-missing.md)');
  const { errors } = check(docs);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /intent\.md:2 끊어진 링크 → scripts\/missing\.mjs/);
  assert.match(errors[1], /0001-job-posting-sources\.md:1 끊어진 링크 → \.\.\/intents\/draft\/999-missing\.md/);
});
