// 정본: [2D 지도와 핀](../../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// node game-map/tools/factory/materials/pixel-finishes.mjs
// 3D 마감 한 장의 4m를 2D의 가장 가까운 배율(0.3m/픽셀)에 맞춰 읽는다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = new URL('../../../public/assets/facades/', import.meta.url);
export const output = new URL('../../../src/pixel-real/wall-inks.json', import.meta.url);
const size = 16, linear = Float64Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
});
const byte = n => Math.round(255 * (n <= .0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - .055));

/** 무손실 WebP의 맨 윗줄부터 3D와 같은 순서로 읽는다. 어둡고 밝은 곳은 선형 광량으로 바꿔 평균을 낸다. */
export function wallColors(rgb, width) {
  const step = width / size;
  assert.ok(Number.isInteger(step) && step >= 1 && rgb.length === width * width * 3);
  const colors = [];
  for (let y = 0; y < width; y += step) for (let x = 0; x < width; x += step) {
    let r = 0, g = 0, b = 0;
    for (let row = y; row < y + step; row++) {
      let at = (row * width + x) * 3;
      for (let col = 0; col < step; col++) {
        r += linear[rgb[at++]]; g += linear[rgb[at++]]; b += linear[rgb[at++]];
      }
    }
    const samples = step * step;
    colors.push((byte(r / samples) << 16) | (byte(g / samples) << 8) | byte(b / samples));
  }
  return colors;
}

/** 파일 순서가 바뀌어도 마감 이름으로 찾아 쓴다. 3D 마감표의 지문과 원본이 다르면 쓰지 않는다. */
export async function wallInks(read = readFile) {
  const manifest = JSON.parse(await read(new URL('finishes.json', root))), colors = {};
  for (const [layer, { id, color, layer: recorded }] of manifest.finishes.entries()) {
    assert.equal(layer, recorded, id);
    assert.equal(color.file, 'finish-color-' + id + '.webp');
    assert.ok(!Object.hasOwn(colors, id), id);
    const bytes = await read(new URL(color.file, root));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), color.sha256, color.file);
    const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height, info.channels], [manifest.size, manifest.size, 3], color.file);
    colors[id] = wallColors(data, info.width);
  }
  return { size, repeatM: manifest.repeatM, colors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const inks = await wallInks();
  await writeFile(output, JSON.stringify(inks) + '\n');
  console.log('2D 벽 무늬', Object.keys(inks.colors).length, '종', size + '×' + size);
}
