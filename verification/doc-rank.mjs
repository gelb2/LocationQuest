// 정본: [문서와 코드의 연결 검사](../CANONICAL.md#문서와-코드의-연결-검사)
// 문서의 위계를 본다. check-doc-links.mjs가 부른다. 코드 주석이 가리키는 문서와 절, 정본이라고 적은 링크의 등급, 요구별 담당 정본,
// 기록을 규칙의 출처로 삼은 정본, 국문과 영문의 짝을 확인한다.
import { posix } from 'node:path';
import { hierarchyLine } from './document-authority.mjs';

const code = /\.(?:[cm]?jsx?|tsx?|py|sh|css|sql|swift|kts?|java|gradle|rs|toml|jsonc|ya?ml|html|inc|plist|xml)$/u;
// 문서를 고정물로 만드는 시험의 문자열은 줄 첫머리의 주석 표시가 없어 걸리지 않는다.
const comment = /^\s*(?:\/\/|#|\*|\/\*|--|<!--|"""|''')|^\s*(?:정본|안내|기록): ?\[|\s(?:\/\/|#)\s/u;
const labels = /(정본|안내|기록|근거):|(?<!!)\[([^\]\n]*)\]\(<?([^\s)>]+?\.md)(#[^\s)>]*)?>?(?:\s+["'][^"']*["'])?\)/gu;
const ruling = new Set(['정본', 'PRD']), below = new Set(['안내', '기록']);

/** 문서의 위계 줄 첫 칸에 적힌 등급. */
export function gradeOf(text) {
  return hierarchyLine(text).match(/^\[([^\]]+)\]/u)?.[1] ?? null;
}

/** 한 줄의 문서 링크마다 바로 앞에 적힌 이름표(정본·안내·기록·근거)를 붙인다. */
export function labelled(line) {
  const found = [];
  let label = null;
  for (const [, name, text, path, anchor] of line.matchAll(labels)) {
    if (name) label = name;
    else found.push({ label, text, path, anchor: anchor?.slice(1) });
  }
  return found;
}

export function isComment(line) {
  return comment.test(line);
}

const outside = path => /^(?:[a-z][a-z\d+.-]*:|\/)/iu.test(path);
const from = (file, path) => posix.normalize(posix.join(posix.dirname(file), decodeURIComponent(path)));
const cells = row => row.replace(/^\||\|\s*$/gu, '').split(' | ').map(cell => cell.trim());

/**
 * files: 저장소의 파일 목록. docs: 그 가운데 문서. read, anchorsOf, strip: check-doc-links.mjs의 함수.
 * 틀린 것마다 한 줄을 돌려준다.
 */
export function inspectRank({ files, docs, read, anchorsOf, strip }) {
  const errors = [], known = new Set(files), grades = new Map();
  const gradeAt = path => {
    if (!grades.has(path)) grades.set(path, gradeOf(read(path)));
    return grades.get(path);
  };
  const lower = path => known.has(path) && below.has(gradeAt(path));

  // 1. 코드 주석의 문서 링크: 문서와 절이 있고, 정본이라고 적었으면 정본 등급이다.
  let comments = 0;
  for (const file of files) {
    if (!code.test(file) || file.startsWith('references/') || /\.min\.\w+$/u.test(file)) continue;
    const text = read(file);
    if (!text.includes('.md')) continue;
    for (const [index, line] of text.split('\n').entries()) {
      if (!line.includes('.md') || !isComment(line)) continue;
      for (const { label, path, anchor } of labelled(line)) {
        if (outside(path)) continue;
        comments++;
        const target = from(file, path), at = `${file}:${index + 1}`;
        if (target.startsWith('../')) continue;
        if (!known.has(target)) errors.push(`${at}: 주석의 문서 ${path}가 없습니다.`);
        else if (anchor && !anchorsOf(target).has(decodeURIComponent(anchor))) errors.push(`${at}: 주석의 ${path}#${anchor} 절이 없습니다.`);
        else if (label === '정본' && lower(target)) errors.push(`${at}: 정본이라고 적은 ${path}는 ${gradeAt(target)} 문서입니다. 규칙을 정본으로 옮기거나 \`${gradeAt(target)}:\`로 적으세요.`);
      }
    }
  }

  // 2. 문서가 정본이라고 부르는 링크는 정본 등급이다. 지난 기록은 고치지 않으므로 보지 않는다.
  for (const doc of docs) {
    if (!doc.endsWith('.md') || gradeAt(doc) === '기록') continue;
    const translated = doc.startsWith('en/');
    for (const [index, line] of strip(read(doc)).split('\n').entries()) {
      if (translated) break;
      for (const { label, text, path } of labelled(line)) {
        if (outside(path) || (label !== '정본' && !/\S\s*정본$/u.test(text))) continue;
        const target = from(doc, path);
        if (lower(target)) errors.push(`${doc}: 정본이라고 적은 [${text}](${path})는 ${gradeAt(target)} 문서입니다(주석을 뺀 ${index + 1}번째 줄).`);
      }
      // 3. 정본과 PRD는 기록을 규칙의 출처로 삼지 않는다.
      if (!ruling.has(gradeAt(doc))) continue;
      for (const [, path] of line.matchAll(/\]\(<?([^\s)>#]+\.md)(?:#[^\s)>]*)?>?\)[을를에의]? ?(?:따른다|따라|따르며|정한다|기준으로)/gu)) {
        if (!outside(path) && known.has(from(doc, path)) && gradeAt(from(doc, path)) === '기록')
          errors.push(`${doc}: 기록 ${path}를 규칙의 출처로 적었습니다. 규칙을 정본에 적고 기록은 근거로 링크하세요.`);
      }
    }
  }

  // 4. 요구별 담당 정본 칸에는 정본만 둔다. 안내는 `안내:`를 앞에 적는다.
  for (const [doc, heading, column] of [['CANONICAL.md', 'PRD 요구별 정본·코드·검사', 1], ['PRD.md', '첫 시험 범위', 2]]) {
    if (!known.has(doc)) continue;
    const section = strip(read(doc)).split(/^## /mu).find(part => part.startsWith(heading + '\n')) ?? '';
    for (const row of section.split('\n').filter(line => line.startsWith('| ')).slice(2)) {
      for (const { label, text, path } of labelled(cells(row)[column] ?? '')) {
        if (!label && !outside(path) && lower(from(doc, path)))
          errors.push(`${doc}: '${cells(row)[0]}' 행의 담당 정본 [${text}](${path})는 ${gradeAt(from(doc, path))} 문서입니다.`);
      }
    }
  }
  // 5. 이름에 날짜가 붙은 기록은 위계 줄의 등급 다음 칸에 날짜를 적는다.
  for (const doc of docs) {
    if (/-\d{8}\.md$/u.test(doc) && gradeAt(doc) === '기록' && !/^\[기록\]\([^)]*\) · \d{4}-\d\d-\d\d/u.test(hierarchyLine(read(doc))))
      errors.push(`${doc}: 위계 줄의 등급 다음 칸에 날짜가 없습니다.`);
  }
  return { errors, comments };
}

const shape = text => [...text.matchAll(/^(#{1,6})[ \t]/gmu)].map(match => match[1].length);

/** 영문판은 국문 원문을 링크한다. 정본과 안내의 번역 가운데 절의 수나 단계가 국문과 다른 것은 밀린 번역으로 알린다. */
export function inspectTranslations({ docs, read, strip }) {
  const errors = [], behind = [];
  let pairs = 0;
  for (const doc of docs.filter(path => /^en\/.*\.en\.md$/u.test(path))) {
    const href = hierarchyLine(read(doc)).match(/\[한국어 원문\]\(([^\s)#]+)\)/u)?.[1];
    const source = href && from(doc, href);
    if (!source || !docs.includes(source)) { errors.push(`${doc}: 위계 줄에 있는 [한국어 원문] 링크가 국문 문서를 가리키지 않습니다.`); continue; }
    pairs++;
    if (gradeOf(read(source)) === '기록') continue;
    const korean = shape(strip(read(source))), english = shape(strip(read(doc)));
    if (korean.join() !== english.join()) {
      const at = korean.findIndex((level, index) => level !== english[index]);
      const title = [...strip(read(source)).matchAll(/^#{1,6}[ \t]+(.+)$/gmu)][at]?.[1];
      behind.push(`${doc}: 절이 국문과 다릅니다(국문 ${korean.length}, 영문 ${english.length}${title ? `, '${title}'부터` : ''}).`);
    }
  }
  return { errors, behind, pairs };
}
