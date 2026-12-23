// 효과음을 촬영 기록의 장 번호에 맞춰 섞는다. 배경음악은 넣지 않는다. node game-map/tools/film/mix.mjs <촬영 폴더> <출력.wav>
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cuts, fps, length } from './edit.js';
import { beds, far, onEvent, tail, tracer } from './sound.js';

const RATE = 48000, [shots, out] = process.argv.slice(2).map(p => resolve(p)), root = new URL('../../../game-mode/public/audio/', import.meta.url).pathname;
const files = new Map(), size = Math.round(length * RATE) * 2, bus = new Float32Array(size);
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

const used = {}, list = [], variant = file => `sfx/${file}_v${used[file] = (used[file] ?? 0) % 4 + 1}`;
/** 같은 소리가 한꺼번에 몰리면 every 초보다 가까운 것은 하나로 합치고 그만큼만 키운다. */
function gather(events, every = 0) {
  const groups = [];
  for (const { frame } of events) { const last = groups.at(-1); if (last && frame - last.frame < every * fps) last.count++; else groups.push({ frame, count: 1 }); }
  return groups;
}
for (const [id, first, end] of cuts()) {
  const at = first / fps, seconds = (end - first) / fps, [level, low] = far[id] ?? [1, 0];
  for (const { file, ring, at: later = 0, to = seconds, ...rest } of beds[id] ?? []) place(bus, load(`sfx/${file}`), at + later, { ...rest, seconds: ring ? 9 : to - later });
  const { events } = JSON.parse(readFileSync(`${shots}/${id}.json`, 'utf8')), inside = events.filter(({ frame }) => frame >= 0 && frame < end - first);
  for (const [name, { file, gain, every, long = 2.2 }] of Object.entries(onEvent)) {
    const [kind, shell] = name.split(':');
    for (const { frame, count } of gather(inside.filter(e => e.kind === kind && (!shell || e.shell === shell)), every)) {
      const sound = variant(file);
      place(bus, load(sound), (first + frame) / fps, { gain: gain * level * Math.min(1.5, count ** .25), low, seconds: long, out: long * .6 });
      list.push({ shot: id, kind: name, frame: first + frame, file: sound.slice(4) });
    }
  }
  // 예광탄이 이어지는 구간마다 연사음을 깔고 끝소리를 붙인다.
  let run;
  const close = () => { if (!run) return; const from = at + run[0] / fps, long = Math.min((run[1] - run[0]) / fps + .08, seconds - run[0] / fps); place(bus, load(`sfx/${tracer.loop}`), from, { gain: tracer.gain * level, low, loop: true, seconds: long }); if (long > .3) place(bus, load(variant(tracer.end)), from + long, { gain: tracer.gain * level, low, seconds: 3 }); run = undefined; };
  for (const { frame } of inside.filter(e => e.kind === 'shot' && e.shell === 'tracer')) { if (run && frame - run[1] > tracer.hold * fps) close(); if (run) run[1] = frame; else run = [frame, frame]; }
  close();
}
// 마지막 장면은 검은 화면에서 끊기고 낮은 여운만 남는다.
const dark = cuts().at(-1)[2] / fps;
bus.fill(0, Math.round(dark * RATE) * 2);
for (const { at, file, ...rest } of tail) place(bus, load(`sfx/${file}`), dark + at, { ...rest, seconds: length - dark - at });

// 큰 소리가 몰리는 곳은 0.04초 앞을 보고 전체 크기를 미리 낮췄다가 0.35초에 걸쳐 되돌린다. 남은 꼭대기만 둥글게 눌러 -2 dBFS 안에 둔다.
const sum = new Float32Array(size), top = 10 ** (-2 / 20), knee = .66, step = RATE / 200, blocks = Math.ceil(size / 2 / step), need = new Float32Array(blocks), ease = new Float32Array(blocks + 1);
for (let b = 0; b < blocks; b++) { let high = 0; for (let i = b * step * 2; i < Math.min(size, (b + 1) * step * 2); i++) high = Math.max(high, Math.abs(bus[i])); need[b] = Math.min(1, .8 / Math.max(.8, high)); }
for (let b = 0, g = 1; b <= blocks; b++) { const ahead = Math.min(...need.subarray(Math.max(0, b - 1), Math.min(blocks, b + 8)), 1); g = ahead < g ? g + (ahead - g) * .45 : g + (ahead - g) * (1 - Math.exp(-.005 / .35)); ease[b] = g; }
let peak = 0, pressed = 0;
for (let i = 0; i < size; i++) { const n = i >> 1, b = Math.floor(n / step), f = n / step - b, v = bus[i] * (ease[b] + (ease[b + 1] - ease[b]) * f), a = Math.abs(v); if (a > top) pressed++; sum[i] = a <= knee ? v : Math.sign(v) * (knee + (top - knee) * Math.tanh((a - knee) / (top - knee))); peak = Math.max(peak, Math.abs(sum[i])); }
const encode = (data, path) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-i', '-', '-c:a', 'pcm_s24le', path], { input: Buffer.from(data.buffer) }); if (r.status) throw new Error(String(r.stderr)); };
encode(sum, out);
writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify(list, null, 1));
console.log(`소리 ${list.length}개, 최고 ${(20 * Math.log10(peak)).toFixed(2)} dBFS, 눌린 표본 ${(pressed / sum.length * 100).toFixed(2)}%`);
