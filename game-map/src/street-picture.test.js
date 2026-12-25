// 정본: [기기별 그림 크기](../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import test from 'node:test';
import assert from 'node:assert/strict';
import { RGBFormat, UnsignedByteType } from 'three';

// 등급은 화면을 열 때 한 번 정하므로 지도 모듈을 읽기 전에 휴대폰으로 둔다.
globalThis.matchMedia = () => ({ matches: true });
const { sheetUploader } = await import('./world-real/sheet-upload.js');
const { levelsOf, planLevels } = await import('./world-real/plan-levels.js');

test('a touch device keeps the street plan in two bytes a texel', async () => {
  const { slotTextures } = await import('./world-real/plan-textures.js');
  const { plan, texture } = slotTextures(512, 1024, 8);
  assert.equal(plan.format, RGBFormat);
  // 작업자가 묶어 보낸 두 바이트를 그대로 올린다. 줄인 그림도 함께 온다.
  assert.equal(plan.type, 'UNSIGNED_SHORT_5_6_5');
  assert.equal(plan.internalFormat, 'RGB565');
  assert.equal(plan.generateMipmaps, false);
  assert.equal(texture.type, UnsignedByteType);
});

/** 픽셀을 배열로 갖는 캔버스. */
const drawn = (width, colour) => {
  const pixels = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) pixels.set([...colour(x, y), 255], (y * width + x) * 4);
  return { width, height: width, getContext: () => ({ getImageData: (_, y, w, rows) => ({ data: pixels.slice(y * w * 4, (y + rows) * w * 4) }) }) };
};
const colour = (x, y) => [(x * 37 + y * 11) % 256, (x * y) % 256, x > y ? 255 : 0];

test('줄인 그림은 이웃한 네 칸의 평균이고, 두 바이트 그림은 가장 가까운 색이다', () => {
  const width = 256, canvas = drawn(width, colour), full = levelsOf(planLevels(canvas, false)), small = levelsOf(planLevels(drawn(width, colour), true));
  assert.equal(canvas.width, 0);
  assert.deepEqual(full.map(level => level.width), [256, 128, 64, 32, 16, 8, 4, 2, 1]);
  let above = (x, y) => [...colour(x, y), 255];
  for (const [i, { data, width: size }] of full.entries()) {
    assert.deepEqual([data.length, small[i].data.length], [size * size * 4, size * size]);
    const read = (x, y) => [...data.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const want = i ? [0, 1, 2, 3].map(c => above(2 * x, 2 * y)[c] + above(2 * x + 1, 2 * y)[c] + above(2 * x, 2 * y + 1)[c] + above(2 * x + 1, 2 * y + 1)[c] + 2 >> 2) : above(x, y);
      if (read(x, y).join() !== want.join()) assert.fail(`${size}: ${x},${y} ${read(x, y)} 이 아니라 ${want}`);
      const packed = small[i].data[y * size + x], back = [(packed >> 11) * 255 / 31, (packed >> 5 & 63) * 255 / 63, (packed & 31) * 255 / 31];
      for (const c of [0, 1, 2]) if (Math.abs(back[c] - want[c]) > 4.2) assert.fail(`${size}: ${x},${y} 두 바이트 ${back} / ${want}`);
    }
    above = read;
  }
});

test('조각의 평면도는 단계마다 배열로 올리고, 그래픽 칩에 줄이게 하지 않는다', async () => {
  const { slotTextures } = await import('./world-real/plan-textures.js');
  const { plan } = slotTextures(512, 1024, 8), copies = [], parts = [];
  let dropped = 0, sent = 0;
  const fill = () => { const levels = planLevels(drawn(1024, () => [255, 0, 0]), true); plan.image = { data: levels.data, width: 1024, height: 1024 }; plan.mipmaps = levelsOf(levels); plan.onUpdate = () => dropped++; };
  const uploader = sheetUploader({ properties: { has: () => false },
    initTexture(map) { assert.deepEqual([map.source.dataReady, map.mipmapsAutoUpdate, map.onUpdate], [false, false, null]); },
    copyTextureToTexture(source, map, region, at, from, level) { copies.push({ level, y: at.y, rows: source.image.height, texels: source.image.data.length }); } });
  fill();
  uploader.picture(plan, part => parts.push(part), () => sent++);
  assert.ok(parts.every(({ bytes }) => bytes <= 2e6));
  for (const { run } of parts) { assert.deepEqual([sent, dropped], [0, 0]); run(); }
  assert.deepEqual([sent, dropped, plan.source.dataReady, plan.mipmapsAutoUpdate], [1, 1, true, true]);
  for (let level = 0, size = 1024; size >= 1; level++, size /= 2) {
    const own = copies.filter(copy => copy.level === level);
    assert.equal(own.reduce((y, copy) => { assert.equal(copy.y, y); assert.equal(copy.texels, copy.rows * size); return y + copy.rows; }, 0), size);
  }
  // 올리는 동안 조각이 떠나면 남은 띠는 올리지 않는다.
  const before = copies.length, late = [];
  fill();
  uploader.picture(plan, part => late.push(part));
  late[0].run();
  const some = copies.length;
  fill();
  for (const { run } of late.slice(1)) run();
  assert.ok(some > before);
  assert.equal(copies.length, some);
  uploader.dispose();
});
