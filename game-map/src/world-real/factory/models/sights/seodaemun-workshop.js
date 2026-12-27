// 정본: [서대문형무소 공작사](../../../../../../design/landmarks/MODERN-CANON.md#서대문형무소-공작사)
// 창이 몰린 박공과 그 아래의 하얀 차양, 긴 벽의 빗물관 네 줄로 9~12옥사와 구분한다.
import { Mason, face } from '../mason.js';
import { doorSteps, prisonMaterials } from './prison-modern.js';
import { metal, sheet, wall } from './parts-modern.js';

const length = 30.7, depth = 9.96, eave = 8.41, ridge = 10.68;
const windowOptions = { glass: '#435058', frame: '#6a706d', depth: .231 };
const gate = (a, b, h) => ({ u0: a, u1: b, y0: h, y1: 2.954, door: true, bars: [0, 0], pane: 'lower' });

function entrance(m, f, a, b, h, s) {
  const pale = m.finish('concrete', '#ddd8ca', .39, .46);
  doorSteps(m, f, a - .366, b + .366, -.063, h, 4, .344, s.cap);
  m.slab(f, a - .321, b + .321, 2.933, 3.476, -.214, .257, pale, 'frlu');
  for (const u of [a - .152, b + .152]) m.slab(f, u - .158, u + .158, h - .04, 3.462, -.228, .265, pale, 'flr');
  m.slab(f, a - .4, b + .4, 3.443, 3.731, -.036, 1.064, pale, 'flrtu');
  if (!m.fine) return;
  m.slab(f, a - .418, b + .418, 3.709, 3.761, -.034, 1.089, s.cap, 'flrtu');
  for (let i = 0; i <= 4; i++) {
    const w = .334 + i * .162;
    m.bar(f, (a + b) * .5, 3.445, w, [b - a + .64, .044, .041], '#777a76', metal);
  }
  m.slab(f, a, b, h - .053, h + .017, -.239, .18, s.sill, 'ft');
}

function iron(m, f, holes, s) {
  if (!m.fine) return;
  for (const {u0, u1, y0, y1, door} of holes) {
    if (door) continue;
    m.slab(f, u0 - .052, u1 + .052, y0 - .077, y0 + .018, -.219, .032, s.sill, 'flrt');
    m.slab(f, u0 - .084, u1 + .084, y1 - .014, y1 + .183, -.043, .039, s.dark, 'flru');
    if (u1 - u0 < 1) {
      for (let j = 1; j <= 3; j++) {
        const u = u0 + (u1 - u0) * j / 4;
        m.slab(f, u - .017, u + .017, y0, y1, -.082, -.032, s.sill, 'flr');
      }
      continue;
    }
    m.slab(f, u0, u1, y1 - .415, y1 - .358, -.189, -.022, s.cap, 'ftu');
    for (const u of [u0 + .063, u1 - .063]) m.bar(f, u, (y0 + y1) / 2, -.069, [.044, y1 - y0, .041], '#6f7069', metal);
    for (let k = 1; k < 9; k++) {
      const v = y0 + (y1 - y0) * k / 9;
      m.leaf(f, [[u0, v, -.064], [u1, v, -.064], [u1, v + .019, -.064], [u0, v + .019, -.064]], '#918879', metal);
    }
  }
}

function yard(m, s) {
  const f = face(0, 0, 0, 1), holes = [gate(.648, 1.959, .67)];
  for (let i = 0; i < 8; i++) {
    const u = 4.206 + i * 3.243, half = i < 3 ? .671 : .765;
    for (const [y0, y1] of [[2.142, 3.362], [5.977, 7.323]]) {
      holes.push({ u0: u - half, u1: u + half, y0, y1, pane: y0 < 4 ? 'lower' : 'high', bars: [4, 1] });
    }
  }
  wall(m, f, 0, length, -2.73, eave, s.brick, holes, windowOptions);
  iron(m, f, holes, s);
  entrance(m, f, .648, 1.959, .67, s);
  for (let i = 0; i <= 8; i++) {
    const u = 2.595 + i * 3.243;
    m.slab(f, u - .167, u + .167, -2.71, eave - .07, -.014, .156, s.brick, 'flrt');
    if (m.fine) m.slab(f, u - .191, u + .191, eave - .683, eave - .424, .122, .184, s.dark, 'flrtu');
  }
  m.slab(f, 0, length, 7.949, 8.116, -.018, .122, s.dark, 'fu');
  m.slab(f, 0, length, 8.21, eave, -.014, .218, s.brick, 'ftu');
  if (!m.fine) return;
  for (const u of [8.919, 15.48, 21.97, 28.465]) {
    const point = (h, v) => m.place(m.on(f, u, h, v));
    m.parts.bar(point(.332, .238), point(.152, .482), .084, '#443d37', { sides: 7, ...metal });
    m.bar(f, u, 4.134, .238, [.136, 8.31, .134], '#393331', metal);
    m.bar(f, u, 8.18, .246, [.262, .36, .246], '#413d3b', metal);
    for (const y of [1.276, 3.66, 5.486, 7.288]) m.bar(f, u, y, .21, [.213, .062, .26], '#766357', metal);
  }
}

function gable(m, s, near) {
  const f = near ? face(length, 0, 1, 0) : face(0, -depth, -1, 0);
  const holes = [];
  if (near) {
    holes.push(gate(1.224, 2.51, .863));
    for (const [u0, u1, y0, y1] of [[.831, 2.602, 6.092, 7.345], [3.28, 4.449, 6.092, 7.345], [2.986, 4.414, 2.009, 3.511]]) {
      holes.push({ u0, u1, y0, y1, bars: [5, 1], pane: y0 > 4 ? 'upper' : 'lower' });
    }
    for (const [u0, u1] of [[5.475, 6.277], [7.019, 7.746], [8.438, 9.147]]) {
      for (const y0 of [1.904, 5.749]) holes.push({u0, u1, y0, y1: y0 + .539, bars: [2, 1], pane: y0 > 4 ? 'upper' : 'lower'});
    }
  }
  const top = eave + .308, x = depth / 2;
  wall(m, f, 0, depth, -2.73, top, s.brick, holes, windowOptions);
  if (near) {
    entrance(m, f, 1.224, 2.51, .863, s);
    iron(m, f, holes, s);
    m.slab(f, 2.707, depth, .417, .587, -.026, .072, s.sill, 'ftu');
    m.slab(f, .002, .928, .417, .587, -.018, .073, s.sill, 'ftu');
    if (m.fine) {
      // 차양에 가깝게 붙은 왼쪽 큰 창과 흰 문틀 사이에는 벽돌 한 장이 드러난다.
      for (const u of [1.257, 2.469]) m.slab(f, u - .035, u + .035, .865, 2.92, -.207, -.134, s.dark, 'flr');
      for (const y of [2.181, 2.692]) m.slab(f, 1.227, 2.509, y, y + .04, -.205, -.142, s.dark, 'ft');
    }
  }
  const vents = near ? [[[4.839, 9.026], [4.839, 9.918], [5.43, 9.918], [5.43, 9.026]]] : [];
  m.plate(f, [[0, top], [depth, top], [x, 10.984]], vents, .004, s.brick, { depth: .294, back: true });
  if (near) m.slab(f, 4.748, 5.512, 8.936, 10.008, -.356, -.269, s.dark, 'f');
  for (const u of [0, depth]) {
    const dir = u ? -1 : 1, end = x - dir * .402;
    m.slab(f, Math.min(u, u + dir * .321), Math.max(u, u + dir * .321), -2.73, top + .235, -.107, .176, s.brick, 'flrt');
    m.band(f, [[u, top - .157], [end, 10.657]], .046, [[u, top + .113], [end, 10.921]], .046, s.dark);
    m.sheet(f, [[u, top + .112, -.327], [u, top + .112, .062], [end, 10.927, .062], [end, 10.927, -.327]], s.cap, [0, 1, 0]);
  }
  m.slab(f, x - .407, x + .407, 10.493, 11.176, -.277, .129, s.dark, 'flr');
  m.sheet(f, [[x - .407, 10.493, -.277], [x + .407, 10.493, -.277], [x + .407, 11.176, -.277], [x - .407, 11.176, -.277]], s.brick, [0, 0, -1]);
  m.slab(f, x - .471, x + .471, 11.165, 11.26, -.317, .157, s.cap, 'flrt');
}

function roof(m) {
  const a = -.019, b = length + .019, c = -depth * .5;
  for (const side of [-1, 1]) {
    const at = (x, t, h = 0) => [x, ridge + (eave - ridge) * t + h, c + side * t * (depth / 2 + .167)];
    sheet(m, [at(a, 0), at(a, 1), at(b, 1), at(b, 0)], '#686c70', metal);
    if (!m.fine) continue;
    for (let i = 1; i < 10; i++) {
      const t = i * .1;
      sheet(m, [at(a, t, .017), at(a, t + .009, .017), at(b, t + .009, .017), at(b, t, .017)], '#45494c', metal);
    }
    m.parts.bar(m.place(at(a, 1)), m.place(at(b, 1)), .112, '#3a393b', { sides: 5, ...metal });
  }
  if (m.fine) m.parts.bar(m.place([0, ridge, c]), m.place([length, ridge, c]), .122, '#585b59', { sides: 6, ...metal });
}

export function seodaemunWorkshop(lib, place = {}) {
  const [x, y, z] = place.at ?? [0, 0, 0];
  const m = new Mason(lib, { ...place, at: [x, y + (place.args?.level ?? 0), z] });
  const s = prisonMaterials(m);
  s.brick = m.finish('brick', '#8e5343', .61, .57);
  yard(m, s);
  wall(m, face(length, -depth, 0, -1), 0, length, -2.73, eave, s.brick);
  gable(m, s, true); gable(m, s, false);
  roof(m);
  return m.build('Workshop, Seodaemun Prison');
}
