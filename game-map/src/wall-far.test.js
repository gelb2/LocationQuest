// 정본: design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계
import assert from 'node:assert/strict';
import test from 'node:test';
import { synthesizeGrime } from './world-real/factory/texture-synth.js';
import { grimeMean } from './world-real/wall-far.js';

test('멀리서 곱하는 때의 평균은 가까운 벽이 읽는 때 그림의 평균과 같다', () => {
  const size = 256, picture = synthesizeGrime(size), found = { broad: 0, streak: 0, fine: 0, dust: 0 }, all = size * size;
  const smooth = (from, to, value) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < picture.length; i += 4) {
    const [broad, streak, fine, dust] = picture.subarray(i, i + 4).map(Number);
    found.broad += smooth(.35, .85, broad / 255) / all; found.streak += streak / 255 / all; found.fine += fine / 255 / all; found.dust += dust / 255 / all;
  }
  for (const [name, mean] of Object.entries(grimeMean)) assert.ok(Math.abs(found[name] - mean) < .01, `${name} ${found[name].toFixed(3)} ${mean}`);
});
