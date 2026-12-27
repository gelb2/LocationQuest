// 정본: [환기미술관 본관](../../../../../../design/landmarks/MODERN-CANON.md#환기미술관-본관)
// 백석동1가길과 나란한 출입동. 계단을 따라 동쪽으로 올라가면 작은 창과 높은 계단실을 지난다.
import { face } from '../mason.js';
import { stairs, wall } from './parts-modern.js';

const sine = .224, cosine = Math.sqrt(1 - sine * sine);
const porch = face(13.98, 2.13, -cosine, sine);
const span = 5.17, floor = -1.14, brow = 2.015, first = 7.454;
const at = (u, w) => [porch.ox + u * sine - w * cosine, porch.oz + u * cosine + w * sine];

function door(m, s) {
  const f = porch;
  m.slab(f, 0, span, brow, first, -13.2, 0, s.stone, 'fblu');
  m.slab(f, 0, .176, first - .04, first, -13.2, 0, s.stone, 't');
  m.slab(f, 4.971, span, first - .04, first, -13.2, 0, s.stone, 't');
  m.slab(f, 0, span, -4.34, floor, -13.2, -.985, s.stone, 'fblt');
  m.slab(f, .27, span, floor, brow, -13.2, -12.97, s.stone, 'b');
  m.slab(f, 0, .395, floor, brow, -13.2, -.974, s.stone, 'flr');
  m.slab(f, span - .395, span, floor, brow, -2.475, -.974, s.stone, 'flr');
  m.leaf(f, [[.344, floor, -2.146], [4.82, floor, -2.146], [4.82, brow, -2.146], [.344, brow, -2.146]],
    '#365759', { metal: .29, rough: .24 });
  m.slab(f, -.059, 5.224, -4.31, floor + .017, -2.189, .635, s.paving, 'flrt');
  if (!m.fine) return;
  m.slab(f, .01, 5.16, brow - .029, brow + .081, -.14, .054, s.trim, 'flrtu');
  for (const u of [.395, 1.779, 2.585, 3.391, 4.775]) {
    const height = u === 1.779 || u === 3.391 ? 1.072 : brow;
    m.slab(f, u - .045, u + .045, floor, height, -2.19, -2.041, s.edge, 'flr');
  }
  for (const h of [floor, 1.036, brow - .117]) {
    m.slab(f, .364, 4.806, h, h + .113, -2.16, -2.027, s.edge, 'ftu');
  }
  for (const u of [2.491, 2.689]) {
    m.bar(f, u, -.143, -2.019, [.033, .388, .061], '#d1cdb5', { metal: .73, rough: .29 });
    for (const h of [-.337, .051]) m.bar(f, u, h, -2.073, [.036, .035, .167], '#cccac1', { metal: .69 });
  }
}

// 세 칸이 뒤로 물러서면서 한 층씩 높아진다. 출입동은 경사진 마당 쪽에서 지하 전시실과 만난다.
function towers(m, s) {
  const f = porch;
  m.slab(f, .176, 4.971, first - .11, first, -13.2, 0, s.edge, 't');
  for (const [d, top] of [[4.69, 10.666], [8.501, 13.853]]) {
    const front = face(...at(.176, -d), -cosine, sine);
    const h = d < 5 ? first : 10.657;
    const glass = d < 5 ?
      { u0: 1.094, u1: 3.939, y0: first + .043, y1: 9.264, bars: [1, 0] } : null;
    wall(m, front, 0, 4.795, h, top, s.stone, glass ? [glass] : [],
      { frame: '#667879', glass: '#54858a', depth: .236 });
    m.slab(front, 0, 4.795, h - .02, top, d - 13.18, 0, s.stone, 'blrt');
    m.slab(front, -.054, 4.841, top - .014, top + .08, d - 13.225, .046, s.edge, 'fblrt');
    if (d < 5) m.slab(front, .69, 4.319, 9.334, 9.5, -.125, .758, s.trim, 'flrtu');
    else {
      const side = face(...at(4.971, -d), sine, cosine);
      m.slab(side, .503, 2.941, 11.703, 13.011, -.132, .024, s.top, 'f');
      m.slab(side, .225, 3.116, 13.011, 13.182, -.052, 1.056, s.trim, 'flrtu');
    }
    if (!m.fine) continue;
    for (let y = h + .67; y < top; y += .67) {
      const left = glass && y < glass.y1;
      m.slab(front, 0, left ? 1.094 : 4.795, y, y + .016, -.009, .014, s.joint, 'f');
      if (left) m.slab(front, 3.939, 4.795, y, y + .016, -.008, .014, s.joint, 'f');
    }
  }
}

function steps(m, s) {
  const f = face(...at(span, 0), sine, cosine);
  const window = { u0: 6.297, u1: 7.693, y0: 3.09, y1: 5.36, bars: [1, 0] };
  wall(m, f, 0, 13.2, brow, first, s.stone, [window], { frame: '#777e7c', glass: '#477279', depth: .183 });
  m.slab(f, .974, 13.2, -4.34, brow, -.443, 0, s.stone, 'fl');
  for (let flight = 0; flight < 3; flight++) {
    const rise = (4.97 - floor) / 3;
    stairs(m, porch, span - .114, 7.058, floor + flight * rise, floor + (flight + 1) * rise,
      -4.996 - 3.894 * flight, s.paving, { n: 11, tread: .354, bottom: -3.84 });
  }
  m.slab(porch, span - .075, 7.058, -3.852, 4.97, -14.796, -12.784, s.paving, 'lrtb');
  if (!m.fine) return;
  for (let i = 0; i < 33; i++) {
    const y = 4.97 - (4.97 - floor) * i / 33, w = -12.784 + .354 * (i + 1);
    m.slab(porch, 5.219, 6.989, y - .059, y, w - .017, w + .026, s.joint, 'ft');
  }
  for (let y = brow + .063; y < first; y += .68) {
    const split = y > window.y0 && y < window.y1;
    m.slab(f, .031, split ? window.u0 : 13.2, y, y + .013, -.003, .016, s.joint, 'f');
    if (split) m.slab(f, window.u1, 13.2, y, y + .013, -.003, .016, s.joint, 'f');
    m.slab(porch, 0, span, y, y + .017, -.036, .013, s.joint, 'f');
    for (let u = .73; u < span; u += .765) {
      m.slab(porch, u, u + .012, y + .017, Math.min(y + .68, first), -.012, .012, s.joint, 'f');
    }
  }
}

export function entry(m, s) {
  door(m, s);
  steps(m, s);
  towers(m, s);
}
