// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
import { Mason, face } from '../mason.js';
import { beam, cloister, doors, flat, hall, nested, PAINT, pane, stairs } from './parts-palace.js';
import { roundRafter } from './roof-palace.js';
import { plankGate } from './gyeongbokgung.js';
import { chimneyWall, flowerWall, longevity } from './flower-wall-palace.js';

const south = (z, x = 0) => face(x, z, 0, 1);
const north = (z, x = 0) => face(x, z, 0, -1);

// 서행각 안쪽의 작은 창 두 곳은 붉은 판벽에 있고 세 칸은 폭이 넓다. 북쪽 끝 한 칸은 통로다.
function westRoom(m, f, u, span, y, h) {
  const [x, , z] = m.on(f, u, y, 0);
  if (!f.nx || x > -19) return false;
  const a = u - span * .5, b = u + span * .5;
  if (z < 9.9) {
    pane(m, f, a, b, y + 2.182, y + h - .27, -.015, PAINT.post);
    if (f.nx > 0 && m.fine) {
      const turn = nested(m, -22, y, z, Math.PI / 2);
      plankGate(turn, -.92, .92, 0, 2.182, 0, 1.507);
    }
    return true;
  }
  if (f.nx < 0) return false;
  const entry = z > 17.26 && z < 19.72, wide = z < 17.26;
  const radius = wide ? span / 2 - .064 : .682, top = y + h - .29, low = y + (entry ? .14 : .503);
  pane(m, f, a, b, y, top, -.037, '#a95143');
  doors(m, f, u - radius, u + radius, low, top - .181, 0, { ...PAINT, paper: '#dedac0', door: '#527455' },
    { leaves: wide ? 4 : 2, sill: entry ? .163 : 0, latticePitch: .132, transom: entry ? .59 : 0 });
  if (m.fine) {
    for (const v of [u - radius, u + radius]) beam(m, f, v - .062, v + .062, low, top, .04, .121, PAINT.post);
    for (const v of [low, top - .107]) beam(m, f, u - radius - .058, u + radius + .058, v - .075, v + .063, .04, .13, PAINT.post);
    pane(m, f, a, b, y, y + .167, .05, PAINT.post);
  }
  return true;
}

// 남행각 가운데 두 칸. 마당에서 올려다볼 때 단청 띠가 둥근 서까래의 아래를 감싼다.
function gateRafter(m, f, u, top, roof, width, paint) {
  if (f.nz > 0) return false;
  const r = .112, low = roof - .23;
  roundRafter(m, f, [u, top + .1, -width], [0, low, 0], r, { ...paint, tip: '#53905e' });
  const at = (s, t, h) => m.on(f, u * t + s * r, low + t * (top + .1 - low) - r * h, .018 - t * (width + .018));
  for (const t of [-1, 1]) flat(m, [at(.866 * t, 0, 1.57), at(.866 * t, 1, 1.57), at(.869 * t, 1, .51), at(.869 * t, 0, .51)], '#47754e');
  for (const [t, tone] of [[.057, '#823c26'], [.147, '#dfa955'], [.224, '#396085'], [.324, '#8e4735']]) {
    flat(m, [at(-.886, t, 1.62), at(.886, t, 1.62), at(.886, t + .067, 1.62), at(-.886, t + .067, 1.62)], tone);
  }
  const p = (s, v) => m.on(f, r * s, low + r * (v - .76), .025);
  flat(m, [p(-.55, -.22), p(0, -.54), p(.55, -.22), p(0, .46)], '#dfa955');
  for (const t of [-1, 1]) {
    const q = (s, v) => m.on(f, r * s * t, low + r * (v - .76), .033);
    flat(m, [q(0, -.321), q(.581, -.327), q(.398, .233), q(.099, -.017)], '#933426');
    flat(m, [q(0, .117), q(.124, .327), q(.023, .615)], '#cfd4b5');
  }
  return true;
}

/** 만세문. 남행각 지붕을 높이지 않고 연속된 두 칸에 각각 문을 냈다. */
export function jagyeongYard(lib, place) {
  const m = new Mason(lib, place), o = { half: 3.5, eave: .95, h: 2.9, rise: 1.9, bay: 3 };
  cloister(m, [[-23.5, 7.4, .3], [-23.5, 27.2, -.3], [-6.4, 27.2, -.3]], {
    ...o, bay: 2.54, pitch: .504, bayAt: westRoom, left: ['i', 'bbsb'], right: ['sssssso', 'sddsd'], closed: [true, false],
  });
  cloister(m, [[.4, 27.2, -.3], [26.6, 27.2, -.3], [26.6, 8.8, .3]], {
    ...o, left: ['bbsb', 'b'], right: ['sddsd', 'sd'], closed: [false, true],
  });
  const gate = nested(m, -3, -.3, 27.2);
  cloister(gate, [[-3.4, 0, 0], [3.4, 0, 0]], { ...o, bay: 3.4, pitch: .273, rafterAt: gateRafter, left: 'o', right: 'o', closed: [false, false] });
  for (const x of [-1.7, 1.7]) {
    plankGate(gate, x - 1.46, x + 1.46, .5, 2.94, 0, x < 0 ? 1.51 : 0);
    for (const f of [south(3.1, x), north(-3.1, x)]) stairs(gate, f, -1.5, 1.5, .5, f.nz > 0 ? .12 : .25, { lip: 0, curb: .16, count: 2, foot: .07 });
  }
  enclosure(m);
  return m.build('jagyeong-yard');
}

// 전돌 담의 양면을 다른 높이에 세운다. 짧은 것은 청연루 앞, 긴 것은 서쪽 꽃담과 뒤뜰에 쓴다.
function tiledCap(m, a, b, y, width, pitch = .317) {
  const tile = m.finish('roof-tile', '#595c5e', .34, .45);
  const crest = m.finish('stucco', '#595556', .27, .41);
  m.box(a - .018, b + .018, y - .06, y + .048, -width, width, crest, 'fblru');
  m.block([a - .029, b + .029, -width, width], y + .048, [a - .029, b + .029, -.075, .075], y + .222, tile, 'fblrt');
  if (!m.fine) return;
  m.box(a - .037, b + .037, y + .222, y + .301, -.11, .11, crest);
  const n = Math.round((b - a) / pitch);
  for (let i = 0; i < n; i++) {
    const x = a + (i + .5) * (b - a) / n;
    for (const t of [1, -1]) {
      const p = (u, v, h) => [x + u, y + h, t * v];
      const side = p(-.069, width + .022, .024), mid = p(0, width + .021, .106), end = p(.069, width + .022, .024);
      flat(m, [side, mid, end, p(0, width + .024, -.049)], '#787474');
      flat(m, [side, mid, p(0, .071, .259), p(-.053, .074, .211)], '#6a6766');
      flat(m, [end, mid, p(0, .071, .259), p(.053, .074, .211)], '#4d4b4a');
    }
  }
}

function wall(m, a, b, high, belt = 1.024, short = false, patterned = false) {
  const stone = m.finish('long-brick', '#a3907a', .36, .49);
  const brick = m.finish('long-brick', short ? '#a86a52' : '#ad6b56', .3, .45);
  m.box(a, b, -.9, belt, -.236, .236, stone, 'fblr');
  m.box(a, b, belt, high - .06, -.214, .214, brick, 'fblr');
  if (m.fine) {
    m.box(a - .007, b + .007, belt - .025, belt + .035, -.245, .245, m.finish('stone', '#c9ae92', .26, .3), 'fblrt');
    for (const z of [-.222, .222]) for (const h of [high - .149, belt + .12]) pane(m, south(z), a, b, h, h + .039, 0, '#edc096');
  }
  if (m.fine && patterned) flowerWall(m);
  tiledCap(m, a, b, high, .409, patterned ? .241 : .366);
}

// 자경전 십장생굴뚝. 벽체와 연가 윗면까지의 높이는 서로 다르다.
function chimney(m) {
  const a = 1.893, y = 2.36;
  m.box(-a - .06, a + .06, -1, .109, -.341, .361, m.finish('stone', '#cebaa0'));
  m.box(-a, a, .109, y, -.325, .325, m.finish('long-brick', '#bc7961', .32, .45), 'fblr');
  const clay = m.finish('stucco', '#545251', .37, .45);
  tiledCap(m, -2.02, 2.02, y + .18, .564, .245);
  m.box(-a - .07, a + .07, y - .087, y + .182, -.359, .374, m.finish('stone', '#9d6345'));
  if (!m.fine) {
    m.box(-1.74, 1.74, y + .32, 3.212, -.135, .135, clay);
    return;
  }
  longevity(m);
  for (let i = -8; i <= 8; i++) {
    const u = i * .221;
    beam(m, south(0), u - .033, u + .033, y - .089, y + .12, .366, .546, '#714533', 'flru');
  }
  for (let i = 0; i < 10; i++) {
    const u = (i - 4.5) * .354;
    m.box(u - .142, u + .142, 2.754, 3.134, -.14, .14, clay, 'fblr');
    m.block([u - .174, u + .174, -.184, .184], 3.134, [u - .14, u + .14, -.04, .04], 3.212, clay, 'fblrtu');
    pane(m, south(.145), u - .056, u + .056, 2.994, 3.038, 0, '#211f20');
  }
}

// 협경당으로 드나드는 작은 문. 맞은편 마당에서 보이는 두 짝은 녹색이다.
function innerGate(m) {
  const p = nested(m, 15.41, .114, 9.19);
  hall(p, {
    y: .007, white: false, dragon: 0, double: false, pitch: .27,
    levels: [{ bays: [[1.864], [.418]], h: 2.057, plate: .136, r: .088, eave: .633, drop: .107,
      bracket: { kind: 'ik', height: .126, out: .069, tiers: 1 }, fill: ['o', 'o', 'o', 'o'], square: true }],
    roof: { rise: .601, thick: .159, curl: .199, sweep: .125, gable: .46, crest: .169, crestWide: .152, eagle: 0 },
  });
  for (const s of [-1, 1]) {
    const f = face(s * .881, .064, -s * .901, .434);
    const a = s < 0 ? .017 : -.849, b = a + .832;
    beam(p, f, a, b, .085, 2.05, -.05, .056, '#557342', 'flrtu');
    if (!m.fine) continue;
    for (let j = 1; j < 5; j++) pane(p, f, a + j * .166 - .006, a + j * .166 + .006, .092, 2.04, .064, '#3b5331');
    for (const h of [.114, 1.001, 1.9]) beam(p, f, a, b, h, h + .095, .047, .097, '#395834', 'fut');
  }
}

function enclosure(m) {
  wall(nested(m, -24.78, 0, 0, -Math.PI / 2), -23.86, 7.523, 2.923, .79, false, true);
  wall(nested(m, 0, 0, -23.72), -24.78, -3.41, 2.951);
  wall(nested(m, -3.46, 0, 0, -Math.PI / 2), -23.72, -20.747, 2.951);
  const rear = nested(m, 0, 0, -20.747);
  wall(rear, -3.46, -1.42, 2.762);
  wall(rear, 2.32, 30.89, 2.762);
  if (m.fine) {
    chimneyWall(rear, -3.438, -1.469);
    chimneyWall(rear, 2.39, 5.744);
  }
  chimney(nested(m, .45, .42, -20.5));
  wall(nested(m, 30.87, 0, 0, -Math.PI / 2), -20.747, 9.47, 2.73, .961);
  const inner = nested(m, 0, 0, 9.19);
  wall(inner, 9.22, 14.551, 1.887, 1.424, true);
  wall(inner, 16.269, 24.133, 1.887, 1.424, true);
  innerGate(m);
}
