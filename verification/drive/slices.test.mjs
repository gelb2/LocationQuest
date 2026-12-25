// 정본: [검증](../../WEB-ARCHITECTURE-CANON.md#구현-검사)
// 모의 주행은 게임 코드를 글로 잘라 와 new Function 으로 돌린다. 게임 쪽이 새 이름을 쓰면 자른 조각에는 그 이름이 없다. 건네지 않은 이름을 쓰는 조각을 찾는다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { lostNames } from '../map-structure/names.mjs';

const slices = {}, native = globalThis.Function;
globalThis.Function = new Proxy(native, { construct(make, args) { slices[`${Object.keys(slices).length + 1}번째 조각.js`] = `export function cut(${args.slice(0, -1).join(', ')}) {${args.at(-1)}\n}`; return new make(...args); } });
try { await import('./world.mjs'); }
finally { globalThis.Function = native; }

test('모의 주행이 잘라 돌리는 게임 코드는 건네받은 이름만 쓴다', () => {
  assert.ok(Object.keys(slices).length >= 4, '잘라 돌리는 조각을 받지 못했다');
  // 2026-12-25 frame.js 의 높이 계산이 THREE 를 쓰면서 모의 주행이 멈췄다.
  assert.deepEqual(lostNames(Object.keys(slices), { read: file => slices[file] }).map(({ file, line, name }) => `${file}:${line} ${name}`), []);
});
