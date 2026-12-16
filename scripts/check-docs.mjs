import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(import.meta.url);
const project = dirname(dirname(script));
const index = 'docs/specs/README.md';
const intentIndex = 'docs/intents/README.md';
const skills = ['intent', 'spec', 'design', 'adr', 'exec-plan', 'verify', 'doc-sync']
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
  const sections = [];
  let section = { lines: [] };
  const intro = section.lines;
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
      if (/^ {0,3}#{1,2}\s/.test(line)) {
        section = { title: heading, lines: [], level: line.trimStart().startsWith('##') ? 2 : 1 };
        sections.push(section);
      }
    } else {
      const visible = ['검증 기록', '목적', '핵심 요구사항'].includes(section.title);
      section.lines.push((visible ? content : line).trim());
    }
    for (const match of line.matchAll(/\[[^\]]*\]\(\s*(?:<([^>]+)>|((?:[^\s()]|\([^()]*\))+))(?:\s+"[^"]*")?\s*\)/g)) {
      const href = match[1] ?? match[2];
      if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) continue;
      const label = match[0].slice(1, match[0].indexOf(']'));
      links.push({ href, line: i + 1, label, section, image: line[match.index - 1] === '!' });
    }
  }
  return { text, headings, sections, intro, links, targets: new Set() };
}

function readProject(root) {
  const files = new Map();
  for (const path of markdownFiles(root)) {
    files.set(path, readFileSync(join(root, path), 'utf8'));
  }
  return files;
}

const states = { draft: '논의 중', accepted: '채택', rejected: '기각' };
const specGuidance = [
  '어떤 사용자가 무슨 문제를 해결하는지 한 문장으로 적는다.',
  '어떤 조건에서 무엇을 하면 어떤 결과를 확인할 수 있는지 적는다.',
  '빈 결과나 예외도 사용자와 합의한 범위만 포함한다.',
];

function hasContent(value = '') {
  const text = value.replace(/<[^>]*>/g, '').replace(/^[\s>*_#|+-]+|[\s*_|.]+$/g, '');
  return /[\p{L}\p{N}]/u.test(text) && !/^(?:TODO|TBD|미정|작성 예정|해당 없음|작성 필요)$/i.test(text);
}

function bodies(doc, title) {
  return doc.sections.filter(s => s.level === 2 && s.title === title).map(s => s.lines);
}

function checkDecision(file, doc, errors) {
  const records = bodies(doc, '결정 기록');
  if (!records.length) errors.push(file + ': 결정 기록 필요 (날짜, 범위, 이유)');
  for (const lines of records) {
    const fields = lines.map(line => line.match(/^(?:[-*]\s+)?(날짜|범위|이유)\s*[:：]\s*(.*)$/)).filter(Boolean);
    if (fields[0]?.[1] !== '날짜') errors.push(file + ': 결정 날짜 필요 (YYYY-MM-DD)');
    for (let i = 0; i < fields.length; i += 3) {
      const date = fields[i][2];
      const time = Date.parse(date);
      if (fields[i][1] !== '날짜' || !/^(?!0000)\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(time) ||
          new Date(time).toISOString().slice(0, 10) !== date) errors.push(file + ': 잘못된 결정 날짜 → ' + date);
      for (const [offset, key] of [[1, '범위'], [2, '이유']]) {
        const field = fields[i + offset];
        if (field?.[1] !== key || !hasContent(field[2])) errors.push(file + ': 결정마다 ' + key + ' 필요');
      }
    }
  }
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
    for (const link of docs.get(intentIndex)?.links ?? []) {
      if (link.target !== file) continue;
      const at = intentIndex + ':' + link.line + ' ';
      if (link.section.level !== 2 || link.section.title !== states[state]) {
        errors.push(at + states[state] + ' 구역에 등록 필요 → ' + file);
      }
      if (link.label.match(/^INT-(\d+)(?=\s|·|$)/)?.[1] !== id) {
        errors.push(at + '목차에 INT-' + id + ' 필요 → ' + file);
      }
    }
    if (state !== 'draft') checkDecision(file, doc, errors);
    if (!docs.get(intentIndex)?.targets.has(file)) errors.push(intentIndex + ': 개별 기획 누락 → ' + file);
    if (doc.text.match(/^# INT-(\d+)\b/)?.[1] !== id) errors.push(file + ': 제목에 INT-' + id + ' 필요');
    if (ids.has(id)) errors.push(file + ': 기획 번호 중복 → ' + ids.get(id));
    ids.set(id, file);
    if (state === 'accepted') accepted.add(file);
  }
  return { count: ids.size, accepted };
}

// Only unescaped pipes delimit cells. A backslash can itself be escaped.
function tableCells(line) {
  const cells = [];
  let start = 1;
  for (let i = 1; i < line.length; i++) {
    if (line[i] === '\\') i++;
    else if (line[i] === '|') {
      cells.push(line.slice(start, i).trim());
      start = i + 1;
    }
  }
  return start === line.length ? cells : [];
}

function checkPlans(docs, specs, errors) {
  const documents = prefix => new Set([...docs.keys()].filter(path =>
    path.startsWith(prefix) && posix.basename(path) !== 'README.md'));
  const designs = documents('docs/design-docs/');
  const plans = documents('docs/exec-plans/');
  for (const file of [...designs, ...plans]) {
    const doc = docs.get(file);
    const design = designs.has(file);
    const sources = design ? specs : designs;
    const lines = [...doc.intro, ...doc.sections.flatMap(s => s.lines)];
    const request = lines.some(line => hasContent(line.match(/^제품 외 사용자 요청[:：]\s*(.*)$/)?.[1]));
    // The first infrastructure record predates the explicit request field.
    const original = file === 'docs/exec-plans/completed/project-harness.md' &&
      lines.some(line => line.includes('사용자가 확장형 하네스, 조건부 자율 진행, 작업 규모별 문서 기준을 확정하고 구축을 요청했다.'));
    if (!request && !original && ![...doc.targets].some(path => sources.has(path))) {
      errors.push(file + ': ' + (design ? '명세' : '설계') + ' 직접 링크 또는 제품 외 사용자 요청 필요');
    }
    if (!file.startsWith('docs/exec-plans/completed/')) continue;
    const verified = bodies(doc, '검증 기록').some(lines => {
      const rows = lines.filter(line => line.startsWith('|')).map(tableCells);
      return rows[0]?.[0] === '확인 항목' && rows[0][1] === '결과' && rows.length > 2 &&
        rows.every(row => row.length === 2) && rows[1].every(v => /^:?-{3,}:?$/.test(v)) &&
        rows.slice(2).every(([item, result]) => hasContent(item) && hasContent(result) &&
          !/^(?:확인 항목|검증 항목)$/.test(item) && !/^(?:결과|미실행|검증 결과)$/.test(result));
    });
    if (!verified) errors.push(file + ': 검증 기록 표에 확인 항목과 결과 필요');
  }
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
      if (!dest && (/\.md$/i.test(target) || !assetExists(target))) {
        errors.push(at + '끊어진 링크 → ' + href);
        continue;
      }
      if (dest && fragment && !dest.headings.has(fragment)) {
        errors.push(at + '제목 앵커 없음 → ' + href);
      }
      if (!link.image) {
        link.target = target;
        doc.targets.add(target);
      }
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
    for (const title of ['목적', '핵심 요구사항']) {
      const sections = bodies(doc, title);
      if (!sections.length) errors.push(file + ': 제목 필요 → ' + title);
      for (const lines of sections) {
        const text = lines.join(' ').replace(/\s+/g, ' ');
        const body = specGuidance.reduce((body, prompt) => body.replaceAll(prompt, ''), text);
        if (!hasContent(body)) errors.push(file + ': 양식 안내를 실제 본문으로 교체 → ' + title);
      }
    }
  }
  checkPlans(docs, new Set(specs), errors);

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
  return { errors, documents: docs.size, intents: intents.count, specs: specs.length,
    skills: [...skillFiles].filter(f => docs.has(f)).length };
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
