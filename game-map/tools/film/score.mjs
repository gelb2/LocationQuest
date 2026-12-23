// 효과음에 곡을 얹는다. 나온 wav 를 cut.mjs 에 넣으면 인터넷 없이 틀 수 있는 영상이 된다. 곡 파일은 깃에 넣지 않는다.
// node game-map/tools/film/score.mjs <효과음.wav> <곡 파일> <출력.wav> [--start 63] [--music .434] [--effects 1]
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { cuts, fps, length } from './edit.js';

// 음악 .434 는 상영 페이지의 음악 55 를 유튜브가 실제로 트는 크기다(이 곡에는 유튜브가 음량을 2.06dB 낮춘다).
const { values, positionals: [effects, song, out] } = parseArgs({ allowPositionals: true, options: { start: { type: 'string', default: '63' }, music: { type: 'string', default: '.434' }, effects: { type: 'string', default: '1' } } });
if (!out) { console.error('node game-map/tools/film/score.mjs <효과음.wav> <곡 파일> <출력.wav>'); process.exit(1); }
const RATE = 48000, size = Math.round(length * RATE) * 2, start = Math.round(+values.start * RATE) * 2, dark = cuts().at(-1)[2] / fps;
const run = (args, input) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { input, maxBuffer: 1 << 30 }); if (r.status) throw new Error(String(r.stderr)); return r; };
const load = path => { const { stdout } = run(['-v', 'error', '-i', path, '-ac', '2', '-ar', String(RATE), '-f', 'f32le', '-']); return new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length >> 2); };
const raw = data => Buffer.from(data.buffer, data.byteOffset, data.byteLength), pcm = ['-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-i', '-'];
/** 표본 사이까지 본 최고점(dBTP). */
const peak = data => Number(/True peak:\s+Peak:\s+(-?[\d.]+)/.exec(String(run([...pcm, '-af', 'ebur128=peak=true', '-f', 'null', '-'], raw(data)).stderr))[1]);

const hit = load(effects), tune = load(song), mix = new Float32Array(size);
if (tune.length < start + size) throw new Error('곡이 영상보다 먼저 끝난다');
for (let i = 0; i < size; i++) {
  const t = (i >> 1) / RATE, left = Math.min(1, Math.max(0, (length - .15 - t) / (length - .15 - dark)));
  // 검은 화면이 되면 글이 다 뜰 때까지 천천히 사라진다. 첫 0.02초는 딱 소리가 나지 않게 연다.
  mix[i] = (hit[i] ?? 0) * values.effects + tune[start + i] * values.music * Math.min(1, t / .02) * left * left;
}
// 누르거나 음악을 피하지 않고, 전체 크기만 한 번에 맞춘다. AAC 로 바꾸며 튀는 몫을 남겨 -1.6 dBTP 로 둔다.
const gain = Math.min(1, 10 ** ((-1.6 - peak(mix)) / 20));
for (let i = 0; i < size; i++) mix[i] *= gain;
run(['-v', 'error', '-y', ...pcm, '-c:a', 'pcm_s24le', out], raw(mix));
console.log(`곡 ${values.start}초부터 ${length.toFixed(2)}초, 전체 ${(20 * Math.log10(gain)).toFixed(2)} dB, 최고 ${peak(mix)} dBTP`);
