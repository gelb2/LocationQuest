// 정본: [사운드트랙 검사](../../design/BATTLE-CANON.md#음악-플레이어)
// 사운드트랙 검사는 표본 한 칸보다 작은 어긋남만 맞춘다. 음색, 크기, 빠르기, 끊김이 달라진 소리는 그대로 걸린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignSound } from '../../verification/music-file/align.js';

const rate = 48_000, count = rate, from = 200, at = 40;
const tones = [[60, .3, .1], [440, .2, 1], [3100, .1, 2], [9700, .08, .4], [15_300, .05, 1.7]];
/** 높낮이 다섯을 섞은 소리. `move` 는 표본 자리를 바꾼다. */
const sound = (length, move = i => i, change = v => v) => [0, 1].map(side => Float32Array.from({ length }, (_, i) => change(tones.reduce((sum, [hz, size, phase]) => sum + size * Math.sin(2 * Math.PI * hz * move(i) / rate + phase + side), 0), i)));
const file = sound(count + 600);
/** 파일의 `from` 자리가 들은 소리의 `at` 자리에 온다. */
const heard = (move, change) => sound(count + 100, i => move(i - at + from), change);
const alike = (x, y) => { let xy = 0, xx = 0, yy = 0; for (let k = 0; k < count; k++) { xy += x[k] * y[k]; xx += x[k] ** 2; yy += y[k] ** 2; } return { match: xy / Math.sqrt(xx * yy), gain: 10 * Math.log10(xx / yy) }; };
const judge = played => { const { shift, known } = alignSound(file, played, from, at, count), sides = [0, 1].map(side => alike(played[side].subarray(at, at + count), known[side])); return { shift, match: Math.min(...sides.map(s => s.match)), gain: Math.max(...sides.map(s => Math.abs(s.gain))) }; };

test('한 칸보다 작게 어긋난 같은 소리는 제자리를 찾는다', () => {
  for (const off of [0, .19, .46, -.5]) {
    const { shift, match, gain } = judge(heard(i => i + off));
    assert.ok(Math.abs(shift - off) < .01, `${off}: ${shift}`);
    assert.ok(match > .99999 && gain < .01, `${off}: ${match} ${gain}`);
  }
});

test('달라진 소리는 맞추지 않는다', () => {
  assert.ok(judge(heard(i => i + .3, v => v * 1.012)).gain > .1, '크기');
  assert.ok(judge(heard(i => i * 1.0005)).match < .999, '빠르기');
  assert.ok(judge(heard(i => i + .3, (v, i) => i > 20_000 && i < 20_240 ? 0 : v)).match < .999, '끊김');
  assert.ok(judge(heard(i => i + (i > 24_000 ? 3 : 0))).match < .999, '건너뜀');
  const dull = heard(i => i + .3).map(side => side.map((v, i) => i ? .7 * v + .3 * side[i - 1] : v));
  assert.ok(judge(dull).match < .999, '음색');
});
