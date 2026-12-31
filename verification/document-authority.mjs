import { readFileSync, readdirSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 정본: [문서 등급과 위계 줄](../CANONICAL.md#문서-등급)
// The root references/ holds preserved copies of other repositories; a skill's own references/ folder is a project document.
// The root .local-data/ (ignored by git, never deployed) keeps archived evidence as it was: not project documents, and not edited to pass
// (2026-12-13 audit H03: the main checkout failed this check on it while a clean copy passed).
const generatedPaths = ['public/game-map', 'public/game-mode', 'android/.gradle', 'android/build', 'android/app/build', 'build', 'references', '.local-data', '.claude/worktrees'];
// .claude/worktrees holds other working copies of this repository: each is checked in its own folder, and a file that changes while the main checkout walks it stopped this check (2026-12-28).
// The root WORKTREE.md is a working copy's own plan, kept out of Git: every copy that followed the rule failed this check (2026-12-28).
const plan = 'WORKTREE.md';
// .terrain-cache keeps downloaded source data outside Git; its pages are not project documents.
const ignored = new Set(['.git', '.next', '.open-next', '.wrangler', 'dist', 'node_modules', '.terrain-cache']);

function ignoredPath(path) {
  return path === plan || generatedPaths.some(directory => path === directory || path.startsWith(directory + '/')) ||
    path.split('/').some(part => ignored.has(part));
}

export const GRADES = ['PRD', '정본', '안내', '기록'];
const gradeLink = /^\[([^\]]+)\]\(([^)\s#]*)#문서-등급\)(?: · |$)/u;

// The grade a file's name or folder fixes. Other documents take the grade their hierarchy line names.
export function expectedGrade(path) {
  const name = posix.basename(path);
  if (path === 'PRD.md') return 'PRD';
  if (/^(?:records|research|evidence)\//u.test(path) || /^AUDIT-/u.test(name) || /-\d{8}\.md$/u.test(name)) return '기록';
  if (/-CANON\.md$/u.test(name)) return '정본';
  if (/-GUIDE\.md$/u.test(name) || name === 'README.md' || name === 'SKILL.md' || path.startsWith('.claude/agents/')) return '안내';
  return null;
}

// The hierarchy line: the first line after the title (# ), or after the front matter and @imports when there is no title.
export function hierarchyLine(text) {
  const lines = text.replace(/<!--[\s\S]*?-->/gu, '').replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gmu, '').split('\n');
  let index = 0;
  if (lines[0]?.trim() === '---') index = lines.findIndex((line, at) => at > 0 && line.trim() === '---') + 1;
  const title = lines.findIndex((line, at) => at >= index && line.startsWith('# '));
  if (title >= 0) index = title + 1;
  while (index < lines.length && (!lines[index].trim() || lines[index].startsWith('@'))) index++;
  return lines[index] ?? '';
}

function inspectHierarchy(path, text, listedInCanonical) {
  const line = hierarchyLine(text);
  const match = line.match(gradeLink);
  const where = path + '의 위계 줄';
  if (!match) return [where + '이 없습니다. 제목 다음 줄을 `[등급](CANONICAL.md#문서-등급) · [PRD](PRD.md) · …`로 시작하세요.'];
  const [, grade, href] = match;
  const errors = [];
  const target = href ? posix.normalize(posix.join(dirname(path), href)) : path;
  if (target !== 'CANONICAL.md') errors.push(where + '의 등급 링크가 CANONICAL.md#문서-등급을 가리키지 않습니다.');
  if (!GRADES.includes(grade)) errors.push(where + `의 등급 ${grade}는 ${GRADES.join('·')} 중 하나여야 합니다.`);
  const expected = expectedGrade(path);
  if (expected && grade !== expected) errors.push(where + `의 등급은 ${expected}${['안내', 'PRD'].includes(expected) ? '여야' : '이어야'} 합니다(지금 ${grade}).`);
  if (grade === 'PRD' && path !== 'PRD.md') errors.push(where + '의 PRD 등급은 PRD.md만 씁니다.');
  if (path !== 'PRD.md' && !linksToPrd(path, line)) errors.push(where + '에 PRD.md 링크가 없습니다.');
  if (grade === '정본' && path !== 'CANONICAL.md' && !listedInCanonical.has(path)) errors.push(path + '는 정본인데 CANONICAL.md에 링크가 없습니다.');
  return errors;
}

export function isProjectDocument(path) {
  return /\.(md|html)$/u.test(path) && !ignoredPath(path);
}

function documents(root, prefix = '') {
  const files = [];
  for (const entry of readdirSync(resolve(root, prefix), { withFileTypes: true })) {
    const path = posix.join(prefix, entry.name);
    if (entry.isDirectory() && !ignoredPath(path)) files.push(...documents(root, path));
    else if (entry.isFile() && isProjectDocument(path)) files.push(path);
  }
  return files;
}

function linksToPrd(path, text) {
  const visible = text.replace(/<!--[\s\S]*?-->/gu, '');
  const links = path.endsWith('.html')
    ? [
        ...visible.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["']/giu),
        ...visible.matchAll(/<meta\s+name=["']locationquest-prd["']\s+content=["']([^"']+)["']/giu),
      ]
    : visible.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gmu, '')
      .matchAll(/\]\(<?([^\s)>]+)>?(?:\s+["'][^"']*["'])?\)/gu);
  return Array.from(links).some(([, href]) => {
    const target = href.split('#', 1)[0];
    return !/^(?:[a-z][a-z\d+.-]*:|\/)/iu.test(target) &&
      posix.normalize(posix.join(dirname(path), target)) === 'PRD.md';
  });
}

export function inspectDocumentAuthority(root) {
  const files = documents(root).sort();
  const errors = [];
  const read = path => readFileSync(resolve(root, path), 'utf8');
  if (!files.includes('PRD.md')) return { count: files.length, errors: ['PRD.md가 없습니다.'] };

  const prd = read('PRD.md');
  if (!prd.includes('이 문서는 LocationQuest의 최상위 기획 정본이다.')) {
    errors.push('PRD.md에 최상위 기획 권한을 명시하세요.');
  }
  const config = JSON.parse(read('lubyanka.json'));
  if (config.contract !== 'PRD.md') errors.push('lubyanka.json의 contract가 PRD.md를 가리켜야 합니다.');

  const canonical = files.includes('CANONICAL.md') ? read('CANONICAL.md').replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gmu, '') : '';
  const listed = new Set([...canonical.matchAll(/\]\(<?([^\s)>#]+)/gu)].map(([, href]) => posix.normalize(href)));
  for (const path of files) {
    const text = read(path);
    if (path !== 'PRD.md' && !linksToPrd(path, text)) errors.push(path + '에 PRD.md로 가는 직접 링크가 없습니다.');
    if (path.endsWith('.md')) errors.push(...inspectHierarchy(path, text, listed));
  }
  return { count: files.length, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { count, errors } = inspectDocumentAuthority(resolve(process.argv[2] ?? '.'));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`LocationQuest 문서 ${count}편에서 최상위 PRD 계약과 직접 링크, 위계 줄의 등급을 확인했습니다.`);
  }
}
