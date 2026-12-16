import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkPullRequest, evaluate, isSmallCodeWaivable } from './check-review.mjs';

const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const policy = { reviewers: [2, 4], users: [3] };

function review(id, record) {
  return { user: { id, type: 'User' }, state: 'APPROVED', commit_id: head,
    submitted_at: '2026-12-13T01:00:00Z', body: JSON.stringify(record) };
}

function sample(overrides = {}, filename = 'scripts/check-docs.mjs') {
  const record = {
    base, sessionsVerified: true, authorAlias: 'one', reviewerAlias: 'two',
    authorModel: 'A', reviewerModel: 'B', findings: '경계 조건과 테스트 확인', blockers: 0,
    verdict: 'approve', ...overrides,
  };
  return {
    pr: { number: 9, user: { id: 1 }, state: 'open', draft: false, head: { sha: head }, base: { sha: base }, changed_files: 1 },
    files: [{ filename, status: 'modified' }],
    reviews: [review(2, record), review(3, { base, verdict: 'approve-merge' })],
    workflow: { id: 1, path: '.github/workflows/harness.yml', head_sha: head, event: 'pull_request', status: 'completed', conclusion: 'success', pull_requests: [{ number: 9 }] },
    required: true,
  };
}

const blocked = input => assert.ok(evaluate(input, policy).length > 0);

test('일반 문서 변경은 필수 CI 통과와 차단 리뷰 없음만 확인한다', () => {
  const docs = sample({}, 'docs/intents/draft/001-job-collection.md');
  docs.reviews = [];
  docs.files.push({ filename: 'README.md', status: 'modified' }, { filename: 'docs/specs/role.md', status: 'added' });
  docs.pr.changed_files = 3;
  assert.deepEqual(evaluate(docs, policy), []);
  assert.deepEqual(evaluate(docs), []);

  docs.reviews.push({ user: { id: 7 }, state: 'CHANGES_REQUESTED' });
  blocked(docs);
});

test('정책 문서 변경은 독립 리뷰 없이 사용자 검토 승인만 요구한다', () => {
  for (const path of ['AGENTS.md', 'docs/harness.md', 'docs/QUALITY.md',
    'docs/templates/intent.md', '.agents/skills/roleatlas-verify/SKILL.md', '.github/pull_request_template.md']) {
    const input = sample({}, path);
    input.reviews = [review(3, { base, verdict: 'approve-merge' })];
    assert.deepEqual(evaluate(input, policy), []);
    input.reviews = [];
    blocked(input);
    input.reviews = [review(3, { base: head, verdict: 'approve-merge' })];
    blocked(input);
    input.reviews = [review(1, { base, verdict: 'approve-merge' })];
    blocked(input);
  }

  // Mixing general docs with policy doc escalates to policy-doc (user approval required).
  const mixed = sample({}, 'README.md');
  mixed.files.push({ filename: 'AGENTS.md', status: 'modified' });
  mixed.pr.changed_files = 2;
  mixed.reviews = [];
  blocked(mixed);
  mixed.reviews = [review(3, { base, verdict: 'approve-merge' })];
  assert.deepEqual(evaluate(mixed, policy), []);
});

test('실행 코드 변경은 신뢰한 독립 리뷰어의 별도 세션 검토와 사용자 병합 승인을 모두 요구한다', () => {
  assert.deepEqual(evaluate(sample(), policy), []);
  assert.ok(evaluate(sample()).length);

  for (const patch of [{ user: { id: 1, type: 'User' } }, { user: { id: 99, type: 'User' } },
    { user: { id: 2, type: 'Bot' } }, { commit_id: base }, { body: 'approved' },
    { submitted_at: null }, { state: 'DISMISSED' }]) {
    const input = sample();
    input.reviews[0] = { ...input.reviews[0], ...patch };
    blocked(input);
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

test('하네스 코드, 혼합, 미분류와 코드 파일의 문서 이름 변경은 모두 실행 코드 기준을 적용한다', () => {
  const approval = review(3, { base, verdict: 'approve-merge' });
  for (const path of ['scripts/check-docs.mjs', '.github/workflows/harness.yml',
    '.githooks/pre-push', 'dependencies', 'src/main', 'UNKNOWN.md']) {
    const input = sample({}, 'README.md');
    input.files.push({ filename: path, status: 'modified' });
    input.pr.changed_files++;
    for (const other of [[], [review(3, { base, verdict: 'approve' })], [{ ...approval, commit_id: base }],
      [review(1, { base, verdict: 'approve-merge' })], [review(3, { base: head, verdict: 'approve-merge' })]]) {
      blocked({ ...input, reviews: [input.reviews[0], ...other] });
    }
    assert.deepEqual(evaluate(input, policy), []);
    input.reviews.shift();
    blocked(input);
  }

  // Renaming a code file to a general doc must still require full code review + user approval.
  const renameBypass = sample({}, 'README.md');
  renameBypass.files[0] = { filename: 'README.md', previous_filename: 'scripts/a.mjs', status: 'renamed' };
  renameBypass.reviews = [review(3, { base, verdict: 'approve-merge' })];
  blocked(renameBypass);

  const missingPrev = sample({}, 'README.md');
  missingPrev.files[0].status = 'renamed';
  missingPrev.reviews = [review(3, { base, verdict: 'approve-merge' })];
  blocked(missingPrev);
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

// The manual record is supplied privately, never read from the PR itself.
function soloCase(filename = 'scripts/run-hook.mjs') {
  const input = sample({}, filename);
  const owner = { id: 107051266, type: 'User' };
  const repo = { full_name: 'AtraFelis/RoleAtlas', owner };
  input.pr.user = owner;
  input.pr.base.repo = repo;
  input.pr.head.repo = repo;
  const reviewRecord = { ...JSON.parse(input.reviews[0].body), head, number: 9 };
  input.reviews = [];
  const approval = { number: 9, base, head, verdict: 'approve-merge', source: '사용자 대화의 병합 승인' };
  const run = (...args) => {
    const path = args.at(-1);
    if (args[0] === 'pr') return 'RoleAtlas verification\tpass\t1m';
    if (path === 'user') return JSON.stringify(owner);
    if (path.includes('/files?')) return JSON.stringify(input.files);
    if (path.includes('/reviews?')) return JSON.stringify(input.reviews);
    if (path.includes('/runs?')) return JSON.stringify({ workflow_runs: [input.workflow] });
    return JSON.stringify(input.pr);
  };
  return { input, reviewRecord, approval, run };
}

test('1인 운영에서 일반 문서는 별도 기록 없이, 정책 문서는 사용자 검토 승인만으로 통과한다', () => {
  const docs = soloCase('README.md');
  docs.input.pr.body = JSON.stringify(docs.reviewRecord);
  assert.deepEqual(checkPullRequest('9', docs.run, {}), []);

  const policyDoc = soloCase('AGENTS.md');
  assert.ok(checkPullRequest('9', policyDoc.run, {}).length);
  assert.deepEqual(checkPullRequest('9', policyDoc.run, { approval: policyDoc.approval }), []);
});

test('1인 운영의 실행 코드 변경에는 별도 세션 검토와 사용자 병합 승인 근거가 모두 필요하다', () => {
  const { input, reviewRecord, approval, run } = soloCase();
  input.pr.body = JSON.stringify({ review: reviewRecord, approval });
  assert.ok(checkPullRequest('9', run).length);
  assert.deepEqual(checkPullRequest('9', run, { review: reviewRecord, approval }), []);
  for (const patch of [{ number: 8 }, { base: head }, { head: base }, { reviewerAlias: ' ONE ' },
    { sessionsVerified: false }, { reviewerModel: 'A' }, { blockers: 1 }, { verdict: 'hold' }]) {
    assert.ok(checkPullRequest('9', run, { review: { ...reviewRecord, ...patch }, approval }).length);
  }
  for (const patch of [{ number: 8 }, { base: head }, { head: base }, { verdict: 'start' }, { source: ' ' }]) {
    assert.ok(checkPullRequest('9', run, { review: reviewRecord, approval: { ...approval, ...patch } }).length);
  }
  assert.ok(checkPullRequest('9', run, { review: reviewRecord }).length);
  assert.ok(checkPullRequest('9', run, { approval }).length);
});

test('1인 운영에서 계정·저장소·CI·리뷰 차단 조건을 우회할 수 없다', () => {
  const { input, reviewRecord: review, approval, run } = soloCase();
  const record = { review, approval };
  const replace = (method, value) => (...args) => args[0] === method || args.at(-1) === method ? value : run(...args);
  for (const user of [{ id: 1, type: 'User' }, { id: 107051266, type: 'Bot' }]) {
    assert.ok(checkPullRequest('9', replace('user', JSON.stringify(user)), record).length);
  }
  for (const checks of ['other\tpass', 'RoleAtlas verification\tfail']) {
    assert.ok(checkPullRequest('9', replace('pr', checks), record).length);
  }
  const denied = () => assert.ok(checkPullRequest('9', run, record).length);
  input.pr.draft = true; denied(); input.pr.draft = false;
  input.workflow.conclusion = 'failure'; denied(); input.workflow.conclusion = 'success';
  input.reviews.push({ user: { id: 77 }, state: 'CHANGES_REQUESTED' }); denied();
  input.reviews = [{ user: input.pr.user, state: 'COMMENTED', body: '{"verdict":"hold"}' }]; denied();
  const release = { user: input.pr.user, state: 'COMMENTED', commit_id: base,
    submitted_at: '2026-12-13T02:00:00Z', body: JSON.stringify({ base, verdict: 'release-hold', blockers: 0 }) };
  input.reviews.push(release);
  denied();
  release.commit_id = head;
  assert.deepEqual(checkPullRequest('9', run, record), []);
  assert.ok(checkPullRequest('9', run, { approval }).length);
  input.pr.head.repo = { full_name: 'other/RoleAtlas' }; denied();
  input.pr.head.repo = input.pr.base.repo;
  input.pr.user = { id: 7, type: 'User' }; denied();
});

test('소규모 일반 실행 코드는 하네스·CI·보안 경로 제외와 파일·줄 수 상한 및 비보안 확인을 충족할 때만 사용자 선택으로 독립 리뷰를 면제한다', () => {
  const small = soloCase('.gitignore');
  small.input.files = [{ filename: '.gitignore', status: 'modified', additions: 3, deletions: 0, changes: 3 }];
  const waivedApproval = {
    ...small.approval,
    skipIndependentReview: true,
    securitySensitive: false,
    skipReason: '사용자 직접 검토 후 단독 승인',
  };
  assert.equal(isSmallCodeWaivable(small.input.files), true);
  assert.deepEqual(checkPullRequest('9', small.run, { approval: waivedApproval }), []);

  // Multi-account mode also honors valid small-code waiver from trusted user, while blocking invalid waivers.
  const multi = sample({}, '.gitignore');
  multi.files = [{ filename: '.gitignore', status: 'modified', additions: 3, deletions: 0, changes: 3 }];
  multi.reviews = [review(3, { base, verdict: 'approve-merge', skipIndependentReview: true, securitySensitive: false, skipReason: '직접 검토 완료' })];
  assert.deepEqual(evaluate(multi, policy), []);
  multi.reviews = [review(3, { base, verdict: 'approve-merge', skipIndependentReview: true, securitySensitive: false, skipReason: ' ' })];
  blocked(multi);
  multi.reviews = [review(3, { base, verdict: 'approve-merge', skipIndependentReview: true, securitySensitive: true, skipReason: '직접 검토 완료' })];
  blocked(multi);

  // Boundary: 2 files and 30 changed lines pass.
  small.input.files = [
    { filename: '.gitignore', status: 'modified', additions: 10, deletions: 5, changes: 15 },
    { filename: 'backend/App.java', status: 'modified', additions: 10, deletions: 5, changes: 15 },
  ];
  small.input.pr.changed_files = 2;
  assert.deepEqual(checkPullRequest('9', small.run, { approval: waivedApproval }), []);

  // Exceeding 30 changed lines or 2 files requires independent review.
  small.input.files[1] = { filename: 'backend/App.java', status: 'modified', additions: 11, deletions: 5, changes: 16 };
  assert.ok(checkPullRequest('9', small.run, { approval: waivedApproval }).length);

  small.input.files = [
    { filename: 'a.txt', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'b.txt', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'c.txt', status: 'modified', additions: 1, deletions: 0, changes: 1 },
  ];
  small.input.pr.changed_files = 3;
  assert.ok(checkPullRequest('9', small.run, { approval: waivedApproval }).length);

  // Harness scripts, hooks, CI, security/auth/secrets paths, and renames from protected paths are never waivable even at 1 line.
  small.input.pr.changed_files = 1;
  for (const file of [
    { filename: 'scripts/check-review.mjs', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: '.githooks/pre-commit', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: '.github/workflows/harness.yml', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'README.md', previous_filename: 'scripts/check-docs.mjs', status: 'renamed', additions: 1, deletions: 0, changes: 1 },
    { filename: 'backend/src/main/java/auth/AuthHandler.java', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'backend/SecurityConfig.java', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'backend/JwtFilter.java', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'config/secrets.yml', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: '.env.example', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'certs/server.pem', status: 'modified', additions: 1, deletions: 0, changes: 1 },
    { filename: 'backend/App.java', previous_filename: 'backend/AuthHandler.java', status: 'renamed', additions: 1, deletions: 0, changes: 1 },
  ]) {
    small.input.files = [file];
    assert.equal(isSmallCodeWaivable(small.input.files), false);
    assert.ok(checkPullRequest('9', small.run, { approval: waivedApproval }).length);
  }

  // Binary 0-line changes, missing line counts, mismatched changes, blank reason, missing/true securitySensitive, or CI failures are blocked.
  for (const badFiles of [
    [{ filename: 'blob.bin', status: 'added', additions: 0, deletions: 0, changes: 0 }],
    [{ filename: '.gitignore', status: 'modified' }],
    [{ filename: '.gitignore', status: 'modified', additions: 2, deletions: 0, changes: 3 }],
    [
      { filename: '.gitignore', status: 'modified', additions: 2, deletions: 0, changes: 2 },
      { filename: 'sneaky.bin', status: 'added', additions: 0, deletions: 0, changes: 0 },
    ],
  ]) {
    small.input.files = badFiles;
    small.input.pr.changed_files = badFiles.length;
    assert.ok(checkPullRequest('9', small.run, { approval: waivedApproval }).length);
  }

  small.input.files = [{ filename: '.gitignore', status: 'modified', additions: 2, deletions: 0, changes: 2 }];
  small.input.pr.changed_files = 1;
  assert.ok(checkPullRequest('9', small.run, { approval: { ...waivedApproval, skipReason: '' } }).length);
  assert.ok(checkPullRequest('9', small.run, { approval: { ...waivedApproval, skipIndependentReview: false } }).length);
  assert.ok(checkPullRequest('9', small.run, { approval: { ...waivedApproval, securitySensitive: true } }).length);
  const withoutFlag = { ...waivedApproval };
  delete withoutFlag.securitySensitive;
  assert.ok(checkPullRequest('9', small.run, { approval: withoutFlag }).length);
  small.input.workflow.conclusion = 'failure';
  assert.ok(checkPullRequest('9', small.run, { approval: waivedApproval }).length);
});
