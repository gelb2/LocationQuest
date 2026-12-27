// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 화면 밖 컬링을 끄는 코드를 문법 나무로 찾는다. three.js 물체의 `frustumCulled` 에는 글자 그대로 `true` 만 넣을 수 있다.
// 예외를 두는 칸이나 주석은 없다. 화면 전체를 칠하는 판도 알맞은 경계(boundingSphere)를 주고 켜 둔다.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const repository = fileURLToPath(new URL('../../', import.meta.url));
/** 빌드에 들어가는 코드가 있는 폴더. */
export const folders = ['game-map', 'game-mode', 'tauri', 'desktop', 'ios'];
/** BatchedMesh 는 물체마다 거르는 스위치가 따로 있고 뜻이 같다. */
const names = new Set(['frustumCulled', 'perObjectFrustumCulled']);
const code = /\.(?:[cm]?[jt]sx?|json|html|inc)$/, test = /\.(?:test|fixture)\.[cm]?[jt]sx?$/;
const skipped = new Set(['node_modules', 'public', 'geodata', 'tests', 'dist', 'target', 'gen', '__pycache__']);
/** 이 글자가 하나도 없는 파일에는 그 이름을 적을 방법이 없다. 나눠 적은 글자와 \u 로 적은 글자까지 남긴다. */
const maybe = /frustum|culled|\\u|\\x/i;

export const cure = '이 줄을 지웁니다. 늘 사라지지 않게 하려고 끈 것이면 geometry.boundingSphere 에 실제로 그리는 범위를 넣습니다. 인스턴스 묶음은 자리를 바꿀 때 경계를 다시 재고, 화면 전체를 칠하는 판은 카메라를 감싸는 경계를 줍니다.';

const { SyntaxKind: Kind } = ts;
const bare = node => { while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) node = node.expression; return node; };
/** 글자로만 이루어진 식의 값. `'frustum' + 'Culled'` 도 푼다. */
function words(node) {
  node = bare(node);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === Kind.PlusToken) { const left = words(node.left), right = left !== undefined && words(node.right); return typeof right === 'string' ? left + right : undefined; }
  if (ts.isTemplateExpression(node)) {
    let all = node.head.text;
    for (const { expression, literal } of node.templateSpans) { const inner = words(expression); if (inner === undefined) return; all += inner + literal.text; }
    return all;
  }
}
const named = name => names.has(ts.isComputedPropertyName(name) ? words(name.expression) : name.text);
const assigns = node => ts.isBinaryExpression(node) && node.operatorToken.kind >= Kind.FirstAssignment && node.operatorToken.kind <= Kind.LastAssignment;

/** 값을 받는 자리에 적힌 식인가. 구조 분해로 받는 것(`[mesh.a] = list`)도 센다. */
function receives(node) {
  let { parent } = node;
  while (ts.isParenthesizedExpression(parent)) { node = parent; ({ parent } = node); }
  if (assigns(parent)) return parent.left === node;
  if (ts.isForInStatement(parent) || ts.isForOfStatement(parent)) return parent.initializer === node;
  if (ts.isPropertyAssignment(parent) && parent.initializer === node) return receives(parent.parent);
  if (ts.isArrayLiteralExpression(parent)) return receives(parent);
  if (ts.isSpreadElement(parent) || ts.isSpreadAssignment(parent)) return receives(parent.parent);
}
/** 넣는 값이 글자 그대로 `true` 인가. `a = b = true` 는 뒤의 값을 본다. */
function plainlyTrue(node) {
  node = bare(node);
  return node.kind === Kind.TrueKeyword || (assigns(node) && node.operatorToken.kind === Kind.EqualsToken && plainlyTrue(node.right));
}

/** 이름을 적은 자리 하나를 보고 끄는 까닭을 준다. 읽기만 하면 아무것도 주지 않는다. */
function faultOf(node) {
  if ((ts.isPropertyAccessExpression(node) && names.has(node.name.text)) || (ts.isElementAccessExpression(node) && names.has(words(node.argumentExpression)))) {
    let at = node;
    while (ts.isParenthesizedExpression(at.parent)) at = at.parent;
    const { parent } = at;
    if (ts.isDeleteExpression(parent)) return '값을 지웁니다';
    if ((ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) && [Kind.PlusPlusToken, Kind.MinusMinusToken].includes(parent.operator)) return '값을 셈해 바꿉니다';
    if (!receives(at)) return;
    if (!assigns(parent) || parent.left !== at || receives(parent)) return '구조 분해나 반복문으로 값을 넣습니다';
    if (parent.operatorToken.kind !== Kind.EqualsToken) return '값을 셈해 바꿉니다';
    return plainlyTrue(parent.right) ? undefined : bareFalse(parent.right) ? 'false 를 넣습니다' : '셈하거나 옮겨 온 값을 넣습니다';
  }
  if (ts.isObjectLiteralExpression(node.parent) && node.name && named(node.name) && !receives(node.parent)) {
    if (!ts.isPropertyAssignment(node)) return '셈하거나 옮겨 온 값을 넣습니다';
    return plainlyTrue(node.initializer) ? undefined : bareFalse(node.initializer) ? 'false 를 넣습니다' : '셈하거나 옮겨 온 값을 넣습니다';
  }
  if (ts.isClassElement(node) && node.name && named(node.name)) return ts.isPropertyDeclaration(node) && node.initializer && plainlyTrue(node.initializer) ? undefined : '물체의 종류를 만들며 값을 바꿉니다';
  if (ts.isJsxAttribute(node) && names.has(node.name.text)) return !node.initializer || (ts.isJsxExpression(node.initializer) && node.initializer.expression && plainlyTrue(node.initializer.expression)) ? undefined : '셈하거나 옮겨 온 값을 넣습니다';
}
function bareFalse(node) {
  node = bare(node);
  return node.kind === Kind.FalseKeyword || (assigns(node) && bareFalse(node.right));
}
/** 이름을 글자로 적은 자리가 읽기뿐인가: `mesh['frustumCulled']`, `'frustumCulled' in mesh`, 속성의 이름. 값을 넣는 것은 그 자리에서 따로 본다. */
function onlyNames(node) {
  const { parent } = node;
  return (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) || (ts.isBinaryExpression(parent) && parent.operatorToken.kind === Kind.InKeyword && parent.left === node)
    || ts.isComputedPropertyName(parent) || parent.name === node || parent.propertyName === node;
}

/** 스크립트 글 하나에서 끄는 자리를 찾는다. `[{ line, column, why, text }]` */
export function findBans(file, text) {
  if (!maybe.test(text)) return [];
  if (/\.(?:html|inc)$/.test(file)) {
    // 스크립트 밖을 빈칸으로 바꿔 줄 번호를 지킨다.
    let last = 0, only = '';
    const blank = part => part.replace(/[^\n]/g, ' ');
    for (const { 0: whole, 1: head, 2: body, index } of text.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script/gi)) { only += blank(text.slice(last, index) + head) + body; last = index + whole.length; }
    return findBans(file + '.js', only);
  }
  const json = file.endsWith('.json'), source = json ? ts.parseJsonText(file, text) : ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length) throw new Error(`${file} 를 읽지 못했습니다: ${ts.flattenDiagnosticMessageText(source.parseDiagnostics[0].messageText, ' ')}`);
  const found = [];
  const report = (node, why) => {
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
    found.push({ line: line + 1, column: character + 1, why, text: text.split('\n')[line].trim().slice(0, 160) });
  };
  (function visit(node, parent) {
    // JSON 의 나무에는 부모가 적히지 않는다.
    if (json && parent) node.parent = parent;
    const why = parent && faultOf(node);
    if (why) report(node, why);
    if (parent && !json && ts.isExpression(node) && names.has(words(node))) { if (!onlyNames(node)) report(node, '이름을 글자로 적어 다른 함수에 넘깁니다'); return; }
    ts.forEachChild(node, child => visit(child, node));
  })(source);
  return found;
}

/** 빌드에 들어가는 파일의 자리(저장소에서). */
export function sources(root = repository) {
  const out = [];
  const walk = folder => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) { if (!skipped.has(entry.name) && !entry.name.startsWith('.')) walk(path); }
      else if (entry.isFile() && code.test(entry.name) && !test.test(entry.name) && !/^package(?:-lock)?\.json$/.test(entry.name)) out.push(path);
    }
  };
  for (const folder of folders) if (existsSync(join(root, folder))) walk(folder);
  return out.sort();
}
/** 저장소에서 화면 밖 컬링을 끄는 자리 모두. */
export const scan = (root = repository, files = sources(root)) => files.flatMap(file => findBans(file, readFileSync(join(root, file), 'utf8')).map(each => ({ file, ...each })));

/** 에러로 낼 글. */
export function told(found) {
  return [`화면 밖 컬링을 끄는 자리가 ${found.length}곳 있어 빌드를 멈춥니다. frustumCulled 에는 true 만 넣을 수 있습니다.`,
    ...found.map(({ file, line, column, why, text }) => `  ${file}:${line}:${column}  ${why}\n      ${text}`),
    '까닭: 이 값을 끄면 카메라가 보지 않는 물체도 GPU로 보내 프레임이 떨어집니다. 사용자 지시(2026-12-28)로 어떤 물체에도 쓰지 않습니다.',
    '고치는 법: ' + cure].join('\n');
}
