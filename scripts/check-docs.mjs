import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const project = dirname(dirname(script));
const skills = ['plan', 'verify', 'sync']
  .map(task => '.agents/skills/roleatlas-' + task + '/SKILL.md');
const required = [
  'README.md', 'AGENTS.md', 'intent.md', 'ARCHITECTURE.md',
  'docs/intents/README.md', 'docs/specs/README.md',
  'docs/design-docs/README.md', 'docs/decisions/README.md',
  'docs/exec-plans/README.md', 'docs/exec-plans/active/README.md',
  'docs/exec-plans/completed/README.md',
  'docs/DESIGN.md', 'docs/SECURITY.md', 'docs/GLOSSARY.md',
  ...skills,
];
// Frozen historical link targets removed or moved after freezing.
const frozenLegacyLinks = new Set([
  'intent.md->scripts/run-hook.mjs',
  'intent.md->docs/intents/draft/009-job-filters.md',
  'intent.md->docs/intents/draft/011-demand-trends.md',
  'intent.md->docs/intents/draft/012-skill-associations.md',
  'intent.md->docs/intents/draft/013-role-comparison.md',
  'intent.md->docs/intents/draft/014-personal-skill-gap.md',
  'intent.md->docs/intents/draft/015-company-analysis.md',
  'docs/decisions/0001-job-posting-sources.md->docs/intents/draft/009-job-filters.md',
  'docs/decisions/0002-free-tier-tech-stack.md->docs/intents/draft/014-personal-skill-gap.md',
]);

// Only authored Markdown is in scope. Never descend into linked folders.
function* markdownFiles(root, dir = '') {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const name = posix.join(dir, entry.name);
    if (dir === '.github' && entry.name !== 'pull_request_template.md') continue;
    if (entry.isFile() && /\.md$/i.test(name)) yield name;
    if (!entry.isDirectory()) continue;
    if (!dir && !['docs', '.agents', '.github'].includes(name)) continue;
    if (dir === '.agents' && entry.name !== 'skills') continue;
    yield* markdownFiles(root, name);
  }
}

// Project convention: ATX headings and inline Markdown links, one per span.
function parse(text) {
  const headings = new Set();
  const links = [];
  let fence, comment = false;
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    if (fence) {
      if (fence.test(raw)) fence = undefined;
      continue;
    }
    if (!comment) {
      const marker = raw.match(/^ {0,3}(\x60{3,}|~{3,})/)?.[1];
      if (marker) {
        fence = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$');
        continue;
      }
    }
    // Inline code is visible prose, but links and headings inside it are examples.
    let line = '', content = '', cursor = 0;
    for (const token of raw.matchAll(/<!--|-->|(\x60+)(.*?)\1/g)) {
      if (!comment) {
        const chunk = raw.slice(cursor, token.index);
        line += chunk;
        content += chunk + (token[2] ?? '');
      }
      if (token[0] === '<!--') comment = true;
      if (token[0] === '-->') comment = false;
      cursor = token.index + token[0].length;
    }
    if (!comment) {
      line += raw.slice(cursor);
      content += raw.slice(cursor);
    }
    const heading = /^ {0,3}#{1,6}\s/.test(line) && content.match(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/)?.[1];
    if (heading) {
      const base = heading.toLowerCase().replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replaceAll(' ', '-');
      let slug = base;
      for (let n = 1; headings.has(slug); n++) slug = base + '-' + n;
      headings.add(slug);
    }
    for (const match of line.matchAll(/\[[^\]]*\]\(\s*(?:<([^>]+)>|((?:[^\s()]|\([^()]*\))+))(?:\s+"[^"]*")?\s*\)/g)) {
      const href = match[1] ?? match[2];
      if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) continue;
      links.push({ href, line: i + 1, image: line[match.index - 1] === '!' });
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
    for (const link of doc.links) {
      const { href, line } = link;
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
      if (frozenLegacyLinks.has(file + '->' + target)) continue;
      if (!dest && (/\.md$/i.test(target) || !assetExists(target))) {
        errors.push(at + '끊어진 링크 → ' + href);
        continue;
      }
      if (dest && fragment && !dest.headings.has(fragment)) {
        errors.push(at + '제목 앵커 없음 → ' + href);
      }
      if (!link.image) doc.targets.add(target);
    }
  }

  const skillFiles = new Set([
    ...skills,
    ...[...docs.keys()].filter(f => /^\.agents\/skills\/[^/]+\/SKILL\.md$/.test(f)),
  ]);
  for (const file of skillFiles) {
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
  return { errors, documents: docs.size, skills: [...skillFiles].filter(f => docs.has(f)).length };
}

if (process.argv[1] && resolve(process.argv[1]) === script) {
  const result = checkDocs();
  if (result.errors.length) {
    console.error(result.errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('문서 검증 통과 · Markdown ' + result.documents + '개 · 프로젝트 스킬 ' + result.skills + '개');
  }
}
