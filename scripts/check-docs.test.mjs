import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDocs } from './check-docs.mjs';

const index = 'docs/specs/README.md';
const intentIndex = 'docs/intents/README.md';
const idea = 'docs/intents/accepted/005-dashboard.md';
const file = 'docs/specs/role.md';
const agents = 'AGENTS.md';
const skill = '.agents/skills/roleatlas-intent/SKILL.md';

const decision = '\n## 결정 기록\n- 날짜: 2024-02-29\n- 범위: 직무 선택\n- 이유: 비교 기준 확보';

// Build a separate in-memory project so a test can never change a real decision.
function fixture() {
  const docs = new Map([
    ['README.md', '# RoleAtlas'],
    ['intent.md', '# 기획 초안\n## 검토할 사항'],
    ['ARCHITECTURE.md', '# 구조'],
    [index, '[기획](../../intent.md)'],
    [intentIndex, '## 채택\n[INT-005](accepted/005-dashboard.md)'],
    [idea, '# INT-005 · 대시보드' + decision],
  ]);
  for (const name of ['design-docs/README', 'decisions/README', 'exec-plans/README',
    'exec-plans/active/README', 'exec-plans/completed/README', 'QUALITY', 'SECURITY',
    'DESIGN', 'GLOSSARY', 'templates/intent', 'templates/spec', 'templates/design', 'templates/adr', 'templates/exec-plan']) {
    docs.set('docs/' + name + '.md', '# ' + name);
  }
  const links = [];
  for (const task of ['intent', 'spec', 'design', 'adr', 'exec-plan', 'verify', 'doc-sync']) {
    const name = 'roleatlas-' + task;
    const path = '.agents/skills/' + name + '/SKILL.md';
    docs.set(path, '---\nname: ' + name + '\ndescription: 검사 예시\n---\n# ' + task);
    links.push('[' + name + '](' + path + ')');
  }
  docs.set(agents, links.join('\n'));
  return docs;
}

const spec = '# 직무 선택\n[INT-005](../intents/accepted/005-dashboard.md)\n## 목적\n직무 탐색\n## 핵심 요구사항\n직무 선택';
const check = docs => checkDocs(docs, () => false);

test('기획 항목 수와 관계없이 확정 명세가 없어도 통과한다', () => {
  const docs = fixture();
  docs.delete(idea);
  for (const count of [0, 1, 20]) {
    const links = ['# 개별 기획', '## 논의 중'];
    for (let i = 1; i <= count; i++) {
      const id = String(i).padStart(3, '0');
      docs.set('docs/intents/draft/' + id + '-topic.md', '# INT-' + id + ' · 주제');
      links.push('[INT-' + id + ' · 아이디어](draft/' + id + '-topic.md)');
    }
    docs.set(intentIndex, links.join('\n'));
    assert.deepEqual(check(docs).errors, []);
    assert.equal(check(docs).intents, count);
    assert.equal(check(docs).specs, 0);
  }
});

test('루트, 초안, 기각 문서와 상태 폴더의 안내만으로는 명세의 채택 근거가 되지 않는다', () => {
  const docs = fixture();
  docs.delete(idea);
  docs.set(index, '[직무](role.md)');
  docs.set(intentIndex, '## 논의 중\n[INT-005](draft/005-dashboard.md)\n## 기각\n[INT-006](rejected/006-other.md)');
  docs.set('docs/intents/draft/005-dashboard.md', '# INT-005 · 대시보드');
  docs.set('docs/intents/rejected/006-other.md', '# INT-006 · 기타' + decision);
  docs.set('docs/intents/accepted/README.md', '# 채택');
  for (const path of ['../intent.md', 'intents/draft/005-dashboard.md', 'intents/rejected/006-other.md', 'intents/accepted/README.md']) {
    docs.set(file, spec.replace('intents/accepted/005-dashboard.md', path));
    assert.equal(check(docs).errors.length, 1);
    assert.match(check(docs).errors[0], /채택한 개별 기획/);
  }
});

test('상태 폴더가 달라도 기획 번호는 고유하고 제목과 파일명이 일치해야 한다', () => {
  const docs = fixture();
  docs.set('docs/intents/draft/005-other.md', '# INT-007 · 다른 기획');
  const errors = check(docs).errors;
  for (const problem of ['개별 기획 누락', '기획 번호 중복', '제목에 INT-005']) {
    assert.ok(errors.some(error => error.includes(problem)));
  }
});

test('상태 이동 후 목차가 옛 경로를 참조하면 두 위치를 모두 알려 준다', () => {
  const docs = fixture();
  docs.set('docs/intents/rejected/005-dashboard.md', docs.get(idea));
  docs.delete(idea);
  assert.equal(check(docs).errors.length, 2);
  docs.set(intentIndex, '## 기각\n[INT-005](rejected/005-dashboard.md)');
  assert.deepEqual(check(docs).errors, []);
});

test('명세 추가 후 목차의 직접 링크가 필요하다', () => {
  const docs = fixture();
  docs.set(file, spec);
  docs.set(index, '예시 `[직무](role.md)`');
  assert.deepEqual(check(docs).errors, [index + ': 목차에서 누락 → ' + file]);
  docs.set(index, '[직무](./role.md)');
  assert.deepEqual(check(docs).errors, []);
  assert.equal(check(docs).specs, 1);
});

test('하위 폴더 명세도 기획 원본과 실제 제목이 필요하다', () => {
  const docs = fixture();
  docs.set(index, '[직무](group/role.md)');
  docs.set('docs/specs/group/role.md', '# 직무\n~~~md\n[기획](../../../intent.md)\n## 목적\n## 핵심 요구사항\n~~~');
  assert.equal(check(docs).errors.length, 3);
  docs.set('docs/specs/group/role.md', spec.replace('../intents/', '../../intents/').replaceAll('\n', '\r\n'));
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
  docs.set(skill, docs.get(skill).replace('name: roleatlas-intent', 'name: other'));
  docs.set(agents, docs.get(agents).split('\n').slice(1).join('\n'));
  const { errors } = check(docs);
  assert.equal(errors.length, 4);
  for (const path of ['ARCHITECTURE.md', 'docs/SECURITY.md', skill, agents]) {
    assert.ok(errors.some(e => e.startsWith(path + ':')));
  }
});

test('기획 목차의 모든 직접 링크는 상태와 INT 번호가 맞아야 한다', () => {
  const docs = fixture();
  const link = docs.get(intentIndex);
  for (const wrong of [link.replace('채택', '논의 중'), link.replace('채택', '기각'),
    link.replace('005]', '0050]'), link.replace('INT-005', '제목')]) {
    docs.set(intentIndex, link + '\n' + wrong);
    assert.match(check(docs).errors.join(), /README.md:4 .*필요/);
  }
  docs.set(intentIndex, link.replace('[INT', '### 분류\n[INT'));
  assert.deepEqual(check(docs).errors, []);
});

test('채택과 기각 결정마다 달력 날짜, 범위, 이유를 확인한다', () => {
  for (const state of ['accepted', 'rejected']) {
    const docs = fixture();
    docs.delete(idea);
    const path = idea.replace('accepted', state);
    docs.set(intentIndex, docs.get(intentIndex).replace('accepted', state).replace('채택', state === 'accepted' ? '채택' : '기각'));
    for (const invalid of ['', decision.replace('2024', '2023'), decision.replace('2024', '0000'), decision.replace('02', '13'),
      decision.replace('직무 선택', '<!-- 범위 -->'), decision.replace('비교 기준 확보', '미정'),
      decision.split('- 이유')[0], decision + decision.replace('날짜', '시점')]) {
      docs.set(path, '# INT-005' + invalid);
      assert.match(check(docs).errors.join(), /결정/);
    }
    docs.set(path, '# INT-005' + decision + decision.replace('2024', '2028'));
    assert.deepEqual(check(docs).errors, []);
  }
});

test('목적과 핵심 요구사항에 빈 절, 주석, 예시나 양식 안내만 있으면 실패한다', () => {
  const docs = fixture();
  docs.set(index, '[직무](role.md)');
  const form = readFileSync(new URL('../docs/templates/spec.md', import.meta.url), 'utf8');
  for (const [title, content] of [['목적', '직무 탐색'], ['핵심 요구사항', '직무 선택']]) {
    const guidance = form.split('## ' + title)[1].split('##')[0].trim();
    for (const invalid of ['', '### 부제목', '<!--\n주석\n-->', '- [ ]', '~~~\n예시\n~~~', guidance]) {
      docs.set(file, spec.replace('\n' + content, '\n' + invalid) + '\n## 기타\n다른 절');
      assert.match(check(docs).errors.join(), new RegExp('본문.*' + title));
    }
  }
  docs.set(file, spec.replace('[INT', '![INT'));
  assert.match(check(docs).errors.join(), /채택한 개별 기획/);
});

const design = 'docs/design-docs/topic.md';
const plan = 'docs/exec-plans/active/topic.md';

test('제품 설계와 실행 계획은 각각 개별 명세와 설계에 직접 연결한다', () => {
  const docs = fixture();
  docs.set(index, '[직무](role.md)');
  docs.set(file, spec);
  docs.set(design, '[목차](../specs/README.md)\n<!-- [명세](../specs/role.md) -->');
  docs.set(plan, '[목차](../../design-docs/README.md)\n[명세](../../specs/role.md)');
  assert.equal(check(docs).errors.filter(e => e.includes('직접 링크')).length, 2);
  docs.set(design, '[명세](../specs/role.md)');
  docs.set(plan, '[설계](../../design-docs/topic.md)');
  assert.deepEqual(check(docs).errors, []);
});

test('제품 외 작업도 사용자 요청의 본문이 필요하다', () => {
  const docs = fixture();
  for (const request of ['# 제품 외', '제품 외 사용자 요청: <!-- 설명 -->', '제품 외 사용자 요청: 미정']) {
    docs.set(design, request);
    docs.set(plan, request);
    assert.equal(check(docs).errors.filter(e => e.includes('사용자 요청')).length, 2);
  }
  for (const path of [design, plan]) docs.set(path, '제품 외 사용자 요청: 문서 연결 확인');
  assert.deepEqual(check(docs).errors, []);
});

test('완료한 계획의 검증 기록에 항목과 결과를 모두 요구하고 기존 기록을 보존한다', () => {
  const docs = fixture();
  const path = plan.replace('active', 'completed');
  const request = '제품 외 사용자 요청: 문서 연결 확인';
  const table = '\n## 검증 기록\n| 확인 항목 | 결과 |\n| --- | --- |\n';
  for (const invalid of ['', table, table.replace('---', '항목') + '| 검사 | 통과 |', table + '| | 통과 |', table + '| 회귀 검사 | <!-- 통과 --> |',
    table + '| 회귀 검사 | 미실행 |', table + '| 회귀 검사 | 통과 |\n| 링크 | |']) {
    docs.set(path, request + invalid);
    assert.match(check(docs).errors.join(), /확인 항목과 결과/);
  }
  docs.set(path, request + table + '| 문서 검사 | 48개 통과 |');
  assert.deepEqual(check(docs).errors, []);
  docs.set(path, request + table + '| \x60node scripts/check-docs.mjs\x60 | 48개 통과 |');
  const legacy = 'docs/exec-plans/completed/project-harness.md';
  docs.set(legacy, readFileSync(new URL('../' + legacy, import.meta.url), 'utf8'));
  assert.deepEqual(checkDocs(docs, () => true).errors, []);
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

test('검증 표의 이스케이프된 파이프는 결과 열을 대신하지 않는다', () => {
  const docs = fixture();
  const path = plan.replace('active', 'completed');
  const table = '제품 외 사용자 요청: 문서 연결 확인\n## 검증 기록\n| 확인 항목 | 결과 |\n| --- | --- |\n';
  for (const row of ['| 조회 \\| 정렬 | |', '| 조회 | 정렬 | |', '| 조회 | 결과 \\|']) {
    docs.set(path, table + row);
    assert.match(check(docs).errors.join(), /확인 항목과 결과/);
  }
  for (const row of ['| 조회 \\| 정렬 | 통과 |', '| 조회 | 정렬 \\| 검색 성공 |', '| 조회 \\\\| 통과 |']) {
    docs.set(path, table + row);
    assert.deepEqual(check(docs).errors, []);
  }
});

test('명세의 인라인 코드는 본문으로 읽되 직접 링크를 대신할 수 없다', () => {
  const docs = fixture();
  docs.set(index, '[직무](role.md)');
  docs.set(file, spec.replace('직무 탐색', '\x60roles\x60').replace('\n직무 선택', '\n- \x60GET /roles\x60'));
  assert.deepEqual(check(docs).errors, []);
  docs.set(file, docs.get(file).replace(/\[INT-.+/, '\x60$&\x60'));
  assert.match(check(docs).errors.join(), /채택한 개별 기획/);
});

test('필수 스킬 일곱 경로와 추가 프로젝트 스킬의 형식 및 AGENTS.md 연결을 검사한다', () => {
  const docs = fixture();
  assert.equal(check(docs).skills, 7);

  const docSync = '.agents/skills/roleatlas-doc-sync/SKILL.md';
  docs.delete(docSync);
  assert.ok(check(docs).errors.some(e => e === docSync + ': 필수 문서 없음'));

  const extra = '.agents/skills/roleatlas-extra/SKILL.md';
  const docsWithExtra = fixture();
  docsWithExtra.set(extra, '---\nname: wrong-name\ndescription: 추가 스킬\n---\n# 추가');
  const { errors } = check(docsWithExtra);
  assert.ok(errors.some(e => e.startsWith(extra + ':')));
  assert.ok(errors.some(e => e === 'AGENTS.md: 스킬 연결 누락 → ' + extra));

  docsWithExtra.set(extra, '---\nname: roleatlas-extra\ndescription: 추가 스킬\n---\n# 추가');
  docsWithExtra.set('.agents/skills/roleatlas-extra/references/guide.md', '# 참고 문서');
  docsWithExtra.set(agents, docsWithExtra.get(agents) + '\n[roleatlas-extra](' + extra + ')');
  const ok = check(docsWithExtra);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.skills, 8);
});
