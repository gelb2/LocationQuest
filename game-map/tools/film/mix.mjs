// 음악과 효과음을 촬영 기록의 장 번호에 맞춰 섞는다. node game-map/tools/film/mix.mjs <촬영 폴더> <출력.wav>
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cuts, fps, length } from './edit.js';
import { beds, music, musicGain, onEvent, tail } from './sound.js';

const RATE = 48000, [shots, out] = process.argv.slice(2).map(p => resolve(p)), root = new URL('../../../game-mode/public/audio/', import.meta.url).pathname;
const files = new Map(), bus = { music: new Float32Array(length * RATE * 2), effects: new Float32Array(length * RATE * 2) };
function load(name) {
  if (!files.has(name)) {
    const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', `${root}${name}.m4a`, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-'], { maxBuffer: 1 << 28 });
    if (!stdout.length) throw new Error(`${name} 을 읽지 못했습니다`);
    files.set(name, new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length)));
  }
  return files.get(name);
}
/** data 를 at 초에 seconds 만큼 놓는다. 앞뒤는 짧게 여닫아 딱 소리를 막는다. */
function place(target, data, at, { gain = 1, seconds = 60, from = 0, loop = false, chop = 0, low = 0, in: open = .003, out: close = .006 }) {
  const start = Math.round(at * RATE), skip = Math.round(from * RATE), have = data.length / 2 - skip, room = target.length / 2 - start;
  const count = Math.min(room, Math.round(seconds * RATE), loop || chop ? Infinity : have), k = low ? 1 - Math.exp(-2 * Math.PI * low / RATE) : 1, held = [0, 0], piece = chop ? Math.min(have, Math.round(RATE / chop) * 9) : have;
  for (let i = 0; i < count; i++) {
    const n = skip + i % piece, t = i / RATE;
    let g = gain * Math.min(1, t / open, (count - i) / RATE / close);
    if (chop) g *= .12 + .88 * Math.sin(Math.PI * ((t * chop) % 1)) ** 3;
    for (let c = 0; c < 2; c++) { held[c] += (data[n * 2 + c] - held[c]) * k; target[(start + i) * 2 + c] += held[c] * g; }
  }
}

for (const { at, bar, bars } of music) place(bus.music, load('music/LoFiBGM'), at, { from: bar * 1.6, seconds: bars * 1.6, gain: musicGain, in: .002, out: .004 });
const used = {}, list = [];
for (const [id, first, end] of cuts()) {
  const at = first / fps, seconds = (end - first) / fps;
  for (const { file, ring, at: later = 0, to = seconds, ...rest } of beds[id] ?? []) place(bus.effects, load(`sfx/${file}`), at + later, { ...rest, seconds: ring ? 9 : to - later });
  const { events } = JSON.parse(readFileSync(`${shots}/${id}.json`, 'utf8'));
  for (const { frame, kind } of events) {
    const sound = onEvent[kind];
    if (!sound || frame >= end - first || frame < 0) continue;
    const n = used[sound.file] = (used[sound.file] ?? 0) % 4 + 1;
    place(bus.effects, load(`sfx/${sound.file}_v${n}`), (first + frame) / fps, { gain: sound.gain / events.filter(e => e.kind === kind && Math.abs(e.frame - frame) < 1).length ** .45, seconds: 9 });
    list.push({ shot: id, kind, frame: first + frame, file: `${sound.file}_v${n}` });
  }
}
// 마지막 장면은 검은 화면에서 끊기고 낮은 여운만 남는다.
const stop = Math.round(tail[0].at * RATE) * 2;
bus.effects.fill(0, stop); bus.music.fill(0, stop);
for (const { at, file, ...rest } of tail) place(bus.effects, load(`sfx/${file}`), at, { ...rest, seconds: length - at });

// 두 갈래를 더하고 꼭대기만 둥글게 눌러 -2 dBFS 안에 둔다.
const sum = new Float32Array(length * RATE * 2), top = 10 ** (-2 / 20), knee = .66;
let peak = 0, pressed = 0;
for (let i = 0; i < sum.length; i++) { const v = bus.music[i] + bus.effects[i], a = Math.abs(v); if (a > top) pressed++; sum[i] = a <= knee ? v : Math.sign(v) * (knee + (top - knee) * Math.tanh((a - knee) / (top - knee))); peak = Math.max(peak, Math.abs(sum[i])); }
const encode = (data, path) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-i', '-', '-c:a', 'pcm_s24le', path], { input: Buffer.from(data.buffer) }); if (r.status) throw new Error(String(r.stderr)); };
encode(sum, out);
for (const [name, data] of Object.entries(bus)) encode(data, out.replace(/\.wav$/, `-${name}.wav`));
writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify(list, null, 1));
console.log(`소리 ${list.length}개, 최고 ${(20 * Math.log10(peak)).toFixed(2)} dBFS, 눌린 표본 ${(pressed / sum.length * 100).toFixed(2)}%`);
