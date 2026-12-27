// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 신무문 홍예, 통여장, 이익공 문루. 칸 치수는 국립고궁박물관의 고종 연간 『궁궐지』 경복궁 44쪽.
import { Mason, face } from '../mason.js';
import { hall, PAINT, pane, plaque, range } from './parts-palace.js';

const unit = .306, half = 7.6, deep = 4.3, deck = 5.6;
const radius = 7.5 * unit, spring = 9 * unit;

/** 석축의 배가 앞으로 나오므로 홍예 둘레와 안쪽 통로에도 같은 경사를 준다. */
function portal(m, arc) {
  const stone = m.finish('stone-large', '#c0b9aa', .35, .5), shade = m.finish('stone', '#968c7d', .4, .6);
  const trim = m.fine ? .47 : 0, span = radius + trim, edge = y => deep + .3 * (deck - y) / (deck + 1);
  const inside = [[-radius, -1], ...arc(radius), [radius, -1]];
  const outside = [[-span, -1], ...arc(span), [span, -1]];
  const depth = m.fine ? .075 : 0;
  const at = ([x, y], s, offset = 0) => [x, y, s * (edge(y) + offset)];
  for (const s of [1, -1]) {
    const front = [0, .04, s], wall = (points, mat = stone) => m.poly(points.map(p => at(p, s)), mat, front);
    wall([[-half, -1], [-span, -1], [-span, deck], [-half, deck]]);
    wall([[span, -1], [half, -1], [half, deck], [span, deck]]);
    for (let j = 1; j < outside.length - 2; j++) {
      const p = outside[j], q = outside[j + 1];
      wall([p, q, [q[0], deck], [p[0], deck]]);
    }
    m.poly([at([s * half, -1], -1), at([s * half, -1], 1), at([s * half, deck], 1), at([s * half, deck], -1)], stone, [s, 0, 0]);
    if (!m.fine) continue;
    const blocks = ['#d4cbbc', '#cfc5b5', '#cec7ba'].map(c => m.finish('stone', c, .23, .31));
    for (let j = 1; j < outside.length; j++) {
      const a = inside[j - 1], b = inside[j], c = outside[j], d = outside[j - 1];
      m.poly([a, b, c, d].map(p => at(p, s, depth)), blocks[Math.min(j, outside.length - j) % 3], front);
      m.poly([at(c, s, depth), at(d, s, depth), at(d, s), at(c, s)], shade, [c[0] + d[0], Math.max(0, c[1] + d[1] - 2 * spring), 0]);
    }
  }
  for (let j = 1; j < inside.length; j++) {
    const p = inside[j - 1], q = inside[j];
    m.poly([at(p, 1, depth), at(q, 1, depth), at(q, -1, depth), at(p, -1, depth)], shade, [-p[0] - q[0], Math.min(0, 2 * spring - p[1] - q[1]), 0]);
  }
  m.box(-half, half, -1, deck, -deep, deep, shade, 't');
}

/** 문짝 윗변은 홍예 안쪽 선과 꼭짓점을 공유한다. 맞댄 두 판 위로 널 사이 선을 긋는다. */
function leaves(m, arc) {
  const f = face(0, 0, 0, 1), top = arc(radius), middle = (top.length - 1) / 2;
  for (const side of [top.slice(0, middle + 1), top.slice(middle)]) {
    const a = side[0][0], b = side[side.length - 1][0];
    m.leaf(f, [[a, -.5, 0], [b, -.5, 0], ...side.slice().reverse().map(([u, y]) => [u, y, 0])], PAINT.post);
  }
  if (!m.fine) return;
  for (const s of [-1, 1]) {
    for (let j = -6; j <= 6; j++) {
      const u = j * radius / 7, gap = j ? .011 : .025;
      const i = top.findIndex(p => p[0] >= u), [l, h] = top[i - 1], [r, k] = top[i];
      const y = h + (k - h) * (u - l) / (r - l);
      pane(m, f, u - gap, u + gap, -.5, y - .02, .012 * s, j ? '#622c21' : '#462319');
    }
  }
}

function parapet(m) {
  const brick = m.finish('long-brick', '#73685e', .4, .4), cap = m.finish('stucco', '#686864', .4, .5);
  for (const [mat, y0, y1, w, t] of [[brick, deck, deck + 1, -.02, .4], [cap, deck + 1, deck + 1.2, .06, .56]]) {
    const X = half + w, Z = deep + w;
    for (const s of [-1, 1]) {
      const faces = mat === cap ? 'fbtu' : 'fb';
      m.slab(face(0, s * Z, 0, s), -X, X, y0, y1, -t, 0, mat, faces + 'lr');
      m.slab(face(s * X, 0, s, 0), -Z + t, Z - t, y0, y1, -t, 0, mat, faces);
    }
  }
}

export function sinmumun(lib, place) {
  const m = new Mason(lib, place), steps = m.fine ? 16 : 8;
  const arc = r => range(steps + 1, i => [-Math.cos(i * Math.PI / steps) * r, spring + Math.sin(i * Math.PI / steps) * r]);
  portal(m, arc);
  leaves(m, arc);
  parapet(m);
  const bays = [[8, 17, 8], [8.25, 8.25]].map(row => row.map(v => v * unit)), h = 8 * unit;
  hall(m, {
    y: deck, beasts: 5, pitch: .44,
    levels: [{ bays, h, r: .2, fill: ['o', 'o', 'o', 'o'], eave: 1.57, bracket: { kind: 'ik', height: .5, out: .38, tiers: 2 } }],
    roof: { X: 7.48, Z: 4.48, rise: 3.6, ridgeLength: 6.1, curl: .6, sweep: .35, eagle: 1, crest: .6, crestWide: .36 },
  });
  plaque(m, face(0, bays[1][0], 0, 1), 0, deck + h - .05, .5, 2, .75, '神武門');
  return m.build('sinmumun');
}
