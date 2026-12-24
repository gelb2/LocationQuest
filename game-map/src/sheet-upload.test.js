// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasTexture, DataTexture, Group, Mesh, MeshStandardMaterial, Texture, RedFormat } from 'three';
import { sheetUploader } from './world-real/sheet-upload.js';

const canvas = (width, height) => ({ width, height, getContext: () => ({ clearRect() {}, drawImage(...args) { drawn.push(args); }, getImageData: (x, y, width, height) => (read.push([x, y, width, height]), { width, height, data: new Uint8ClampedArray(4) }) }) });
let drawn = [], read = [];

test('큰 글씨 그림은 띠로 나눠 빠짐없이 올리고 마지막에만 줄인 그림을 만든다', t => {
  globalThis.document = { createElement: () => canvas(0, 0) };
  t.after(() => { delete globalThis.document; });
  drawn = [], read = [];
  const known = new Set(), copies = [];
  const renderer = {
    properties: { has: map => known.has(map) },
    initTexture(map) { assert.equal(map.source.dataReady, false); known.add(map); },
    copyTextureToTexture(strip, map, region, at) { copies.push({ y: at.y, rows: strip.image.height, mips: map.generateMipmaps }); },
  };
  const uploader = sheetUploader(renderer), root = new Group(), parts = [];
  const image = canvas(2048, 1000), map = new CanvasTexture(image), small = new CanvasTexture(canvas(64, 64));
  root.add(new Mesh(undefined, new MeshStandardMaterial({ map, emissiveMap: map })), new Mesh(undefined, new MeshStandardMaterial({ map: small })));
  uploader.each(root, part => parts.push(part));
  uploader.each(root, () => assert.fail('같은 그림을 두 번 올린다'));
  assert.equal(parts.length, Math.ceil(1000 / 244));
  assert.ok(parts.every(({ bytes }) => bytes <= 2e6));
  parts.forEach(({ run }, i) => {
    assert.equal(image.width, 2048, i + '번째 띠 전에 원본을 놓았다');
    run();
  });
  // flipY 그림은 아래쪽이 0이다. 위에서부터 자른 띠가 빈틈없이 이어진다.
  let top = 1000;
  for (const { y, rows } of copies) { assert.equal(y + rows, top); top = y; }
  assert.equal(top, 0);
  assert.deepEqual(copies.map(({ mips }) => mips), [false, false, false, false, true]);
  assert.equal(map.generateMipmaps, true);
  assert.equal(map.source.dataReady, true);
  assert.equal(image.width, 0);
  // 페이지에 그린 글씨는 다른 캔버스를 거치지 않고 픽셀을 바로 꺼낸다.
  assert.equal(drawn.length, 0);
  assert.deepEqual(read.map(([x, y, width]) => [x, y, width]), [0, 244, 488, 732, 976].map(y => [0, y, 2048]));
  let disposed = 0;
  map.addEventListener('dispose', () => disposed++);
  parts[0].drop();
  assert.equal(disposed, 1);
  uploader.dispose();
});

test('지면 평면도도 띠로 올리고, 올리는 동안 조각이 떠나면 멈춘다', t => {
  globalThis.document = { createElement: () => canvas(0, 0) };
  t.after(() => { delete globalThis.document; });
  drawn = [];
  let dropped = 0, sent = 0, copies = 0, closed = 0;
  const renderer = { properties: { has: () => false }, initTexture(map) { map.onUpdate?.(map); }, copyTextureToTexture() { copies++; } };
  const uploader = sheetUploader(renderer), plan = new Texture();
  const bitmap = () => ({ width: 2048, height: 2048, close() { this.width = this.height = 0; closed++; } });
  plan.flipY = false;
  const parts = () => { const list = []; plan.image = bitmap(); plan.onUpdate = () => dropped++; uploader.picture(plan, part => list.push(part), () => sent++); return list; };
  const first = parts();
  assert.equal(first.length, 9);
  assert.ok(first.every(({ drop }) => !drop), '다음 조각이 이어 쓰는 그림을 버린다');
  for (const { run } of first) { assert.equal(sent, 0); run(); }
  assert.deepEqual([copies, sent, closed, dropped], [9, 1, 1, 0]);
  assert.equal(drawn.length, 9);
  const second = parts();
  second[0].run();
  plan.image.close();
  second[1].run();
  const third = parts();
  second[2].run();
  assert.equal(copies, 10, '떠난 조각의 띠를 올렸다');
  third[0].run();
  assert.equal(copies, 11);
  uploader.dispose();
});

test('바이트로 옮긴 글씨 그림도 띠로 올리고 페이지의 바이트를 놓는다', () => {
  const copies = [], renderer = { properties: { has: () => false }, initTexture() {}, copyTextureToTexture(strip, map, region, at) { copies.push({ y: at.y, rows: strip.image.height, bytes: strip.image.data.length }); } };
  const uploader = sheetUploader(renderer), root = new Group(), parts = [];
  const map = new DataTexture(new Uint8Array(4096 * 640), 4096, 640, RedFormat);
  map.userData.strips = true;
  root.add(new Mesh(undefined, new MeshStandardMaterial({ map, emissiveMap: map })));
  uploader.each(root, part => parts.push(part));
  assert.equal(parts.length, Math.ceil(640 / Math.floor(2e6 / 4096)));
  for (const { run } of parts) run();
  // flipY 가 없는 그림은 첫 줄부터 차례로 놓는다.
  assert.equal(copies.reduce((y, copy) => { assert.equal(copy.y, y); assert.equal(copy.bytes, copy.rows * 4096); return y + copy.rows; }, 0), 640);
  assert.equal(map.image.data, null);
  assert.equal(map.image.width, 4096);
  uploader.dispose();
});

test('고운 가림 그림은 바이트를 2MB 띠로 나눠 올리고 마지막에 정리를 한 번 부른다', () => {
  const copies = [];
  let dropped = 0;
  const renderer = { properties: { has: () => false }, initTexture(map) { assert.equal(map.source.dataReady, false); },
    copyTextureToTexture(pixels, map, region, at) { copies.push({ y: at.y, rows: pixels.image.height, from: pixels.image.data.byteOffset, bytes: pixels.image.data.byteLength }); } };
  const uploader = sheetUploader(renderer), mask = new DataTexture(new Uint8Array(1024 * 1024 * 4), 1024, 1024), parts = [];
  mask.onUpdate = () => { dropped++; mask.image.data = null; };
  uploader.picture(mask, part => parts.push(part));
  assert.ok(parts.every(({ bytes }) => bytes <= 2e6));
  for (const { run } of parts) run();
  assert.equal(copies.reduce((sum, { rows }) => sum + rows, 0), 1024);
  for (const { y, rows, from, bytes } of copies) assert.deepEqual([from, bytes], [y * 4096, rows * 4096]);
  assert.equal(dropped, 1);
  assert.equal(mask.source.dataReady, true);
  uploader.dispose();
});

test('떠난 조각의 남은 띠는 그 자리를 이어받은 조각의 새 그림을 지우지 않는다', () => {
  const renderer = { properties: { has: () => false }, initTexture() {}, copyTextureToTexture() {} };
  const uploader = sheetUploader(renderer), root = new Group(), parts = [];
  const map = new DataTexture(new Uint8Array(4096 * 640), 4096, 640, RedFormat);
  map.userData.strips = true;
  root.add(new Mesh(undefined, new MeshStandardMaterial({ map })));
  uploader.each(root, part => parts.push(part));
  let disposed = 0;
  map.addEventListener('dispose', () => disposed++);
  parts[0].drop();
  assert.equal(disposed, 1);
  // 간판 재질은 돌려 쓴다. 다음 조각이 같은 텍스처에 새 그림을 담는다.
  map.image = { data: new Uint8Array(4096 * 320), width: 4096, height: 320 };
  parts[1].drop();
  assert.equal(disposed, 1);
  uploader.dispose();
});
