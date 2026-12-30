// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 조각을 여닫는 파일만 진짜로 읽고, 그리는 파일은 같은 이름을 내보내는 대역으로 바꾼다.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { watched } from './trace.mjs';

// 이름이 tile- 로 시작해도 그리기만 하는 파일은 대역을 쓴다.
const drawing = /\/world-real\/tile-(grounds|models|shapes)\.js$/;
const real = /\/(world-real\/(tile-[\w-]+|flyover|landing-spots|far-loading|picture-size|geometry|steps|program-ready|warm-turns)|mapped\/(tile-index|buffer-pool|area-index|polygon-coverage|water-level)|shared\/draw-(rules|battle|explore|kinds|profiles\/(battle|explore))|gpu-arrays|webgl-resources|collection-watch)\.js$/;

/** 무엇을 불러도 되는 값. 숫자로는 0, 목록으로는 빈 목록이다. */
export function anything(name = '') {
  const held = new Map();
  return new Proxy(function () {}, {
    get(_, key) {
      if (key === Symbol.toPrimitive) return () => 0;
      // 목록으로는 비었고, `yield*` 로는 쉬지 않고 무엇이든 되는 값을 돌려준다.
      if (key === Symbol.iterator) return () => ({ next: () => ({ done: true, value: anything(name + '()') }) });
      if (key === 'then' || key === 'isObject3D' || typeof key === 'symbol') return undefined;
      if (key === 'length' || key === 'size') return 0;
      if (!held.has(key)) held.set(key, anything(name + '.' + key));
      return held.get(key);
    },
    set(_, key, value) { held.set(key, value); return true; },
    has: () => true,
    apply: () => anything(name + '()'),
    construct: () => anything('new ' + name),
  });
}

function exportsOf(path) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest), names = new Set();
  const declare = name => { if (ts.isIdentifier(name)) names.add(name.text); else for (const each of name.elements) declare(each.name); };
  for (const node of source.statements) {
    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) for (const { name } of node.exportClause.elements) names.add(name.text);
    if (!node.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isVariableStatement(node)) for (const { name } of node.declarationList.declarations) declare(name);
    else if (node.name) names.add(node.name.text);
  }
  return [...names];
}

/** `replace[이름]` 이 있으면 그것을, 없으면 이름에 맞는 빈 대역을 준다. */
export function standIn(replace) {
  globalThis.standInFor = name => watched(name, Object.hasOwn(replace, name) ? replace[name]
    : name.endsWith('Steps') ? function* () { return anything(name); } : anything(name));
  registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context);
      const ours = /\/(game-map|game-mode)\/src\/.*\.js$/.test(found.url) && /\/(game-map|game-mode)\/src\//.test(context.parentURL ?? '');
      return ours && !context.parentURL.endsWith('.test.js') && (!real.test(found.url) || drawing.test(found.url)) ? { ...found, url: found.url + '?stand-in', shortCircuit: true } : found;
    },
    load(url, context, next) {
      if (!url.endsWith('?stand-in')) return next(url, context);
      const names = exportsOf(fileURLToPath(url.slice(0, -'?stand-in'.length)));
      return { format: 'module', shortCircuit: true, source: names.map(name => name === 'default' ? 'export default undefined;' : `export const ${name} = standInFor('${name}');`).join('\n') };
    },
  });
}
