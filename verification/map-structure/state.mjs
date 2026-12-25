// 정본: [지도·게임 코드의 층](../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
// 큰 함수를 나누기 전에 본다: 바깥 변수마다 바꾸는 함수와 읽는 함수, 넘겨받는 객체의 속성마다 적는 함수.
// node verification/map-structure/state.mjs <파일> <함수> [객체 이름]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const changing = new Set(['set', 'add', 'delete', 'clear', 'push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copy', 'length']);
const assigns = kind => kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;

export function stateOf(file, text, name, object = 'tile') {
  const host = ts.createCompilerHost({}), own = host.getSourceFile;
  host.getSourceFile = (path, ...rest) => path === file ? ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true) : own(path, ...rest);
  const program = ts.createProgram([file], { allowJs: true, noResolve: true, noLib: true }, host), checker = program.getTypeChecker(), source = program.getSourceFile(file);
  const line = node => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  let body;
  (function find(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === name) body ??= node; else ts.forEachChild(node, find); })(source);
  if (!body) throw Error(name + ' 함수가 없습니다.');
  const state = new Map(), fields = new Map();
  function declare(id, what) { if (ts.isIdentifier(id)) state.set(checker.getSymbolAtLocation(id), { name: id.text, what, line: line(id), writes: new Map(), reads: new Map() }); else for (const each of id.elements) if (each.name) declare(each.name, what); }
  for (const each of body.parameters) declare(each.name, 'parameter');
  for (const statement of body.body.statements) {
    if (ts.isVariableStatement(statement)) for (const each of statement.declarationList.declarations) {
      const fn = each.initializer && ts.isFunctionLike(each.initializer);
      declare(each.name, fn ? 'function' : statement.declarationList.flags & ts.NodeFlags.Const ? 'const' : 'let');
    }
    if (ts.isFunctionDeclaration(statement)) declare(statement.name, 'function');
  }
  /** 바로 아래 함수의 이름. 없으면 만드는 동안 도는 자리다. */
  function place(node) {
    let at = '(만드는 동안)';
    for (let child = node; child !== body; child = child.parent) if (ts.isFunctionLike(child)) {
      const { parent } = child;
      at = child.name?.getText() ?? (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) ? parent.name.getText() : at === '(만드는 동안)' ? '줄 ' + line(child) : at);
    }
    return at;
  }
  const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  function writes(node) {
    // a.b.c = 1 과 a.b.push(1) 은 a 를 바꾼다.
    let top = node;
    while ((ts.isPropertyAccessExpression(top.parent) || ts.isElementAccessExpression(top.parent)) && top.parent.expression === top) top = top.parent;
    const { parent } = top;
    if (ts.isBinaryExpression(parent) && parent.left === top && assigns(parent.operatorToken.kind)) return true;
    if ((ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(parent.operator)) return true;
    if (ts.isDeleteExpression(parent)) return true;
    if (ts.isArrayLiteralExpression(parent) && ts.isBinaryExpression(parent.parent) && parent.parent.left === parent) return true;
    return top !== node && ts.isCallExpression(parent) && parent.expression === top && ts.isPropertyAccessExpression(top) && changing.has(top.name.text);
  }
  (function visit(node) {
    if (ts.isIdentifier(node)) {
      const symbol = ts.isShorthandPropertyAssignment(node.parent) ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node), entry = state.get(symbol);
      if (entry && symbol.valueDeclaration?.name !== node && !(ts.isBindingElement(node.parent) && node.parent.name === node)) count(writes(node) ? entry.writes : entry.reads, place(node));
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === object) {
      const field = fields.get(node.name.text) ?? { writes: new Map(), reads: new Map(), values: new Set() };
      fields.set(node.name.text, field);
      const wrote = writes(node.expression);
      count(wrote ? field.writes : field.reads, place(node));
      if (ts.isBinaryExpression(node.parent) && node.parent.left === node && assigns(node.parent.operatorToken.kind) && ts.isStringLiteral(node.parent.right)) field.values.add(node.parent.right.text + '@' + place(node) + ':' + line(node));
    }
    ts.forEachChild(node, visit);
  })(body.body);
  return { state: [...state.values()], fields };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, name, object] = process.argv, { state, fields } = stateOf(file, readFileSync(file, 'utf8'), name, object);
  const list = map => [...map.keys()].join(', ') || '-';
  for (const { name, what, line, writes, reads } of state.filter(each => each.what !== 'function')) console.log(`${what} ${name}:${line} | ${list(writes)} | ${list(reads)}`);
  console.log('\n속성');
  for (const [name, { writes, reads, values }] of fields) console.log(`${name} | ${list(writes)} | ${list(reads)}${values.size ? ' | ' + [...values].join(' ') : ''}`);
}
