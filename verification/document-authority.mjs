import { readFileSync, readdirSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 정본: [문서 등급과 위계 줄](../CANONICAL.md#문서-등급)
// The root references/ holds preserved copies of other repositories; a skill's own references/ folder is a project document.
const generatedPaths = ['public/game-map', 'android/.gradle', 'android/build', 'android/app/build', 'build', 'references'];
// .terrain-cache keeps downloaded source data outside Git; its pages are not project documents.
const ignored = new Set(['.git', '.next', 'dist', 'node_modules', '.terrain-cache']);

function ignoredPath(path) {
  return generatedPaths.some(directory => path === directory || path.startsWith(directory + '/')) ||
    path.split('/').some(part => ignored.has(part));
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

  for (const path of files) {
    if (path === 'PRD.md') continue;
    if (!linksToPrd(path, read(path))) errors.push(path + '에 PRD.md로 가는 직접 링크가 없습니다.');
  }
  return { count: files.length, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { count, errors } = inspectDocumentAuthority(resolve(process.argv[2] ?? '.'));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`LocationQuest 문서 ${count}편에서 최상위 PRD 계약과 직접 링크를 확인했습니다.`);
  }
}
