// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasTexture, Group, Mesh, MeshStandardMaterial } from 'three';
import { sheetUploader } from './world-real/sheet-upload.js';

const canvas = (width, height) => ({ width, height, getContext: () => ({ clearRect() {}, drawImage(...args) { drawn.push(args); } }) });
let drawn = [];

test('큰 글씨 그림은 띠로 나눠 빠짐없이 올리고 마지막에만 줄인 그림을 만든다', t => {
  globalThis.document = { createElement: () => canvas(0, 0) };
  t.after(() => { delete globalThis.document; });
  drawn = [];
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
  assert.equal(drawn.length, copies.length);
  let disposed = 0;
  map.addEventListener('dispose', () => disposed++);
  parts[0].drop();
  assert.equal(disposed, 1);
  uploader.dispose();
});
