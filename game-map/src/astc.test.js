// 정본: [60프레임](../../design/BATTLE-CANON.md#60프레임)
import test from 'node:test';
import assert from 'node:assert/strict';
import { astcBlocks, astcPicture } from '../../game-mode/src/enemies/factory/astc.js';

/** 부호기가 쓰는 한 가지 블록 형식의 해독(Khronos Data Format, ASTC). 같은 블록을 Apple 의 해독기(sips)로도 맞춰 보았다. */
function decode(blocks, width, height) {
  const out = new Uint8Array(width * height * 4), across = Math.ceil(width / 4);
  for (let at = 0; at < blocks.length; at += 16) {
    const bit = n => blocks[at + (n >> 3)] >> (n & 7) & 1, read = (from, count) => Array.from({ length: count }, (_, j) => bit(from + j) << j).reduce((a, b) => a | b, 0);
    assert.equal(read(0, 11), 0x53);
    assert.equal(read(11, 2), 0);
    assert.equal(read(13, 4), 8);
    const v = Array.from({ length: 6 }, (_, i) => read(17 + i * 8, 8));
    assert.ok(v[1] + v[3] + v[5] >= v[0] + v[2] + v[4], 'no blue contraction');
    const block = at / 16, left = block % across * 4, top = Math.floor(block / across) * 4;
    for (let i = 0; i < 16; i++) {
      const w = [0, 1, 2].reduce((sum, j) => sum | bit(127 - (i * 3 + j)) << j, 0), six = w << 3 | w, weight = six > 32 ? six + 1 : six;
      const x = left + i % 4, y = top + (i >> 2);
      if (x >= width || y >= height) continue;
      for (let c = 0; c < 3; c++) out[(y * width + x) * 4 + c] = Math.floor(((v[c * 2] << 8 | 128) * (64 - weight) + (v[c * 2 + 1] << 8 | 128) * weight + 32) / 64) >> 8;
      out[(y * width + x) * 4 + 3] = 255;
    }
  }
  return out;
}

const picture = (width, height, at) => Uint8Array.from({ length: width * height * 4 }, (_, i) => i % 4 === 3 ? 255 : at(i / 4 % width | 0, i / 4 / width | 0)[i % 4]);
const worst = (a, b) => a.reduce((most, value, i) => Math.max(most, Math.abs(value - b[i])), 0);

test('a block keeps one colour, two colours and the steps between them', () => {
  const flat = picture(8, 8, () => [107, 111, 74]);
  assert.ok(worst(flat, decode(astcBlocks(flat, 8, 8), 8, 8)) <= 1);
  // Letter and ground, in either order of brightness: the ends swap without blue contraction.
  for (const [ground, letter] of [[[61, 58, 46], [232, 228, 214]], [[232, 228, 214], [176, 36, 30]]]) {
    const marked = picture(8, 8, x => x % 3 === 1 ? letter : ground);
    assert.ok(worst(marked, decode(astcBlocks(marked, 8, 8), 8, 8)) <= 2);
  }
  const ramp = picture(8, 8, x => [40 + x * 8, 50 + x * 8, 30 + x * 6]);
  assert.ok(worst(ramp, decode(astcBlocks(ramp, 8, 8), 8, 8)) <= 3);
});

test('a picture has every level down to one texel, a byte a texel', () => {
  const { mipmaps } = astcPicture(picture(38, 20, (x, y) => [x * 6, y * 12, 90]), 38, 20);
  assert.deepEqual(mipmaps.map(({ width, height }) => [width, height]), [[38, 20], [19, 10], [9, 5], [4, 2], [2, 1], [1, 1]]);
  for (const { data, width, height } of mipmaps) assert.equal(data.length, Math.ceil(width / 4) * Math.ceil(height / 4) * 16);
});
