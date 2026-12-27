// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 도산대로와 뒷길의 높이가 다르다. 뒤의 좁은 54.4㎡ 부분이 기계식 주차타워다.
import { Mason, front } from '../mason.js';
import { block, glazed, plain, sides, steel, wall } from './parts-hotel.js';
import { coolers, joints, plinth, rect, rim, roof, soffit, wrapBand } from './parts-hotel4.js';
import { wordmark } from './parts-hotel4-type.js';

const room = rect(.1, 23.55, -19.9, 0);
const spine = [[.1, -19.9], [11.9, -19.9], [11.9, -24], [11.05, -24],
  [10.85, -40.75], [8.9, -40.75], [8.9, -48.35], [1.7, -48.35], [1.7, -40.65], [0, -40.65]];
export const footprint = [[...room.slice(0, 3), ...spine.slice(1)]];
const lower = [...spine.slice(0, 6), ...spine.slice(8)];
const park = spine.slice(5, 9);
const line = 8.22, top = 74.995;
const dark = '#222427', lamp = { rough: .36, glow: 1.16, metal: .33 };
const tones = ['#54697e', '#5a6e85', '#8195ab', '#617b96', '#4e637a'];
const baseTones = ['#30383d', '#424950', '#313a42', '#232b38'];

function skyline(m, stone) {
  const y = 73.8;
  roof(m, room, y, top, stone, m.finish('concrete', '#476254'));
  for (const [i, f] of sides(lower).entries()) {
    if (!i || i === 5) continue;
    plain(m, f, 0, f.L, -1.23, 38.48, stone);
  }
  rim(m, lower, 37.63, 38.48, stone, .25, m.finish('concrete', '#476254'));
  const panels = m.finish('metal-cassette', '#888c87');
  for (const [i, f] of sides(park).entries()) {
    const low = i === 3 ? 38.48 : .715;
    plain(m, f, 0, f.L, low, 69.72, panels);
    if (m.fine) joints(m, f, low, 69.72, i === 3 ? 13 : 29, 5, '#686c66', { line: .032 });
  }
  roof(m, park, 69.12, 69.72, stone, m.finish('concrete', '#999c92'), .25);
  const core = rect(1.3, 11.5, -23.9, -14);
  plinth(m, core, y, 77.6, stone, m.finish('concrete', '#c1b59d'));
  const back = sides(room)[2];
  plain(m, back, 0, 11.65, -3.52, top, stone);
  plain(m, back, 11.65, 12.05, 38.48, top, stone);
  plain(m, back, 22.25, back.L, 38.48, top, stone);
  m.slab(front, 1.3, 11.5, 38.48, y, -23.9, -19.9, stone, 'lr');
  const shaft = wall([11.5, -23.9], [1.3, -23.9]);
  plain(m, shaft, 0, shaft.L, 38.48, y, stone);
  coolers(m, 3, 5.1, -19.45, -17.4, 77.6, 1.12);
  coolers(m, 8.1, 9.6, -19.25, -17.7, 77.6, .92);
}

// 네 글자의 곡선 바깥쪽보다 안쪽을 더 기울여 대소문자가 섞인 호텔 표장을 그린다.
function voco(m, f, u, y, w, h, color, vertical = false) {
  const pos = (x, z, d = 0) => vertical ? [u - z * h, y + x * h, w + d] : [u + x * h, y + z * h, w + d];
  const face = (...ps) => m.leaf(f, ps, color, { rough: .32, metal: .48, glow: vertical ? .08 : .43 });
  const x = -1.971;
  face(pos(x, .974), pos(x + .33, .974), pos(x + .61, .212), pos(x + .494, -.035));
  face(pos(x + .494, -.035), pos(x + .61, .212), pos(x + .943, .974), pos(x + .86, .974));
  const oval = (cx, open) => {
    const outer = t => pos(cx + .445 * Math.cos(t), .478 + .49 * Math.sin(t));
    const inner = t => pos(cx + .216 * Math.cos(t) - .107 * Math.sin(t), .48 + .432 * Math.sin(t));
    const n = open ? 19 : 24;
    const angle = i => open ? .308 + (Math.PI * 2 - .816) * i / n : i * Math.PI * 2 / n;
    for (let i = 0; i < n; i++) {
      const a = angle(i), b = angle(i + 1);
      face(outer(a), outer(b), inner(b), inner(a));
    }
  };
  oval(-.497, false);
  oval(.531, true);
  oval(1.526, false);
}

function signboards(m, f) {
  const trim = '#b3a38e', black = '#272528', cream = '#f2d6b1';
  const a = 19.03, b = 21.472, r = 20.252;
  block(m, f, a, b, 4.405, 5.985, -.071, .074, '#54515b', steel, 'flrtu');
  block(m, f, 22.696, 23.371, 1.129, 1.394, 0, .045, '#505c71', steel, 'flrtu');
  const edge = wall([23.55, 0], [23.55, -19.9]);
  const flag = wall([23.612, -.522], [24.478, -.522]);
  const rear = wall([24.478, -.565], [23.612, -.565]);
  const linen = m.finish('metal-cassette', '#efd08b', .095, .3);
  m.slab(flag, 0, flag.L, 3.65, 7.042, -.043, 0, linen, 'flrtu');
  plain(m, rear, 0, rear.L, 3.65, 7.042, linen);
  for (const y of [3.655, 7.047]) block(m, edge, .506, .592, y - .027, y + .027, -.025, 1.094, black, steel);
  if (!m.fine) return;
  voco(m, f, r, 5.377, .121, .337, cream);
  const strokes = { depth: .024, stretch: .936, thick: .125, spacing: .15, finish: lamp };
  wordmark(m, f, 'AN IHG HOTEL', r, 5.152, .086, .089, cream, strokes);
  block(m, f, r - .648, r + .648, 5.053, 5.076, .079, .124, trim, steel, 'f');
  wordmark(m, f, 'Seoul Gangnam', r, 4.83, .086, .132, cream, { ...strokes, serif: true });
  for (let i = 0; i < 4; i++) {
    const a = 22.806 + i * .146, y = 1.275;
    const p = j => {
      const angle = (j / 5 + .5) * Math.PI, r = j % 2 ? .022 : .049;
      return [a + r * Math.cos(angle), y + r * Math.sin(angle), .052];
    };
    for (let j = 0; j < 10; j++) m.leaf(f, [p(j), p(j + 1), [a, y, .052]], '#efefec', lamp);
  }
  voco(m, flag, .435, 5.418, .009, .282, black, true);
  const turned = {
    parts: m.parts, fine: true, place: p => m.place(p),
    on: (f, a, y, d) => m.on(f, .608 - y, 5.418 + a, d),
  };
  wordmark(turned, flag, 'AN IHG HOTEL', 0, 0, .008, .079, black, { ...strokes, finish: steel });
}

// 보행자 높이에서 난간 뒤와 차양 아래가 함께 보인다.
function gallery(m, f, a, b, inside) {
  const fascia = m.finish('metal-cassette', '#151921');
  const d = inside ? -1.14 : -.72;
  glazed(m, f, a, b, 2.596, 4.274, { cols: 4, rows: 1, spandrel: .25, tones: baseTones, frame: dark, plane: d });
  glazed(m, f, a, b, 5.985, line, { cols: 4, rows: 1, spandrel: 0, tones, frame: dark, plane: -.32 });
  m.slab(f, a, b, 2.596, 2.914, d, -.136, fascia, 'ftu');
  m.slab(f, a, b, 4.274, 5.985, d, -.122, fascia, 'ftu');
  const slots = m.fine ? 8 : 3;
  for (let i = 0; i < slots; i++) {
    const y = 4.324 + 1.598 * i / (slots - 1);
    block(m, f, a, b, y - .023, y + .023, -.122, -.016, '#2d2e34', steel, 'ftu');
  }
  if (!m.fine) return;
  block(m, f, a, b, 2.914, 3.642, -.192, -.175, '#36444b', steel, 'f');
  for (let i = 1; i < 4; i++) {
    const x = a + (b - a) * i / 4;
    block(m, f, x - .022, x + .022, 2.914, 3.657, -.21, -.135, '#c4b8ad', steel, 'flr');
  }
  block(m, f, a, b, 3.644, 3.684, -.19, -.132, '#9a988b', steel, 'ftu');
}

function stairs(m) {
  const from = [21.32, 2.598, -2.174], run = .278, riser = .173;
  const finish = m.finish('stone-large', '#797577'), rail = '#878987';
  const metal = (p, q, r) => m.parts.bar(m.place(p), m.place(q), r, rail, { ...steel, sides: 6 });
  const [x, y, z] = from, steps = 16;
  m.slab(front, x - .04, 23.32, y - .25, y, z, -1.138, finish, 'lrtu');
  for (let i = 0; i < steps; i++) {
    const b = z - i * run, h = y - (i + 1) * riser;
    m.slab(front, x, 23.32, h - .274, h, b - run, b, finish, 'lrtu');
    const step = wall([23.32, b], [x, b]);
    plain(m, step, 0, step.L, h, h + riser, finish);
  }
  if (!m.fine) return;
  for (let i = 0; i <= steps; i += 4) {
    const a = z - i * run, h = y - i * riser;
    metal([23.301, h - .172, a], [23.301, h + .98, a], .023);
  }
  const gap = steps * run, dy = steps * riser;
  const point = (v, w = 0) => [23.301, y + v - dy * w, z - gap * w];
  for (const v of [.236, .456, .688, .974]) metal(point(v), point(v, 1), v > .9 ? .039 : .014);
}

function entrance(m, f) {
  const pier = m.finish('stone-large', '#656169');
  const fascia = m.finish('metal-cassette', dark);
  const edge = sides(room)[1];
  m.slab(f, 16.08, 17.121, -3.52, line, -1.14, 0, pier, 'flr');
  m.slab(f, 22.508, 23.55, -3.52, line, -1.14, 0, pier, 'flr');
  for (const a of [16.08, 22.508]) {
    const b = a + 1.042;
    joints(m, wall([a, 0], [b, 0]), -3.52, line, 19, 1, '#4c494c', { line: .016 });
    if (m.fine) {
      const x = b - .548;
      block(m, f, x - .077, x + .077, 6.999, 7.195, 0, .215, '#292a2d', steel, 'flrtu');
      block(m, f, x - .066, x + .066, 6.981, 6.999, .086, .195, '#efe4cd', lamp, 'fu');
    }
  }
  joints(m, wall([23.55, 0], [23.55, -1.14]), -3.52, line, 19, 1, '#4c494c', { line: .016 });
  gallery(m, f, 17.121, 22.508, false);
  gallery(m, edge, 1.14, 6.676, true);
  m.slab(f, 17.121, 22.508, -3.52, 2.596, -2.53, -1.14, fascia, 'flru');
  m.slab(edge, 1.14, 6.676, -3.52, 2.596, -2.69, -2.25, fascia, 'fr');
  plain(m, edge, 1.14, 6.676, -3.52, -.37, pier);
  soffit(m, rect(17.121, 22.508, -1.14, -.72), 2.596, fascia);
  soffit(m, rect(21.3, 22.41, -6.676, -1.14), 2.596, fascia);
  plain(m, f, 21.3, 23.55, -.37, line, fascia, -6.675);
  for (const [x, y] of [[17.15, 1.155], [18.56, -.086]]) {
    block(m, f, x, 20.413, y, y + .384, -1.14, -1.12, '#726b68', steel, 'f');
  }
  soffit(m, rect(17.12, 23.55, -6.676, 0), line, fascia);
  signboards(m, f);
  stairs(m);
}

function tower(m, stone) {
  const [f, east, , west] = sides(room);
  const skin = m.finish('metal-cassette', '#efe9e1');
  const floor = 8.63;
  plain(m, front, .1, 16.08, -3.52, line, stone);
  plain(m, east, 6.676, east.L, -3.52, line, stone);
  plain(m, west, 0, west.L, -3.52, top, stone);
  wrapBand(m, [f, east], line, floor, .078, skin);
  glazed(m, f, 0, f.L, floor, top, { cols: 20, rows: 14, spandrel: .73, tones, frame: dark, line: .05 });
  glazed(m, east, 0, east.L, floor, top, { cols: 17, rows: 14, spandrel: .73, tones, frame: dark, line: .05 });
  entrance(m, front);
}

export function vocoGangnam(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#d2cfc5', .24, .32);
  skyline(m, stone);
  tower(m, stone);
  return m.build('보코 서울 강남');
}
