import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyFiles, classifyPath, needsTests } from './change-scope.mjs';

test('일반 문서, 정책 문서와 실행 코드를 정확히 분류한다', () => {
  for (const path of [
    'README.md',
    'intent.md',
    'ARCHITECTURE.md',
    'docs/DESIGN.md',
    'docs/SECURITY.md',
    'docs/GLOSSARY.md',
    'docs/intents/README.md',
    'docs/intents/draft/001-job-collection.md',
    'docs/specs/role.md',
    'docs/design-docs/harness.md',
    'docs/decisions/001-stack.md',
    'docs/exec-plans/active/harness-lightweight.md',
    'docs/exec-plans/completed/harness.md',
  ]) {
    assert.equal(classifyPath(path), 'docs-only', path);
  }

  for (const path of [
    'AGENTS.md',
    'docs/harness.md',
    'docs/QUALITY.md',
    'docs/templates/intent.md',
    '.agents/skills/roleatlas-verify/SKILL.md',
    '.github/pull_request_template.md',
  ]) {
    assert.equal(classifyPath(path), 'policy-doc', path);
  }

  for (const path of [
    'scripts/check-docs.mjs',
    'scripts/change-scope.mjs',
    '.githooks/pre-push',
    '.github/workflows/harness.yml',
    '.gitattributes',
    '.gitignore',
    'src/index.ts',
    'package.json',
    'NOTES.md',
    'docs/README.md',
  ]) {
    assert.equal(classifyPath(path), 'code', path);
  }
});

test('혼합 변경은 가장 엄격한 등급을 적용한다', () => {
  assert.equal(classifyFiles(['README.md', 'docs/specs/role.md']), 'docs-only');
  assert.equal(classifyFiles(['README.md', 'AGENTS.md']), 'policy-doc');
  assert.equal(classifyFiles(['AGENTS.md', 'docs/QUALITY.md']), 'policy-doc');
  assert.equal(classifyFiles(['README.md', 'scripts/check-docs.mjs']), 'code');
  assert.equal(classifyFiles(['AGENTS.md', 'src/app.ts']), 'code');
  assert.equal(classifyFiles(['README.md', 'AGENTS.md', '.githooks/pre-commit']), 'code');

  assert.equal(needsTests(['README.md', 'docs/intents/README.md']), false);
  assert.equal(needsTests(['AGENTS.md', 'docs/QUALITY.md']), false);
  assert.equal(needsTests(['README.md', 'scripts/run-hook.mjs']), true);
});

test('빈 목록과 잘못된 경로는 안전하게 실행 코드로 분류한다', () => {
  for (const invalid of [null, undefined, [], [''], ['../README.md'], ['docs/../README.md'], ['docs/./DESIGN.md'], ['docs\\DESIGN.md'], ['/README.md'], ['docs//DESIGN.md']]) {
    const input = Array.isArray(invalid) ? invalid : invalid;
    if (Array.isArray(input)) {
      assert.equal(classifyFiles(input), 'code');
      assert.equal(needsTests(input), true);
    } else {
      assert.equal(classifyPath(input), 'code');
      assert.equal(classifyFiles(input), 'code');
      assert.equal(needsTests(input), true);
    }
  }
});
