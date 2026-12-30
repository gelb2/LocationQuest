// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
// 검사기와 시험 빌드가 같은 구문 트리를 사용한다. 공용 지도는 별도 열에 함께 기록한다.
import ts from 'typescript';
import { relative } from 'node:path';

export const sourcePath = /^(?:game-mode|game-map)\/src\/.*\.[cm]?[jt]sx?$/;
export const battlePath = /^(?:game-mode\/src\/|game-map\/src\/(?:battle\/|render\/|shared\/|sound\/|mapped\/timeline\.js$))/;
const storageName = /^(?:localStorage|sessionStorage|indexedDB)$/;
const typeName = /^(?:THREE|T|three)$/;
const isThree = /^(?:three(?:\/.*)?|.*\/(?:compat\/)?three\.js)$/;
const nameOf = key => key?.text ?? key?.getText();
function owner(n) {
  if (n.name) return nameOf(n.name);
  const parent = n.parent;
  if (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent)) return nameOf(parent.name);
  if (ts.isBinaryExpression(parent)) return parent.left.getText();
  if (ts.isCallExpression(parent)) {
    const what = parent.expression;
    if (what.name?.text === 'addEventListener') return 'event.' + nameOf(parent.arguments[0]);
    if (['setTimeout', 'requestAnimationFrame', 'setInterval', 'requestIdleCallback', 'queueMicrotask', 'after'].includes(what.getText())) return what.getText();
  }
  return '';
}

function property(n) {
  if (ts.isPropertyAccessExpression(n)) return nameOf(n.name);
  if (ts.isElementAccessExpression(n)) return nameOf(n.argumentExpression);
}
function receiver(n) {
  if (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) return n.expression.getText();
  return '';
}

export function inspectSource(file, text) {
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (src.parseDiagnostics.length) throw Error(file + ' ' + src.parseDiagnostics[0].messageText);
  const namespaces = new Set(), names = new Set(), audio = new Set(['AudioContext', 'webkitAudioContext']);
  const stores = new Set(), bound = new Map(), rows = [], stack = [];
  function record(n, op, target) {
    const start = n.getStart(), { line, character } = src.getLineAndCharacterOfPosition(start);
    rows.push({ file, line: line + 1, column: character + 1, op, target, path: stack.join('/'),
      start, end: n.end, expression: n.getText().replace(/\s+/g, ' ').slice(0, 120) });
  }
  function register(n) {
    if (ts.isImportDeclaration(n) && isThree.test(n.moduleSpecifier.text)) {
      const { namedBindings: imports, name } = n.importClause ?? {};
      if (name) namespaces.add(name.text);
      if (imports?.name) namespaces.add(imports.name.text);
      for (const { name } of imports?.elements ?? []) names.add(name.text);
    }
    if (ts.isVariableDeclaration(n) && n.initializer) {
      const target = n.initializer.getText(), label = nameOf(n.name);
      if (namespaces.has(target) || typeName.test(target)) {
        if (ts.isObjectBindingPattern(n.name)) for (const id of n.name.elements) names.add(id.name.text);
        else namespaces.add(label);
      }
      if (namespaces.has(receiver(n.initializer)) || names.has(target)) names.add(label);
      if (/(?:^|[. ])(?:webkit)?AudioContext\b/.test(target) && !/[\n;{}]/.test(target)) audio.add(label);
      if (/^(?:(?:window|globalThis)\.)?(?:localStorage|sessionStorage|indexedDB)$/.test(target)) stores.add(label);
      if (ts.isCallExpression(n.initializer) && property(n.initializer.expression) === 'bind') {
        const source = n.initializer.expression.expression;
        if (source && property(source)) bound.set(label, [property(source), receiver(source)]);
      }
    }
    ts.forEachChild(n, register);
  }
  register(src);
  function visit(n) {
    const fn = ts.isFunctionLike(n) && owner(n);
    if (fn) stack.push(fn);
    if (ts.isNewExpression(n)) {
      const name = n.expression.getText(), head = name.split(/[.[]/, 1)[0];
      if (typeName.test(head) || namespaces.has(head) || names.has(name) || /^(?:window|globalThis)\.THREE\b/.test(name)) record(n, 'new', name);
      if (audio.has(name) || /(?:webkit)?AudioContext\b/.test(name)) record(n, 'context', name);
    } else if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
      const base = receiver(n.left);
      if (stores.has(base) || /(?:^|\.)(?:localStorage|sessionStorage)$/.test(base)) record(n, 'store', base);
    } else if (ts.isDeleteExpression(n)) {
      const base = receiver(n.expression);
      if (stores.has(base) || /(?:^|\.)(?:localStorage|sessionStorage)$/.test(base)) record(n, 'store', base);
    } else if (ts.isCallExpression(n)) {
      const call = n.expression, alias = ts.isIdentifier(call) && bound.get(call.text);
      const op = alias ? alias[0] : property(call);
      if (['clone','add','remove','removeFromParent','attach','clear','setItem','removeItem','close','deleteDatabase'].includes(op)) {
        const base = alias ? alias[1] : receiver(call);
        record(n, op, stores.has(base) ? 'localStorage' : base);
      }
    } else if (ts.isIdentifier(n) && (storageName.test(n.text) || audio.has(n.text))) {
      record(n, 'reference', n.text);
    }
    ts.forEachChild(n, visit);
    if (fn) stack.pop();
  }
  visit(src);
  return rows;
}

export function probeSource(file, text) {
  const patches = [];
  for (const row of inspectSource(file, text)) {
    if (row.op !== 'new' && row.op !== 'clone') continue;
    const location = file + ':' + row.line + ':' + row.column;
    patches.push([row.start, '(globalThis.__lqAllocation?.(' + JSON.stringify(location) + ',"' + row.op + '"),']);
    patches.push([row.end, ')']);
  }
  for (const [offset, insert] of patches.sort((a, b) => b[0] - a[0])) text = text.slice(0, offset) + insert + text.slice(offset);
  return text;
}

// 로컬 측정 전용이다. 배포 설정에 연결하지 않는다.
export function battleProbe(root = process.cwd()) {
  return { name: 'battle-hotpath', enforce: 'pre', transform(text, id) {
    const file = relative(root, id.split('?')[0]);
    if (sourcePath.test(file) && !file.includes('.test.')) return { code: probeSource(file, text), map: null };
  } };
}
