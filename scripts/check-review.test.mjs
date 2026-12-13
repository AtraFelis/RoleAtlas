import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkPullRequest, evaluate } from './check-review.mjs';

const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const policy = { reviewers: [2, 4], users: [3] };

function review(id, record) {
  return { user: { id, type: 'User' }, state: 'APPROVED', commit_id: head,
    submitted_at: '2026-12-13T01:00:00Z', body: JSON.stringify(record) };
}

function sample(overrides = {}) {
  const record = {
    base, sessionsVerified: true, authorAlias: 'one', reviewerAlias: 'two',
    authorModel: 'A', reviewerModel: 'B', findings: '링크와 오탈자 확인', blockers: 0,
    risk: 'wording-only', verdict: 'approve', ...overrides,
  };
  return {
    pr: { number: 9, user: { id: 1 }, state: 'open', draft: false, head: { sha: head }, base: { sha: base }, changed_files: 1 },
    files: [{ filename: 'README.md', status: 'modified' }],
    reviews: [review(2, record)],
    workflow: { id: 1, path: '.github/workflows/harness.yml', head_sha: head, event: 'pull_request', status: 'completed', conclusion: 'success', pull_requests: [{ number: 9 }] },
    required: true,
  };
}

const blocked = input => assert.ok(evaluate(input, policy).length > 0);

test('신뢰한 주체가 별도 세션을 확인한 문구 변경만 사용자 승인 없이 허용한다', () => {
  assert.deepEqual(evaluate(sample(), policy), []);
  assert.ok(evaluate(sample()).length);
  const input = sample();
  input.pr.body = '- [x] 승인';
  input.reviews = [];
  blocked(input);
  for (const patch of [{ user: { id: 1, type: 'User' } }, { user: { id: 99, type: 'User' } },
    { user: { id: 2, type: 'Bot' } }, { commit_id: base }, { body: 'approved' },
    { submitted_at: null }, { state: 'DISMISSED' }]) {
    blocked({ ...input, reviews: [{ ...sample().reviews[0], ...patch }] });
  }
  const own = sample();
  own.pr.user.id = 2;
  blocked(own);
});

test('같은 세션과 원본 확인 누락, 같은 모델의 사유 누락, 오래된 기준과 차단 의견을 거부한다', () => {
  for (const patch of [{ reviewerAlias: ' ONE ' }, { reviewerAlias: '' }, { sessionsVerified: false },
    { reviewerModel: 'A' }, { authorModel: '' }, { findings: '' }, { blockers: 1 }, { verdict: 'hold' }, { base: head }]) {
    blocked(sample(patch));
  }
  assert.deepEqual(evaluate(sample({ reviewerModel: 'A', sameModelReason: '외부 전송 제한' }), policy), []);
  const input = sample();
  input.reviews.push({ user: { id: 7 }, state: 'CHANGES_REQUESTED' });
  blocked(input);
  input.reviews.pop();
  input.reviews.push({ ...review(2, { blockers: 1 }), state: 'COMMENTED' });
  blocked(input);
  input.reviews.pop();
  input.reviews.push({ ...input.reviews[0], state: 'DISMISSED' });
  blocked(input);
  input.reviews.push({ ...sample({ blockers: 1 }).reviews[0], user: { id: 4, type: 'User' } }, sample().reviews[0]);
  blocked(input);
});

test('하네스, 혼합, 미분류와 동작 변경은 최신 사용자 병합 승인을 요구한다', () => {
  const approval = review(3, { base, verdict: 'approve-merge' });
  for (const path of ['AGENTS.md', 'scripts/check-docs.mjs', '.github/workflows/harness.yml',
    '.agents/skills/roleatlas-verify/SKILL.md', 'docs/QUALITY.md', 'dependencies', 'src/main']) {
    const input = sample();
    input.files.push({ filename: path, status: 'modified' });
    input.pr.changed_files++;
    for (const other of [[], [review(3, { base, verdict: 'approve' })], [{ ...approval, commit_id: base }],
      [review(1, { base, verdict: 'approve-merge' })], [review(3, { base: head, verdict: 'approve-merge' })]]) {
      blocked({ ...input, reviews: [...input.reviews, ...other] });
    }
    input.reviews.push(approval);
    assert.deepEqual(evaluate(input, policy), []);
    input.reviews.shift();
    blocked(input);
  }
  for (const risk of [null, 'feature', 'unknown']) blocked(sample({ risk }));
  const renamed = sample();
  renamed.files[0].status = 'renamed';
  blocked(renamed);
});

test('검사 누락, 실패, 실행 중, 다른 PR 또는 커밋과 일부 목록만 가져온 경우에는 보류한다', () => {
  for (const patch of [{ conclusion: 'failure' }, { status: 'queued' }, { head_sha: base },
    { event: 'push' }, { pull_requests: [{ number: 10 }] }]) {
    const input = sample();
    Object.assign(input.workflow, patch);
    blocked(input);
  }
  for (const patch of [{ workflow: null }, { required: false }, { files: [] },
    { reviews: Array(100).fill(sample().reviews[0]) }]) blocked({ ...sample(), ...patch });
  for (const patch of [{ draft: true }, { state: 'closed' }, { changed_files: 2 }]) {
    blocked({ ...sample(), pr: { ...sample().pr, ...patch } });
  }
});

test('CLI는 고정한 저장소에서 원격 근거를 다시 읽고 신뢰 설정이 없으면 보류한다', () => {
  const { pr, files, reviews, workflow } = sample();
  let reads = 0;
  function run(...args) {
    if (args[0] === 'pr') {
      assert.deepEqual(args.slice(1), ['checks', '9', '--repo', 'github.com/AtraFelis/RoleAtlas', '--required']);
      return 'RoleAtlas verification\tpass\t1m';
    }
    const path = args.at(-1);
    assert.ok(path.startsWith('repos/AtraFelis/RoleAtlas/'));
    if (path.includes('/reviews?')) return JSON.stringify(reviews);
    if (path.includes('/files?')) return JSON.stringify(files);
    if (path.includes('/runs?')) return JSON.stringify({ workflow_runs: [workflow, { ...workflow, id: 2, conclusion: 'failure' }] });
    reads++;
    return JSON.stringify(reads === 1 ? pr : { ...pr, head: { sha: base } });
  }
  assert.throws(() => checkPullRequest('input.json', run));
  const errors = checkPullRequest('9', run).join();
  assert.match(errors, /독립 리뷰어/);
  assert.match(errors, /필수 검사/);
  assert.match(errors, /다시 검사/);
  const live = (...args) => {
    if (args.at(-1).includes('/runs?')) return JSON.stringify({ workflow_runs: [workflow] });
    return run(...args);
  };
  reads = 0;
  assert.doesNotMatch(checkPullRequest('9', live).join(), /필수 검사/);
  reads = 0;
  const skipped = (...args) => args[0] === 'pr' ? 'other\tpass\t1m' : live(...args);
  assert.match(checkPullRequest('9', skipped).join(), /필수 검사/);
});

test('CI는 읽기 전용으로 두 이벤트의 대상 커밋에서 문서와 전체 테스트를 수행한다', () => {
  const workflow = readFileSync(new URL('../.github/workflows/harness.yml', import.meta.url), 'utf8');
  for (const required of ['on: [push, pull_request]', 'contents: read', 'persist-credentials: false',
    'RoleAtlas verification', 'github.event.pull_request.head.sha || github.sha',
    'run: node scripts/check-docs.mjs', 'run: node --test scripts/*.test.mjs']) {
    assert.ok(workflow.includes(required));
  }
  assert.doesNotMatch(workflow, /pull_request_target|secrets\.|:\s*write/);
});

test('미제출 리뷰와 일반 의견은 기존 변경 요청을 해제하지 못한다', () => {
  const input = sample();
  const change = { ...review(4, {}), state: 'CHANGES_REQUESTED' };
  for (const patch of [{ state: 'PENDING', submitted_at: null }, { state: 'COMMENTED' },
    { state: 'APPROVED', submitted_at: null }, { state: 'DISMISSED', submitted_at: null },
    { state: 'DISMISSED' }, { state: 'APPROVED', commit_id: base }]) {
    blocked({ ...input, reviews: [...input.reviews, change, { ...change, ...patch }] });
  }
  const pending = { ...input.reviews[0], state: 'PENDING', submitted_at: null };
  assert.deepEqual(evaluate({ ...input, reviews: [...input.reviews, pending] }, policy), []);
});

test('신뢰 리뷰어의 hold는 같은 계정이 제출한 최신 유효 승인으로 해소한다', () => {
  const input = sample();
  const hold = { ...review(4, { verdict: 'hold', blockers: 1 }), state: 'COMMENTED', commit_id: base };
  const approve = { ...input.reviews[0], user: hold.user };
  input.reviews.unshift(hold);
  blocked(input);
  for (const patch of [{ commit_id: base }, { submitted_at: null }, { state: 'DISMISSED' },
    { state: 'COMMENTED' }, { body: '{}' }, { submitted_at: 'invalid' },
    { body: sample({ base: head }).reviews[0].body }]) {
    blocked({ ...input, reviews: [...input.reviews, { ...approve, ...patch }] });
  }
  input.reviews.push(approve);
  assert.deepEqual(evaluate(input, policy), []);
  input.reviews.push({ ...hold, commit_id: head });
  blocked(input);
});
