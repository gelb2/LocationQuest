// 정본: [지도·게임 코드의 층](../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
// 제품 파일의 import 와 함수 길이를 읽는다. 파일을 실행하지 않는다.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';
import { door } from './layers.mjs';

const roots = ['game-map/src', 'game-mode/src'];
const product = name => /\.m?js$/.test(name) && !/\.(test|fixture)\./.test(name);

export function productFiles() {
  return roots.flatMap(root => readdirSync(root, { recursive: true }).map(name => root + '/' + name.replaceAll('\\', '/')).filter(product)).sort();
}

/** 이름이 없는 함수는 담긴 변수·속성이나 부른 함수의 이름을 쓴다. */
function nameOf(node) {
  if (node.name) return node.name.getText();
  const { parent } = node;
  if (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent)) return parent.name.getText();
  if (ts.isBinaryExpression(parent)) return parent.left.getText();
  if (ts.isCallExpression(parent)) return parent.expression.getText().replace(/\s+/g, '').slice(-40) + '()';
  return '이름 없음';
}

/** 빌드 값이 켜졌을 때만 도는 자리인가. */
function guarded(node) {
  for (let child = node; child.parent; child = child.parent) {
    if (ts.isIfStatement(child.parent) && child.parent.thenStatement === child && child.parent.expression.getText() === door.flag) return true;
  }
  return false;
}

/** `imports` 는 가져오는 파일과 줄, `functions` 는 함수의 경로와 줄 수다. */
export function readSource(file, text, has) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const line = at => source.getLineAndCharacterOfPosition(at).line + 1;
  const imports = [], functions = [], unknown = [];
  function add(node, specifier) {
    if (!specifier.startsWith('.')) return;
    const path = posix.normalize(posix.join(posix.dirname(file), specifier.replace(/[?#].*$/, '')));
    if (has(path)) imports.push({ to: path, line: line(node.getStart()), guarded: guarded(node) });
    else if (/\.m?js$/.test(path) && !existsSync(path)) unknown.push({ to: path, line: line(node.getStart()) });
  }
  function visit(node, path) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) add(node, node.moduleSpecifier.text);
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [name] = node.arguments;
      if (name && ts.isStringLiteralLike(name)) add(node, name.text);
      else unknown.push({ to: '글자로 적지 않은 import()', line: line(node.getStart()) });
    }
    // 작업자(Worker)는 new URL('./파일.js', import.meta.url) 로 부른다.
    if (ts.isNewExpression(node) && node.expression.getText() === 'URL' && node.arguments?.[1]?.getText() === 'import.meta.url' &&
        ts.isStringLiteralLike(node.arguments[0]) && /\.m?js$/.test(node.arguments[0].text)) add(node, node.arguments[0].text.replace(/^(?!\.)/, './'));
    if (ts.isFunctionLike(node) && node.body) {
      path = path ? path + ' > ' + nameOf(node) : nameOf(node);
      functions.push({ path, line: line(node.getStart()), lines: line(node.end) - line(node.getStart()) + 1 });
    }
    ts.forEachChild(node, child => visit(child, path));
  }
  visit(source, '');
  return { imports, functions, unknown };
}

export function readProduct(files = productFiles()) {
  const set = new Set(files);
  return new Map(files.map(file => [file, readSource(file, readFileSync(file, 'utf8'), path => set.has(path))]));
}
