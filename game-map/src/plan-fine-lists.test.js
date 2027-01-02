// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// 그림은 한 칸으로 대체하고 요청 처리와 줄인 그림, 버퍼 목록, 칸에 붙이는 경로를 그대로 쓴다.
const parts = 'data:text/javascript,' + encodeURIComponent(`
  export const calls = [], withHalls = x => x, settleWideWater = x => x, withViaducts = x => x;
  export const paintedTile = x => x, unpackLayer = () => {}, sceneFromBytes = x => x, inflate = () => {}, readJson = () => {};
  export const tileShapes = () => ['shape'], shapeBuffers = () => [], knownWoodland = () => {}, planLayout = () => {};
  export const woodland = () => { calls.push('trees'); return ['tree']; };
  export const roadWords = () => { calls.push('words'); return ['word']; };
  export function drawPlan() {
    return { pixels: Uint8Array.of(1), built: Uint8Array.of(2), plan: {
      width: 1, height: 1, transferToImageBitmap: () => Uint8Array.of(7).buffer,
      getContext: () => ({ getImageData: () => ({ data: Uint8Array.of(3, 4, 5, 255) }) })
    } };
  }
`);
const sources = new Set(['./terrain-mask.js', './tile-shapes.js', '../mapped/halls.js', '../mapped/water-level.js',
  '../mapped/viaducts.js', '../mapped/load-tiles.js', '../mapped/load-scene.js', '../mapped/woodland.js', '../mapped/road-words.js']);

test('조각을 고운 그림으로 바꿀 때만 숲 전송과 도로 글자 배치를 건너뛴다', async t => {
  const saved = ['onmessage', 'postMessage', 'OffscreenCanvas'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  t.after(() => {
    for (const [key, was] of saved) if (was) Object.defineProperty(globalThis, key, was); else delete globalThis[key];
  });
  let answer;
  globalThis.OffscreenCanvas = undefined;
  globalThis.onmessage = null;
  globalThis.postMessage = (data, transfer) => { answer = structuredClone(data, { transfer }); };
  const callers = new Set(['plan-worker', 'plan-textures'].map(name => new URL('./world-real/' + name + '.js', import.meta.url).href));
  const hook = registerHooks({ resolve(id, context, next) {
    if (callers.has(context.parentURL) && sources.has(id)) return { shortCircuit: true, url: parts };
    return next(id, context);
  } });
  const { calls } = await import(parts);
  const [, { drawTilePlan }] = await Promise.all([import('./world-real/plan-worker.js'), import('./world-real/plan-textures.js')])
    .finally(() => hook.deregister());
  function ask(input) {
    answer = undefined;
    globalThis.onmessage({ data: { id: 1, landmarks: [], ...input } });
    assert.equal(answer.error, undefined);
    return answer;
  }
  const tile = { manifest: {}, layers: {} };
  const first = ask({ tile, replaced: [] });
  assert.deepEqual([first.woods, first.roadWords, first.shapes], [['tree'], ['word'], ['shape']]);
  assert.deepEqual(calls.splice(0), ['trees', 'words']);
  const fine = ask({ tile });
  assert.deepEqual([fine.woods, fine.roadWords, fine.shapes], [undefined, undefined, undefined]);
  assert.deepEqual(calls, []);
  assert.deepEqual([fine.pixels, fine.built, fine.levels], [first.pixels, first.built, first.levels]);
  assert.deepEqual(fine.buffers, [fine.pixels.buffer, fine.built.buffer, fine.levels.data.buffer]);
  const region = ask({ scene: {} });
  assert.deepEqual([region.woods, region.roadWords, new Uint8Array(region.plan)], [['tree'], undefined, Uint8Array.of(7)]);
  assert.deepEqual(calls.splice(0), ['trees']);

  // 길 그림의 크기를 받으면 따로 보낸다. GPU 에 올린 뒤 놓는 목록(buffers)에는 넣지 않는다.
  globalThis.OffscreenCanvas = class { getContext() { return { canvas: this, fillRect() {}, setTransform() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }) }; } constructor(width, height) { Object.assign(this, { width, height }); } };
  const marked = ask({ tile, bounds: [-480, -480, 480, 480], roads: 1 });
  globalThis.OffscreenCanvas = undefined;
  assert.equal(marked.roads.length, 1);
  assert.equal(marked.buffers.includes(marked.roads.buffer), false);
  assert.deepEqual([first.roads, region.roads], [undefined, undefined]);

  // 작업자를 쓸 수 없는 경우도 같은 그림을 올린다. 준비가 취소된 칸은 건드리지 않는다.
  const slot = () => ({ width: 1, streets: 1, texture: {}, paved: {}, plan: {} });
  const coarse = slot(), near = slot(), cancelled = slot();
  const lists = await drawTilePlan(coarse, tile, {}, [], new Set());
  assert.deepEqual(lists, { woods: first.woods, roadWords: first.roadWords, shapes: first.shapes });
  assert.deepEqual(calls.splice(0), ['trees', 'words']);
  assert.ok(await drawTilePlan(near, tile, {}, [], undefined));
  assert.deepEqual([near.texture.image, near.paved.image, near.plan.mipmaps], [coarse.texture.image, coarse.paved.image, coarse.plan.mipmaps]);
  assert.equal(await drawTilePlan(cancelled, tile, {}, [], undefined, false, undefined, false, () => false), undefined);
  assert.deepEqual(cancelled, slot());
  assert.deepEqual(calls, []);
});
