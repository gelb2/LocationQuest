// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const folder = new URL('../../game-mode/public/audio/', import.meta.url);
const { sounds } = JSON.parse(readFileSync(new URL('sounds.json', folder)));
const missing = spawnSync('ffmpeg', ['-version']).error;

/** 파일마다 평균 크기(dB)와 길이(초)를 잰다. ffmpeg를 파일마다 띄우지 않고 한 번에 푼다. */
function measure(files) {
  const { status, stderr } = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', ...files.flatMap(file => ['-i', fileURLToPath(new URL(file, folder))]),
    '-filter_complex', files.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,volumedetect@n${i}[o${i}]`).join(';'),
    ...files.flatMap((_, i) => ['-map', `[o${i}]`, '-f', 'null', '-'])], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(status, 0, stderr.slice(-600));
  return files.map((file, i) => {
    // 준비하면서 한 번 0으로 찍는다. 마지막 값이 파일의 값이다.
    const read = name => Number([...stderr.matchAll(new RegExp(`volumedetect@n${i} @ [^\\]]+\\] ${name}: (-?[\\d.]+)`, 'g'))].at(-1)?.[1]);
    const found = { file, level: read('mean_volume'), seconds: read('n_samples') / 96000 };
    assert.ok(Number.isFinite(found.level) && found.seconds > 0, file);
    return found;
  });
}

test('효과음의 두 형식은 크기와 길이가 같다', { skip: missing && 'ffmpeg가 없다' }, () => {
  const pairs = Object.entries(sounds).filter(([name]) => name !== 'LoFiBGM').flatMap(([, { files }]) => files), apart = [];
  for (let i = 0; i < pairs.length; i += 51) {
    const some = pairs.slice(i, i + 51), found = measure(some.flatMap(({ ogg, m4a }) => [ogg, m4a]));
    some.forEach((_, k) => {
      const one = found[k * 2], other = found[k * 2 + 1];
      if (Math.abs(one.level - other.level) > 1 || Math.abs(one.seconds - other.seconds) > .03) apart.push(`${other.file} ${(other.level - one.level).toFixed(1)}dB ${(other.seconds - one.seconds).toFixed(3)}초`);
    });
  }
  assert.deepEqual(apart, []);
});
