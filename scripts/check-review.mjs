import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyFiles } from './change-scope.mjs';

// Only a separately approved policy change in the trusted checkout may populate these IDs.
const trust = { reviewers: [], users: [] };
const soloOwner = 107051266; // AtraFelis, independently checked via gh api user.
const repository = 'AtraFelis/RoleAtlas';
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const SMALL_CODE_MAX_FILES = 2;
const SMALL_CODE_MAX_LINES = 30;
const PROTECTED_CODE = /^(?:scripts|\.githooks|\.github)\//;
const SENSITIVE_CODE = /(?:^|\/)\.env(?:\.|$)|\.(?:pem|key|p12|pfx|jks|crt|cer|keystore)$|(?:auth|oauth|oidc|jwt|security|secret|credential|password|passwd|apikey|api[_-]?key|csrf|cors|crypto|cipher|rbac)/i;

function evidence(review) {
  try {
    // Parse only a submitted GitHub review from an authorized account.
    return JSON.parse(review.body);
  } catch {
    return null;
  }
}

function independent(record, base) {
  return record?.base === base && record.sessionsVerified === true &&
    text(record.authorAlias) && text(record.reviewerAlias) &&
    record.authorAlias.trim().toLowerCase() !== record.reviewerAlias.trim().toLowerCase() &&
    text(record.authorModel) && text(record.reviewerModel) &&
    (record.authorModel.trim().toLowerCase() !== record.reviewerModel.trim().toLowerCase() ||
      text(record.sameModelReason)) &&
    text(record.findings) && record.blockers === 0 && record.verdict === 'approve';
}

function changedPaths(files) {
  if (!Array.isArray(files) || !files.length) return [];
  return files.flatMap(file => {
    if (!file || typeof file.filename !== 'string') return [''];
    if (file.status === 'renamed' && !text(file.previous_filename)) return [''];
    return file.previous_filename ? [file.filename, file.previous_filename] : [file.filename];
  });
}

function validPath(path) {
  return typeof path === 'string' && path.length > 0 && !path.includes('\\') &&
    !path.split('/').some(part => !part || part === '.' || part === '..');
}

export function isSmallCodeWaivable(files) {
  if (!Array.isArray(files) || !files.length || files.length > SMALL_CODE_MAX_FILES) return false;
  const paths = changedPaths(files);
  if (!paths.length || paths.some(path => !validPath(path) || PROTECTED_CODE.test(path) || SENSITIVE_CODE.test(path))) {
    return false;
  }
  let totalLines = 0;
  for (const file of files) {
    const { additions, deletions, changes, patch } = file ?? {};
    if (!Number.isSafeInteger(additions) || additions < 0 ||
        !Number.isSafeInteger(deletions) || deletions < 0) return false;
    const lines = additions + deletions;
    if (changes !== undefined && changes !== lines) return false;
    if (lines === 0 && typeof patch !== 'string') return false;
    totalLines += lines;
  }
  return totalLines >= 1 && totalLines <= SMALL_CODE_MAX_LINES;
}

function hasValidWaiver(approval, files) {
  return approval?.skipIndependentReview === true && approval.securitySensitive === false &&
    text(approval.skipReason) && isSmallCodeWaivable(files);
}

// Manual reconciliation only. A record is not proof of a human decision or of a session.
function checkSolo({ actor, record }, pr, files, tier, errors) {
  const owner = user => user?.type === 'User' && user.id === soloOwner;
  if (!owner(actor) || !owner(pr.user) || !owner(pr.base.repo?.owner) ||
      pr.base.repo.full_name !== repository || pr.head.repo?.full_name !== repository) {
    errors.push('1인 운영은 저장소 소유자 본인의 동일 저장소 PR에서만 사용 가능');
  }
  if (tier === 'docs-only') return;
  const matches = item => item?.number === pr.number && item.base === pr.base.sha && item.head === pr.head.sha;
  const { review, approval } = record ?? {};
  const approvalOk = matches(approval) && approval.verdict === 'approve-merge' && text(approval.source);
  if (tier === 'code' && (!matches(review) || !independent(review, pr.base.sha))) {
    if (approval?.skipIndependentReview === true) {
      if (!approvalOk || !hasValidWaiver(approval, files)) {
        errors.push('소규모 실행 코드 면제 조건(하네스·CI·보안/인증/비밀값 제외, 파일 2개 이하, 변경 30줄 이하, 비보안 확인 및 면제 사유) 미충족으로 별도 세션 검토 필요');
      }
    } else {
      errors.push('동일 PR과 최신 커밋에 대한 별도 세션 검토 원본 확인 필요');
    }
  }
  if (!approvalOk) {
    errors.push(tier === 'policy-doc'
      ? '정책 문서 변경에 사용자 검토 승인과 원본 출처 필요'
      : '실행 코드 또는 미분류 변경에 사용자 병합 승인과 원본 출처 필요');
  }
}

export function evaluate({ pr, files, reviews, workflow, required }, policy = trust, solo = null) {
  const head = pr.head.sha;
  const base = pr.base.sha;
  const author = pr.user.id;
  const errors = [];
  if (!sha(head) || !sha(base) || !Number.isSafeInteger(author) || pr.state !== 'open' || pr.draft !== false) {
    errors.push('병합 가능한 공개 PR과 기준 및 대상 SHA 확인 필요');
  }
  if (!Array.isArray(files) || !files.length || files.length !== pr.changed_files || reviews.length >= 100) {
    errors.push('변경 파일 또는 리뷰 전체 목록 확인 필요');
  }
  if (required !== true || workflow?.head_sha !== head || workflow.event !== 'pull_request' ||
      workflow.status !== 'completed' || workflow.conclusion !== 'success' ||
      !workflow.pull_requests?.some(item => item.number === pr.number)) {
    errors.push('최신 PR 워크플로와 원격 필수 검사 통과 필요');
  }

  const tier = classifyFiles(changedPaths(files));

  // GitHub returns reviews in chronological order. A draft cannot replace a submitted verdict.
  const latest = new Map();
  const holds = new Set();
  for (const review of reviews) {
    const id = review.user.id;
    if (review.state === 'COMMENTED') {
      const note = evidence(review);
      if ((policy.reviewers.includes(id) || (solo && id === soloOwner)) &&
          (note?.blockers > 0 || note?.verdict === 'hold')) {
        holds.add(id);
      } else if (solo && id === soloOwner && review.user.type === 'User' &&
          review.commit_id === head && note?.base === base && note.verdict === 'release-hold' &&
          note.blockers === 0 && text(review.submitted_at) && Number.isFinite(Date.parse(review.submitted_at))) {
        holds.delete(id);
      }
      continue;
    }
    if (review.state === 'CHANGES_REQUESTED') {
      latest.set(id, review);
      continue;
    }
    if (!text(review.submitted_at) || !Number.isFinite(Date.parse(review.submitted_at))) continue;
    if (review.state === 'DISMISSED') {
      // Dismissal invalidates an approval, not a separate outstanding request for changes.
      if (latest.get(id)?.state === 'APPROVED') latest.delete(id);
      continue;
    }
    if (review.state !== 'APPROVED' || review.commit_id !== head) continue;
    latest.set(id, review);
    if (holds.has(id) && review.user.type === 'User' && independent(evidence(review), base)) {
      holds.delete(id);
    }
  }
  if (holds.size) errors.push('차단 의견 해결 필요');
  const approved = [];
  for (const [id, review] of latest) {
    if (review.state === 'CHANGES_REQUESTED') errors.push('차단 리뷰 해결 필요');
    if (id === author || review.user.type !== 'User' || review.state !== 'APPROVED') continue;
    const record = evidence(review);
    if (tier === 'code' && policy.reviewers.includes(id) && !independent(record, base)) {
      errors.push('리뷰 판정과 차단 의견 확인 필요');
    }
    approved.push({ id, record });
  }
  if (solo) {
    checkSolo(solo, pr, files, tier, errors);
    return errors;
  }
  if (tier === 'docs-only') return errors;
  const userApprovals = approved.filter(({ id, record }) => policy.users.includes(id) &&
    !policy.reviewers.includes(id) && record?.base === base && record.verdict === 'approve-merge');
  if (tier === 'code') {
    const reviewers = approved.filter(({ id, record }) =>
      policy.reviewers.includes(id) && independent(record, base));
    const waived = userApprovals.some(({ record }) => hasValidWaiver(record, files));
    if (!reviewers.length && !waived) errors.push('신뢰하는 독립 리뷰어의 최신 커밋 원본 세션 확인 필요');
  }
  if (!userApprovals.length) {
    errors.push(tier === 'policy-doc'
      ? '정책 문서 변경에 사용자 검토 승인 필요'
      : '실행 코드 또는 미분류 변경에 사용자 병합 승인 필요');
  }
  return errors;
}

function gh(...args) {
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

export function checkPullRequest(number, run = gh, manualRecord = undefined) {
  if (!/^[1-9]\d*$/.test(number)) throw new Error('PR 번호 필요');
  const api = path => JSON.parse(run('api', '--hostname', 'github.com', 'repos/' + repository + '/' + path));
  const path = 'pulls/' + number;
  const pr = api(path);
  if (pr.number !== Number(number) || !sha(pr.head.sha)) throw new Error('대상 PR 확인 필요');
  const files = api(path + '/files?per_page=100');
  const reviews = api(path + '/reviews?per_page=100');
  const runs = api('actions/runs?event=pull_request&head_sha=' + pr.head.sha + '&per_page=100');
  const workflow = runs.workflow_runs.filter(r => r.path === '.github/workflows/harness.yml' &&
    r.pull_requests.some(p => p.number === pr.number))
    .sort((a, b) => b.id - a.id)[0];
  // gh exits nonzero for failing or pending required checks. Require the named job too.
  const checks = run('pr', 'checks', number, '--repo', 'github.com/' + repository, '--required');
  const rows = checks.trim().split(/\r?\n/).map(line => line.split('\t'));
  const required = rows.some(([name]) => name === 'RoleAtlas verification') &&
    rows.every(([, status]) => status === 'pass');
  const solo = manualRecord === undefined ? null : {
    actor: JSON.parse(run('api', '--hostname', 'github.com', 'user')),
    record: manualRecord,
  };
  const errors = evaluate({ pr, files, reviews, workflow, required }, trust, solo);
  const current = api(path);
  if (current.head.sha !== pr.head.sha || current.base.sha !== pr.base.sha ||
      current.state !== pr.state || current.draft !== pr.draft) errors.push('PR 변경 후 다시 검사 필요');
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , number, mode, ...extra] = process.argv;
    if (extra.length || (mode !== undefined && mode !== '--solo')) throw new Error('사용법 확인 필요');
    let manual;
    if (mode === '--solo') {
      const raw = readFileSync(0, 'utf8');
      manual = raw.trim() ? JSON.parse(raw) : {};
    }
    const errors = checkPullRequest(number, gh, manual);
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else if (manual) {
      console.log('원격 검사와 수동 기록의 조건 일치. 원본 세션과 사용자 의사를 직접 확인한 뒤 병합하세요.');
    } else console.log('리뷰와 검사 근거 확인 완료. 병합 직전 SHA를 다시 대조하세요.');
  } catch {
    console.error('병합 보류. PR 번호, 수동 기록 형식, gh 권한과 필수 검사 설정 및 결과를 확인하세요.');
    process.exitCode = 1;
  }
}
