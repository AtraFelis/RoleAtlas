const POLICY_DOC = /^(?:AGENTS\.md|docs\/(?:harness|QUALITY)\.md|docs\/templates\/.+\.md|\.agents\/skills\/.+\.md|\.github\/pull_request_template\.md)$/;
const GENERAL_DOC = /^(?:(?:README|intent|ARCHITECTURE)\.md|docs\/(?:(?:DESIGN|SECURITY|GLOSSARY)\.md|(?:intents|specs|design-docs|decisions|exec-plans)\/.+\.md))$/;

export function classifyPath(path) {
  if (typeof path !== 'string' || !path || path.includes('\\') || path.split('/').some(p => !p || p === '.' || p === '..')) {
    return 'code';
  }
  if (POLICY_DOC.test(path)) return 'policy-doc';
  if (GENERAL_DOC.test(path)) return 'docs-only';
  return 'code';
}

export function classifyFiles(paths) {
  if (!Array.isArray(paths) || !paths.length) return 'code';
  let tier = 'docs-only';
  for (const path of paths) {
    const current = classifyPath(path);
    if (current === 'code') return 'code';
    if (current === 'policy-doc') tier = 'policy-doc';
  }
  return tier;
}

export function needsTests(paths) {
  return classifyFiles(paths) === 'code';
}
