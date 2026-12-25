// 정본: [검증](../../WEB-ARCHITECTURE-CANON.md#구현-검사)
import assert from 'node:assert/strict';
import test from 'node:test';
import { lostImports, lostNames } from './names.mjs';

/** 파일 이름과 본문으로 두 검사를 돌려 `파일:줄 이름` 으로 적는다. */
const names = (sources, options) => lostNames(Object.keys(sources), { ...options, read: file => sources[file] }).map(({ file, line, name }) => `${file}:${line} ${name}`);
const imports = sources => lostImports(Object.keys(sources), { read: file => sources[file] }).map(({ file, line, name, from }) => `${file}:${line} ${name} < ${from}`);

test('가져오지 않은 이름을 쓰면 잡는다', () => {
  // 2026-12-25 ruins.js 가 keep 을 가져오지 않고 불렀고 형 검사는 지나쳤다.
  assert.deepEqual(names({ 'a.js': `import { raise } from './b.js';\nexport function fall(b) {\n  raise(b);\n  keep(b);\n  return { b, spare };\n}` }), ['a.js:4 keep', 'a.js:5 spare']);
  assert.deepEqual(names({ 'a.js': `import { raise, keep } from './b.js';\nexport const fall = b => keep(raise(b));` }), []);
});

test('창에 같은 이름이 있어도 가져오지 않은 것은 잡고, 속성과 자기 이름은 잡지 않는다', () => {
  assert.deepEqual(names({ 'a.js': `export function leave(tile) {\n  close(tile);\n  return top;\n}` }), ['a.js:2 close', 'a.js:3 top']);
  assert.deepEqual(names({ 'a.js': `import { close } from './b.js';\nexport function leave({ name, length: size }, top) {\n  close(name);\n  window.close();\n  return { status: top.length, name, open() {}, find: size };\n}` }), []);
});

test('Node.js 의 이름은 도구에서만 쓴다', () => {
  const sources = { 'a.js': `export const port = process.env.PORT;` };
  assert.deepEqual(names(sources), ['a.js:1 process']);
  assert.deepEqual(names(sources, { node: true }), []);
});

test('파일 머리에 적은 이름은 다른 곳에서 받는 것으로 본다', () => {
  assert.deepEqual(names({ 'a.js': `// 설명\n/* global __battle, top */\nexport const look = () => [__battle.units, top, other];` }), ['a.js:3 other']);
});

test('저쪽 파일이 내보내지 않은 이름을 가져오면 잡는다', () => {
  assert.deepEqual(imports({
    'src/a.js': `import { modelOf, keep } from './b.js';\nexport { raise as lift, gone } from './c.js';\nconst load = async () => { const { modelOf, late: { x }, never } = await import('./b.js'); return [modelOf, x, never]; };`,
    'src/b.js': `export const { modelOf, late } = {};\nfunction keep() {}`,
    'src/c.js': `export * from './d.js';\nexport default 1;`, 'src/d.js': `export function raise() {}`,
  }), ['src/a.js:1 keep < src/b.js', 'src/a.js:2 gone < src/c.js', 'src/a.js:3 never < src/b.js']);
});

test('밖에서 다시 내보내는 것이 섞인 파일과 서로 부르는 파일은 틀렸다고 하지 않는다', () => {
  assert.deepEqual(imports({
    'a.js': `import { Mesh } from './three.js';\nimport { b } from './b.js';\nexport const a = [Mesh, b];`, 'three.js': `export * from 'three';`,
    'b.js': `import { a } from './a.js';\nexport class b { a = a; }`,
  }), []);
});
