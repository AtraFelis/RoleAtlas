import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const project = dirname(dirname(script));
const index = 'docs/specs/README.md';
const intentIndex = 'docs/intents/README.md';
const skills = ['intent', 'spec', 'design', 'adr', 'exec-plan', 'verify']
  .map(task => '.agents/skills/roleatlas-' + task + '/SKILL.md');
const required = [
  'README.md', 'AGENTS.md', 'intent.md', 'ARCHITECTURE.md', index, intentIndex,
  'docs/design-docs/README.md', 'docs/decisions/README.md',
  'docs/exec-plans/README.md', 'docs/exec-plans/active/README.md',
  'docs/exec-plans/completed/README.md',
  'docs/DESIGN.md', 'docs/QUALITY.md', 'docs/SECURITY.md', 'docs/GLOSSARY.md',
  ...['intent', 'spec', 'design', 'adr', 'exec-plan'].map(name => 'docs/templates/' + name + '.md'),
  ...skills,
];

// Only authored Markdown is in scope. Never descend into linked folders.
function* markdownFiles(root, dir = '') {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const name = posix.join(dir, entry.name);
    if (entry.isFile() && /\.md$/i.test(name)) yield name;
    if (!entry.isDirectory()) continue;
    if (!dir && !['docs', '.agents'].includes(name)) continue;
    if (dir === '.agents' && entry.name !== 'skills') continue;
    yield* markdownFiles(root, name);
  }
}

// Project convention: ATX headings and inline Markdown links, one per span.
function parse(text) {
  const headings = new Set();
  const links = [];
  let fence;
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    if (fence) {
      if (fence.test(raw)) fence = undefined;
      continue;
    }
    const marker = raw.match(/^ {0,3}(\x60{3,}|~{3,})/)?.[1];
    if (marker) {
      fence = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$');
      continue;
    }
    const heading = raw.match(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/)?.[1];
    if (heading) {
      const base = heading.toLowerCase().replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replaceAll(' ', '-');
      let slug = base;
      for (let n = 1; headings.has(slug); n++) slug = base + '-' + n;
      headings.add(slug);
    }
    const line = raw.replace(/(\x60+).*?\1/g, '');
    for (const match of line.matchAll(/\[[^\]]*\]\(\s*(?:<([^>]+)>|((?:[^\s()]|\([^()]*\))+))(?:\s+"[^"]*")?\s*\)/g)) {
      const href = match[1] ?? match[2];
      if (!/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) links.push({ href, line: i + 1 });
    }
  }
  return { text, headings, links, targets: new Set() };
}

function readProject(root) {
  const files = new Map();
  for (const path of markdownFiles(root)) {
    files.set(path, readFileSync(join(root, path), 'utf8'));
  }
  return files;
}

function checkIntents(docs, errors) {
  const ids = new Map();
  const accepted = new Set();
  for (const [file, doc] of docs) {
    if (!file.startsWith('docs/intents/') || posix.basename(file) === 'README.md') continue;
    const match = file.match(/^docs\/intents\/(draft|accepted|rejected)\/(\d{3,})-[a-z0-9-]+\.md$/);
    if (!match) {
      errors.push(file + ': 기획 상태 폴더와 파일명 확인 필요 (예: draft/001-topic.md)');
      continue;
    }
    const [, state, id] = match;
    if (!docs.get(intentIndex)?.targets.has(file)) errors.push(intentIndex + ': 개별 기획 누락 → ' + file);
    if (doc.text.match(/^# INT-(\d+)\b/)?.[1] !== id) errors.push(file + ': 제목에 INT-' + id + ' 필요');
    if (ids.has(id)) errors.push(file + ': 기획 번호 중복 → ' + ids.get(id));
    ids.set(id, file);
    if (state === 'accepted') accepted.add(file);
  }
  return { count: ids.size, accepted };
}

export function checkDocs(files = readProject(project), assetExists = path => existsSync(join(project, path))) {
  const errors = [];
  const docs = new Map();
  for (const [file, content] of files) {
    const text = content.replace(/^\uFEFF/, '');
    if (!text.trim()) errors.push(file + ': 빈 문서');
    docs.set(file, parse(text));
  }
  for (const file of required) {
    if (!docs.has(file)) errors.push(file + ': 필수 문서 없음');
  }

  for (const [file, doc] of docs) {
    for (const { href, line } of doc.links) {
      const at = file + ':' + line + ' ';
      let path, fragment;
      try {
        const [url, hash] = href.split('#', 2);
        path = decodeURIComponent(url.split('?')[0]).replaceAll('\\', '/');
        fragment = decodeURIComponent(hash ?? '');
      } catch {
        errors.push(at + '잘못된 URL 인코딩 → ' + href);
        continue;
      }
      const target = path ? posix.join(posix.dirname(file), path).replace(/\/$/, '') : file;
      if (/^(?:\/|[a-z]:)/i.test(path) || /^(?:\.\.)(?:\/|$)/.test(target) || path.includes('\0')) {
        errors.push(at + '프로젝트 안의 상대 경로 필요 → ' + href);
        continue;
      }
      const dest = docs.get(target);
      if (!dest && (/\.md$/i.test(target) || !assetExists(target))) {
        errors.push(at + '끊어진 링크 → ' + href);
        continue;
      }
      if (dest && fragment && !dest.headings.has(fragment)) {
        errors.push(at + '제목 앵커 없음 → ' + href);
      }
      doc.targets.add(target);
    }
  }

  const intents = checkIntents(docs, errors);
  const specs = [...docs.keys()].filter(f => f.startsWith('docs/specs/') && f !== index);
  for (const file of specs) {
    const doc = docs.get(file);
    if (!docs.get(index)?.targets.has(file)) errors.push(index + ': 목차에서 누락 → ' + file);
    if (![...doc.targets].some(path => intents.accepted.has(path))) {
      errors.push(file + ': 채택한 개별 기획(docs/intents/accepted/) 링크 필요');
    }
    for (const title of ['목적', '핵심-요구사항']) {
      if (!doc.headings.has(title)) errors.push(file + ': 제목 필요 → ' + title.replaceAll('-', ' '));
    }
  }

  for (const file of skills) {
    const doc = docs.get(file);
    if (!doc) continue;
    const parts = doc.text.replaceAll('\r\n', '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const name = posix.basename(posix.dirname(file));
    if (!parts || parts[1].match(/^name:[ \t]*(.+)$/m)?.[1].trim() !== name ||
        !/^description:[ \t]*\S/m.test(parts[1]) || !parts[2].trim()) {
      errors.push(file + ': 스킬 이름, 설명 또는 본문 확인 필요');
    }
    if (!docs.get('AGENTS.md')?.targets.has(file)) errors.push('AGENTS.md: 스킬 연결 누락 → ' + file);
  }
  return { errors, documents: docs.size, intents: intents.count, specs: specs.length,
    skills: skills.filter(f => docs.has(f)).length };
}

if (process.argv[1] && resolve(process.argv[1]) === script) {
  const result = checkDocs();
  if (result.errors.length) {
    console.error(result.errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('문서 검증 통과 · Markdown ' + result.documents + '개 · 개별 기획 ' + result.intents + '개 · 기능 명세 ' +
      result.specs + '개 · 프로젝트 스킬 ' + result.skills + '개');
  }
}
