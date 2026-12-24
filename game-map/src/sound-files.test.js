// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const folder = new URL('../../game-mode/public/audio/', import.meta.url);
const { sounds } = JSON.parse(readFileSync(new URL('sounds.json', folder)));
const missing = spawnSync('ffmpeg', ['-version']).error;

/** 파일을 풀어 평균 크기(dB)와 길이(초)를 잰다. */
function heard(file) {
  const { stdout, status, stderr } = spawnSync('ffmpeg', ['-v', 'error', '-i', fileURLToPath(new URL(file, folder)), '-ac', '2', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  assert.equal(status, 0, file + ' ' + stderr);
  const pcm = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.byteLength));
  let power = 0;
  for (const value of pcm) power += value * value;
  return { level: 10 * Math.log10(power / pcm.length), seconds: pcm.length / 96000 };
}

test('효과음의 두 형식은 크기와 길이가 같다', { skip: missing && 'ffmpeg가 없다' }, () => {
  const apart = [];
  for (const [name, { files }] of Object.entries(sounds)) if (name !== 'LoFiBGM') for (const { ogg, m4a } of files) {
    const one = heard(ogg), other = heard(m4a);
    if (Math.abs(one.level - other.level) > 1 || Math.abs(one.seconds - other.seconds) > .03) apart.push(`${m4a} ${(other.level - one.level).toFixed(1)}dB ${(other.seconds - one.seconds).toFixed(3)}초`);
  }
  assert.deepEqual(apart, []);
});
