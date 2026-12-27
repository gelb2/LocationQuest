// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 조건표의 값을 읽는 코드가 종류마다 있는지 문법 나무로 찾는다. 종류의 이름을 글자로 적은 것만 센다.
import ts from 'typescript';
import { bare, lineOf, walk } from './graph.mjs';

const table = 'game-map/src/shared/draw-rules.js', coverFile = 'game-map/src/shared/building-cover.js', slots = ['lod', 'impostor', 'end'];
const read = { lod: ['lod'], impostor: ['impostor'], end: ['end'], edges: slots, picture: ['impostor'], gone: ['end'] };
const { SyntaxKind: Kind } = ts;
const rulesType = { rules: true };

/** 이 파일의 이름이 조건표의 무엇을 가리키는지 찾는 함수를 준다. 답은 `{ rules }`, `{ kinds }`, 없음 가운데 하나다. */
function reader({ file, source, imports }, exported, kinds) {
  const own = new Map(), imported = name => { const at = imports.get(name); return at && (at.file === table ? { table: at.name } : exported.get(at.file + ' ' + at.name)); };
  const join = (a, b) => a?.kinds || b?.kinds ? { kinds: new Set([...a?.kinds ?? [], ...b?.kinds ?? []]) } : a ?? b;
  function meaning(node) {
    node = bare(node);
    if (ts.isIdentifier(node)) return own.get(node.text) ?? imported(node.text) ?? (node.text === 'rules' ? rulesType : undefined);
    if (ts.isCallExpression(node)) return meaning(node.expression)?.table === 'drawRules' ? rulesType : undefined;
    if (ts.isPropertyAccessExpression(node)) {
      const name = node.name.text;
      if (meaning(node.expression)?.rules && kinds.has(name)) return { kinds: new Set([name]) };
      return name === 'rules' ? rulesType : undefined;
    }
    // 이 파일이 표를 부르지 않으면 `rules` 는 다른 규칙일 수 있다.
    if (ts.isElementAccessExpression(node) && meaning(node.expression)?.rules && [...imports.values()].some(from => from.file === table)) return ts.isStringLiteralLike(node.argumentExpression) && kinds.has(node.argumentExpression.text) ? { kinds: new Set([node.argumentExpression.text]) } : { unknown: true };
    if (ts.isConditionalExpression(node)) return join(meaning(node.whenTrue), meaning(node.whenFalse));
    if (ts.isBinaryExpression(node) && [Kind.QuestionQuestionToken, Kind.BarBarToken, Kind.AmpersandAmpersandToken].includes(node.operatorToken.kind)) return join(meaning(node.left), meaning(node.right));
  }
  function bind(name, value) {
    if (!value) return;
    if (ts.isIdentifier(name)) { if (value.rules || value.kinds) own.set(name.text, value); return; }
    if (ts.isObjectBindingPattern(name)) for (const each of name.elements) {
      const key = (each.propertyName ?? each.name).text;
      if (value.rules && kinds.has(key)) bind(each.name, { kinds: new Set([key]) });
    }
  }
  // 뒤에서 넣은 값이 앞의 함수에 쓰이는 일이 있어 두 번 훑는다.
  for (let round = 0; round < 2; round++) walk(source, node => {
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node)) && node.initializer) bind(node.name, meaning(node.initializer));
    else if (ts.isBinaryExpression(node) && node.operatorToken.kind === Kind.EqualsToken && ts.isIdentifier(node.left)) bind(node.left, meaning(node.right));
  });
  for (const node of source.statements) if (ts.isVariableStatement(node) && node.modifiers?.some(each => each.kind === Kind.ExportKeyword)) for (const { name } of node.declarationList.declarations) if (ts.isIdentifier(name) && own.has(name.text)) exported.set(file + ' ' + name.text, own.get(name.text));
  return meaning;
}

/**
 * 장면을 만드는 코드 `code`(graph.mjs) 전체를 읽는다.
 * `reads` 는 종류마다 칸마다 값을 읽는 자리, `touched` 는 그 종류를 다루는 파일, `covering` 은 건물에 가렸는지 묻는 파일과 줄, `unknown` 은 종류를 글자로 적지 않은 자리다.
 */
export function usesOf(code, names) {
  const kinds = new Set(names), exported = new Map(), files = [...code.values()].filter(({ file }) => file !== table && file !== coverFile);
  for (const each of files) reader(each, exported, kinds);
  const reads = new Map(names.map(kind => [kind, Object.fromEntries(slots.map(slot => [slot, new Set()]))])), handed = new Map(names.map(kind => [kind, new Set()]));
  const touched = new Map(names.map(kind => [kind, new Set()])), covering = new Map(), unknown = [], readers = [];
  for (const each of files) {
    const { file, source, imports } = each, meaning = reader(each, exported, kinds), at = node => file + ':' + lineOf(source, node);
    const mark = (found, which, node) => { for (const kind of found.kinds) { touched.get(kind).add(file); for (const slot of which) reads.get(kind)[slot].add(at(node)); } };
    walk(source, node => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const from = imports.get(node.expression.text);
        if (from?.file === coverFile && from.name === 'coveredByBuildings') covering.set(file, lineOf(source, node));
        if (from?.file === table && ['stageOf', 'nearer'].includes(from.name) && node.arguments[0]) {
          const found = meaning(node.arguments[0]);
          if (found?.kinds) mark(found, slots, node); else if (from.name === 'stageOf') readers.push(at(node));
        }
      }
      if (ts.isVariableDeclaration(node) && node.initializer && ts.isObjectBindingPattern(node.name)) {
        const found = meaning(node.initializer);
        if (found?.kinds) for (const { propertyName, name } of node.name.elements) mark(found, read[(propertyName ?? name).text] ?? [], node);
      }
      if (ts.isElementAccessExpression(node) && meaning(node)?.unknown) unknown.push(at(node));
      if (!ts.isPropertyAccessExpression(node) && !ts.isIdentifier(node) && !ts.isElementAccessExpression(node)) return;
      const { parent } = node;
      if (ts.isPropertyAccessExpression(parent) && parent.name === node) return;
      const found = meaning(node);
      if (!found?.kinds) return;
      if (ts.isPropertyAccessExpression(parent) && parent.expression === node) mark(found, read[parent.name.text] ?? [], node);
      else if (ts.isCallExpression(parent) && parent.arguments.includes(node) && !(ts.isIdentifier(parent.expression) && imports.get(parent.expression.text)?.file === table) || (ts.isPropertyAssignment(parent) && parent.initializer === node) || ts.isShorthandPropertyAssignment(parent) || ts.isArrayLiteralExpression(parent) || ts.isReturnStatement(parent)
        || (ts.isBinaryExpression(parent) && parent.operatorToken.kind === Kind.EqualsToken && parent.right === node && !ts.isIdentifier(parent.left))) {
        mark(found, [], node);
        for (const kind of found.kinds) handed.get(kind).add(at(node));
      }
    });
  }
  // 넘겨받은 것을 stageOf 로 고르는 코드가 있으면 넘긴 자리도 세 칸을 읽는 것으로 센다.
  if (readers.length) for (const [kind, places] of handed) for (const place of places) for (const slot of slots) reads.get(kind)[slot].add(place);
  return { reads, touched, covering, unknown };
}
