// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 지도와 전투의 장면을 만드는 코드. 시작 파일 둘에서 import 를 따라가며 모은다. 다른 화면의 코드와 치트는 따라가지 않는다.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';
import { repository } from './frustum-ban.mjs';

export const starts = [
  'game-map/src/world-real/map.js', 'game-map/src/world-real/map/billboards.js',
  'game-map/src/world-real/map/explore-tools.js', 'game-map/src/battle/index.js',
];
const cheat = /^game-map\/src\/cheat\//;
const { SyntaxKind: Kind } = ts;

export const bare = node => { while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) node = node.expression; return node; };
/** 나무의 모든 마디를 차례로 준다. */
export function walk(node, visit) { visit(node); ts.forEachChild(node, child => walk(child, visit)); }
export const lineOf = (source, node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

/** 숫자로만 이루어진 식의 값. `46 / 663` 도 푼다. */
export function numberOf(node) {
  node = bare(node);
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isPrefixUnaryExpression(node) && node.operator === Kind.MinusToken) { const value = numberOf(node.operand); return value === undefined ? undefined : -value; }
  if (ts.isIdentifier(node) && node.text === 'Infinity') return Infinity;
  if (!ts.isBinaryExpression(node)) return;
  const left = numberOf(node.left), right = left === undefined ? undefined : numberOf(node.right);
  if (right === undefined) return;
  switch (node.operatorToken.kind) {
    case Kind.PlusToken: return left + right;
    case Kind.MinusToken: return left - right;
    case Kind.AsteriskToken: return left * right;
    case Kind.SlashToken: return left / right;
    case Kind.AsteriskAsteriskToken: return left ** right;
  }
}

/** 파일마다 `{ file, source, imports }`. `imports` 는 이 파일의 이름이 가리키는 `{ file, name }` 이다. */
export function sceneCode(root = repository, from = starts) {
  const files = new Map(), queue = [...from];
  while (queue.length) {
    const file = queue.pop();
    if (files.has(file) || cheat.test(file) || !existsSync(join(root, file))) continue;
    const source = ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS), imports = new Map();
    files.set(file, { file, source, imports });
    const follow = text => {
      if (!text.startsWith('.')) return;
      const target = relative(root, join(root, dirname(file), text.split('?')[0]));
      if (/\.[cm]?js$/.test(target)) queue.push(target);
      return target;
    };
    walk(source, node => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        const target = follow(node.moduleSpecifier.text), clause = node.importClause;
        if (!target || !clause) return;
        if (clause.name) imports.set(clause.name.text, { file: target, name: 'default' });
        if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) for (const each of clause.namedBindings.elements) imports.set(each.name.text, { file: target, name: (each.propertyName ?? each.name).text });
      } else if (ts.isCallExpression(node) && node.expression.kind === Kind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) follow(node.arguments[0].text);
    });
  }
  return files;
}
