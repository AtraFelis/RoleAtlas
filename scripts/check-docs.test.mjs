import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDocs } from './check-docs.mjs';

const index = 'docs/specs/README.md';
const intentIndex = 'docs/intents/README.md';
const idea = 'docs/intents/accepted/005-dashboard.md';
const file = 'docs/specs/role.md';
const agents = 'AGENTS.md';
const skill = '.agents/skills/roleatlas-intent/SKILL.md';

// Build a separate in-memory project so a test can never change a real decision.
function fixture() {
  const docs = new Map([
    ['README.md', '# RoleAtlas'],
    ['intent.md', '# 기획 초안\n## 검토할 사항'],
    ['ARCHITECTURE.md', '# 구조'],
    [index, '[기획](../../intent.md)'],
    [intentIndex, '[INT-005](accepted/005-dashboard.md)'],
    [idea, '# INT-005 · 대시보드'],
  ]);
  for (const name of ['design-docs/README', 'decisions/README', 'exec-plans/README',
    'exec-plans/active/README', 'exec-plans/completed/README', 'QUALITY', 'SECURITY',
    'DESIGN', 'GLOSSARY', 'templates/intent', 'templates/spec', 'templates/design', 'templates/adr', 'templates/exec-plan']) {
    docs.set('docs/' + name + '.md', '# ' + name);
  }
  const links = [];
  for (const task of ['intent', 'spec', 'design', 'adr', 'exec-plan', 'verify']) {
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
    const links = ['# 개별 기획'];
    for (let i = 1; i <= count; i++) {
      const id = String(i).padStart(3, '0');
      docs.set('docs/intents/draft/' + id + '-topic.md', '# INT-' + id + ' · 주제');
      links.push('[아이디어](draft/' + id + '-topic.md)');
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
  docs.set(intentIndex, '[초안](draft/005-dashboard.md) [기각](rejected/006-other.md)');
  docs.set('docs/intents/draft/005-dashboard.md', '# INT-005 · 대시보드');
  docs.set('docs/intents/rejected/006-other.md', '# INT-006 · 기타');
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
  docs.set(intentIndex, '[기각](rejected/005-dashboard.md)');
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
