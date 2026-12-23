// 정본: [기기별 그림 크기](../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, RGBFormat, Texture, UnsignedByteType } from 'three';
import { sheetUploader } from './world-real/sheet-upload.js';

test('a touch device keeps the street plan in two bytes a texel', async t => {
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { delete globalThis.matchMedia; });
  const { slotTextures } = await import('./world-real/plan-textures.js?touch');
  const { plan, texture } = slotTextures(512, 1024, 8);
  assert.equal(plan.format, RGBFormat);
  // 올리는 바이트는 8비트 그대로이고 GPU 가 565 로 담는다.
  assert.equal(plan.type, UnsignedByteType);
  assert.equal(plan.internalFormat, 'RGB565');
  assert.equal(plan.generateMipmaps, true);
  assert.equal(texture.type, UnsignedByteType);
});

test('a canvas for a two byte texture is uploaded as a picture, not as RGBA bytes', t => {
  const context = { clearRect() {}, drawImage() {}, getImageData() { throw new Error('바이트를 꺼내면 안 된다'); } };
  const canvas = (width, height) => ({ width, height, getContext: () => context });
  globalThis.document = { createElement: () => canvas(0, 0) };
  t.after(() => { delete globalThis.document; });
  const sources = [], uploader = sheetUploader({ properties: { has: () => false }, initTexture() {}, copyTextureToTexture: source => sources.push(source) });
  const plan = new Texture(canvas(1024, 1024));
  Object.assign(plan, { format: RGBFormat, internalFormat: 'RGB565' });
  const parts = [];
  uploader.picture(plan, part => parts.push(part));
  for (const part of parts) part.run();
  assert.ok(parts.length > 1);
  assert.ok(sources.every(source => source.isCanvasTexture));
});
