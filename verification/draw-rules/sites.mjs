// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 메시를 만드는 자리마다 어느 종류인지 가린다. 종류를 모르는 자리는 표에 없는 새 오브젝트다.
import ts from 'typescript';
import { lineOf, walk } from './graph.mjs';
import { kindOfFile, kindOfName } from './scene.mjs';

const meshes = /^(?:Mesh|InstancedMesh|BatchedMesh|SkinnedMesh|Points|Line|LineSegments|LineLoop|Sprite)$/;
export const typeName = node => ts.isNewExpression(node) ? node.expression.name?.text ?? node.expression.text : undefined;
const inside = (node, test) => { let found = false; walk(node, each => { found ||= test(each); }); return found; };
/** 돌려주는 식 안에서 찾는다. `scene.add(메시)` 처럼 장면에 넣고 남은 값은 메시를 돌려주는 것이 아니다. */
const gives = (node, test) => !(ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ['add', 'attach', 'push'].includes(node.expression.name.text)) && (test(node) || (ts.forEachChild(node, child => gives(child, test) || undefined) ?? false));

/** 식이 어떤 글자로 시작하는지. 갈라지는 식은 갈래마다 준다. 글자로 시작하지 않으면 빈 목록이다. */
function heads(node) {
  while (ts.isParenthesizedExpression(node)) node = node.expression;
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return node.head.text ? [node.head.text] : [];
  if (ts.isConditionalExpression(node)) return [...heads(node.whenTrue), ...heads(node.whenFalse)];
  return ts.isBinaryExpression(node) ? heads(node.left) : [];
}

const functionsOf = source => {
  const made = new Map();
  walk(source, node => { const each = ts.isFunctionDeclaration(node) ? node : ts.isVariableDeclaration(node) && node.initializer && ts.isFunctionLike(node.initializer) ? node.initializer : undefined; if (each && node.name && ts.isIdentifier(node.name)) made.set(node.name.text, each); });
  return made;
};
/** `scope` 안에서 `name` 을 장면이나 다른 코드에 넘기는가. `render` 로 그리거나 셰이더를 엮기만 하고, 넘겨받은 함수도 자기 장면에만 넣으면 월드에 놓이지 않는다. */
function handedOn(code, { source, imports }, scope, name, seen = new Set()) {
  if (seen.has(scope)) return false;
  seen.add(scope);
  const own = new Set();
  walk(source, node => { if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && typeName(node.initializer) === 'Scene') own.add(node.name.text); });
  return inside(scope, node => {
    if (!ts.isIdentifier(node) || node.text !== name) return false;
    const { parent } = node;
    if (ts.isCallExpression(parent) && parent.arguments.includes(node)) {
      const { expression } = parent;
      if (ts.isPropertyAccessExpression(expression)) return !(['render', 'compile', 'compileAsync'].includes(expression.name.text) && parent.arguments[0] === node || expression.name.text === 'add' && ts.isIdentifier(expression.expression) && own.has(expression.expression.text));
      if (!ts.isIdentifier(expression)) return true;
      const from = imports.get(expression.text), there = from ? code.get(from.file) : { source, imports };
      const taker = there && functionsOf(there.source).get(from?.name ?? expression.text), into = taker?.parameters[parent.arguments.indexOf(node)]?.name;
      return !(into && ts.isIdentifier(into) && !handedOn(code, there, taker, into.text, seen));
    }
    if (ts.isVariableDeclaration(parent) && parent.name === node) return parent.parent.parent.modifiers?.some(each => each.kind === ts.SyntaxKind.ExportKeyword) ?? false;
    return ts.isReturnStatement(parent) || ts.isArrowFunction(parent) && parent.body === node || ts.isShorthandPropertyAssignment(parent) || ts.isPropertyAssignment(parent) && parent.initializer === node || ts.isArrayLiteralExpression(parent) || ts.isSpreadElement(parent)
      || ts.isBinaryExpression(parent) && parent.right === node || ts.isConditionalExpression(parent) || ts.isExportSpecifier(parent) || ts.isNewExpression(parent);
  });
}

/** 한 파일을 한 번만 훑어 모은 것: 메시를 만드는 자리, 자기 장면, 자기 카메라로 그린 묶음, 넣은 자리, 붙인 이름. */
function surveyed({ source }) {
  const sites = [], scenes = new Set(), groups = new Set(), cameras = new Set(), renders = [], joins = [], names = [];
  walk(source, node => {
    if (meshes.test(typeName(node) ?? '')) sites.push(node);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      if (typeName(node.initializer) === 'Scene') scenes.add(node.name.text);
      if (/^(?:Group|Object3D)$/.test(typeName(node.initializer) ?? '')) groups.add(node.name.text);
      if (/Camera$/.test(typeName(node.initializer) ?? '')) cameras.add(node.name.text);
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const { expression, arguments: given } = node, call = expression.name.text;
      if (call === 'render' && given.length > 1 && ts.isIdentifier(given[0]) && ts.isIdentifier(given[1])) renders.push(given.map(each => each.text));
      if (['add', 'attach', 'push'].includes(call)) joins.push({ to: ts.isIdentifier(expression.expression) ? expression.expression.text : undefined, call, given });
    }
    if (ts.isBinaryExpression(node) && ts.isPropertyAccessExpression(node.left) && node.left.name.text === 'name' && ts.isIdentifier(node.left.expression)) names.push({ of: node.left.expression.text, value: node.right });
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'Object.assign' && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) for (const each of node.arguments[1].properties) if (each.name?.text === 'name') names.push({ on: node.arguments[0], value: each.initializer ?? each.name });
  });
  for (const [what, by] of renders) if (cameras.has(by)) scenes.add(what);
  return { sites, scenes, groups, joins, names };
}

function judged(site, { scenes, groups, joins, names }, each, code) {
  const placed = name => handedOn(code, each, each.source, name);
  let owner = site.parent;
  while (owner && !ts.isVariableDeclaration(owner) && !(ts.isBinaryExpression(owner) && ts.isIdentifier(owner.left)) && !ts.isFunctionLike(owner) && !ts.isExpressionStatement(owner)) owner = owner.parent;
  const name = owner && ts.isVariableDeclaration(owner) && ts.isIdentifier(owner.name) ? owner.name.text : owner && ts.isBinaryExpression(owner) && ts.isIdentifier(owner.left) ? owner.left.text : undefined;
  const holds = given => given.some(part => part === site || name !== undefined && ts.isIdentifier(part) && part.text === name);
  const own = names.filter(({ of, on }) => name !== undefined && (of === name || on && ts.isIdentifier(on) && on.text === name) || on === site).map(({ value }) => value);
  const literal = own.flatMap(heads);
  if (literal.length) return literal.every(kindOfName) ? 'named' : `이름 '${literal.find(text => !kindOfName(text))}'`;
  if (own.length) return 'later';
  const joined = joins.filter(({ given }) => holds(given));
  // 월드에 놓지 않는 메시는 이름이 아니라 구조로 가린다: 자기 장면이나 자기 카메라로 그리는 묶음에만 넣거나, 어디에도 넣지 않는다.
  if (joined.length ? joined.every(({ to }) => scenes.has(to) || groups.has(to) && !placed(to)) : name !== undefined && (scenes.has(name) || !placed(name))) return 'apart';
  // 만들어 돌려주는 도우미는 부르는 쪽이 이름을 붙인다. 장면 검사가 그 이름을 본다.
  let home = site.parent;
  while (home && !ts.isFunctionLike(home)) home = home.parent;
  const lists = joined.filter(({ call }) => call === 'push').map(({ to }) => to), returned = [];
  if (home) walk(home, each => { if (ts.isReturnStatement(each) && each.expression) returned.push(each.expression); });
  if (home && ts.isArrowFunction(home) && !ts.isBlock(home.body)) returned.push(home.body);
  if (returned.some(each => gives(each, part => part === site || ts.isIdentifier(part) && [name, ...lists].includes(part.text)))) return 'later';
  return '이름이 없는 메시';
}

/** `sites` 는 메시를 만드는 모든 자리, `strange` 는 어느 종류인지 알 수 없는 자리다. */
export function sitesOf(code) {
  const sites = [], strange = [];
  for (const each of code.values()) {
    const survey = surveyed(each), kind = kindOfFile(each.file)?.kind;
    for (const site of survey.sites) {
      const at = each.file + ':' + lineOf(each.source, site);
      sites.push({ file: each.file, kind, at });
      if (kind) continue;
      const what = judged(site, survey, each, code);
      if (!['named', 'later', 'apart'].includes(what)) strange.push({ at, what });
    }
  }
  return { sites, strange };
}
