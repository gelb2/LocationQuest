// 정본: [세운전자상가](../../../../../../design/landmarks/MODERN-CANON.md#세운전자상가)
// 청계천에서 보이는 두 층의 상점. 아래층과 위층의 계단 참은 가게 전면에서 물러난다.
import { face } from '../mason.js';
import { letters } from '../letters.js';
import { metal, opening, wall } from './parts-modern.js';

export const south = face(20.91, -107.78, 0, -1);
const board = '#20222a', ivory = '#e5e3d9', gold = '#e8b15d';
const glow = { rough: .3, metal: .22, glow: .43 };
const blue = { rough: .2, metal: .3, glow: -.014 };
const strip = (m, a, b, y, h, w, color, finish = metal) =>
  m.leaf(south, opening(a, b, y, h).map(p => [...p, w]), color, finish);

export function address(m, f, label, centre, y, depth, size, color, thick = .116, lit = false) {
  if (!m.fine) return;
  const opts = { thick, gap: .115, finish: lit ? glow : metal };
  // 한글 한 칸, 영문 대문자 .72칸. 소문자가 섞인 이름은 글자 폭의 합을 쓴다.
  const width = size * (label === 'Makercity' ? 6.235 :
    [...label].reduce((sum, ch) => sum + opts.gap + (ch === ' ' ? .4 : ch < '가' ? .72 : 1), 0));
  letters(m, f, label, centre - width / 2, y, depth, size, color, opts);
}

function lamps(m, a, b, floor, top) {
  // 조명 가게의 유리 안에 서로 다른 높이의 줄과 갓이 비친다.
  const wire = '#554738';
  for (let i = 0; i < 17; i++) {
    const u = a + (b - a) * (i + .5) / 17, y = top - .39 - .187 * (i * 5 % 6);
    const r = [.11, .147, .192, .22, .154][i % 5];
    strip(m, u - .013, u + .013, y, top, -.066, wire);
    const bulb = Array.from({ length: 7 }, (_, j) => {
      const t = j * Math.PI * 2 / 7;
      return [u + r * Math.cos(t), y + r * Math.sin(t) * (i % 3 ? 1 : .57), -.063];
    });
    m.leaf(south, bulb, i % 3 === 2 ? ivory : gold, glow);
    const z = floor + .14 + (i % 6) * .063;
    strip(m, u - .113, u + .114, z, z + .22, -.058, i % 2 ? '#dfbd83' : '#926335', glow);
  }
}

function shop(m, s, side) {
  const left = side === -1;
  const a = left ? -15.015 : 4.52, b = left ? -4.52 : 15.015;
  m.slab(south, a, b, -1.86, 8.04, -9.16, -.29, s.lower, 'flr');
  for (const x of [a + .143, b - .143]) m.slab(south, x - .148, x + .148, -1.89, 7.8, -.44, 0, s.lower, 'flr');
  m.slab(south, a, b, -1.91, .153, -.33, .033, s.curb, 'flrt');
  for (const [floor, top, cap] of [[.153, 2.778, 3.57], [3.57, 5.746, 7.675]]) {
    const lower = floor < 1;
    strip(m, a + .16, b - .16, floor, top, -.147, left ? '#936a47' : '#38474e', blue);
    m.slab(south, a, b, top, cap, -.362, .028, s.lower, m.fine ? 'flrtu' : 'f');
    if (!m.fine) continue;
    const tint = lower ? left ? '#615549' : '#34333a' : left ? '#5e8fa9' : '#59a6bb';
    strip(m, a + .08, b - .08, top + .049, cap - .039, .047, tint);
    if (!lower) strip(m, a + .1, b - .1, 7.073, 7.62, .061, left ? '#354961' : '#3e677e');
    if (left) lamps(m, a + .37, b - .39, floor, top);
    for (let i = 1; i < 8; i++) {
      const x = a + i * (b - a) / 8, w = i === 4 ? .083 : .035;
      m.bar(south, x, (top + floor) / 2, -.018, [w * 2, top - floor, .248], i === 4 ? '#9e9b91' : '#433d38', metal);
    }
    for (const y of [floor + .05, top - .056]) strip(m, a + .12, b - .12, y - .042, y + .042, .034, '#c7bdb1');
    if (lower) {
      const x = left ? -9.17 : 6.89;
      strip(m, x - .721, x + .721, .133, 2.614, -.021, '#2c3032');
      for (const c of [x - .73, x, x + .73]) m.bar(south, c, 1.407, .016, [.059, 2.56, .09], '#adaa99', metal);
      m.bar(south, x, 1.236, .08, [.39, .086, .081], ivory, metal);
    } else if (!left) {
      for (let i = 0; i < 13; i++) {
        const c = 5.23 + i * .752;
        strip(m, c - .259, c + .259, 3.64, 4.47, -.08, i % 3 ? '#668282' : '#3f654f');
        strip(m, c - .162, c + .162, 3.84, 4.241, -.054, '#b5c9c6');
      }
    }
  }
  if (left) {
    address(m, south, '대영조명', -9.68, 2.926, .089, .478, ivory, .089, true);
    address(m, south, '하나조명', -9.64, 6.022, .087, .594, ivory, .102, true);
  } else {
    address(m, south, 'ELECLOUD', 9.64, 6.055, .095, .513, ivory, .141, true);
    address(m, south, 'ART LUX', 7.17, 2.935, .087, .432, ivory);
  }
}

function entrance(m, s) {
  const f = face(20.91, -100.79, 0, -1);
  wall(m, f, -4.58, 4.58, -1.76, 8.015, s.rim, [
    { u0: -1.89, u1: 1.89, y0: 2.106, y1: 5.09, door: true, bars: [3, 2] },
  ], { glass: '#39424a', frame: '#797972' });
  const n = m.fine ? 12 : 3;
  for (let i = 0; i < n; i++) {
    m.slab(south, -1.827, 1.827, -1.76, 2.11 * (n - i) / n, -7.04, -4.022 + 3.63 * i / (n - 1), s.curb, 'flrt');
  }
  m.slab(south, -4.56, 4.56, 5.69, 7.754, -7.01, .211, s.curb, 'flru');
  for (const d of [-1, 1]) {
    const x = 2.012 * d;
    m.slab(south, x - .155, x + .155, -1.77, 2.23, -7.02, -3.921, s.rim, 'flrt');
    m.slab(south, 3.319 * d - 1.143, 3.319 * d + 1.143, 2.21, 2.67, -7.13, -.078, s.curb, 'flrtu');
    if (!m.fine) continue;
    const p = (y, z) => m.place(m.on(south, x, y, z));
    m.parts.bar(p(1.01, -.188), p(3.01, -3.921), .045, ivory, { sides: 6, ...metal });
    for (const step of [0, 3, 6, 9, 11]) {
      const y = (step + 1) * 2.11 / 12, z = -.29 - step * .33;
      m.parts.bar(p(y, z), p(y + .831, z), .035, ivory, { sides: 5, ...metal });
      m.slab(south, x - .127, x + .128, -1.69, y + .027, z - .429, z + .159, s.rim, 'flrt');
    }
    const c = 3.306 * d;
    strip(m, c - 1.152, c + 1.152, 2.674, 5.724, -.245, d < 0 ? '#845e39' : '#435761', blue);
    if (d < 0) lamps(m, c - 1.117, c + 1.111, 2.81, 5.61);
    m.bar(south, 3.31 * d, 3.074, -.146, [2.41, .89, .104], '#9c6433', metal);
    m.bar(south, 3.31 * d, 3.61, -.146, [2.49, .089, .089], '#968679', metal);
  }
  if (m.fine) {
    m.slab(f, -2.12, 2.12, 5.014, 5.682, -.12, .11, s.screen, 'flru');
    address(m, f, '어서오세요', 0, 5.155, .127, .372, ivory);
  }
}

export function streetShops(m, s) {
  shop(m, s, -1);
  shop(m, s, 1);
  entrance(m, s);
  m.slab(south, -15.015, 15.015, 7.659, 10.82, -.312, 0, s.screen, 'flrt');
  m.slab(south, -4.525, 4.525, 5.664, 9.891, .051, .388, s.screen, 'flrtu');
  strip(m, -4.493, 4.493, 5.717, 9.87, .399, board);
  if (!m.fine) return;
  for (const d of [-1, 1]) {
    const c = 9.75 * d;
    strip(m, c - 5.213, c + 5.213, 8.12, 10.744, .033, '#655d51');
    for (let j = -21; j <= 21; j++) {
      const x = c + j * .24, w = (j + 20) % 5 === 0 ? .041 : .017;
      strip(m, x - w, x + w, 8.124, 10.745, .059, w > .04 ? '#322e29' : '#989185');
    }
    for (const h of [8.14, 9.26, 10.696]) strip(m, c - 5.221, c + 5.221, h, h + .06, .066, '#393937');
  }
  address(m, south, 'Makercity', 0, 9.059, .412, .447, ivory, .119, true);
  address(m, south, 'SEWOON', 0, 7.963, .425, .977, '#faf8ec', .154, true);
  strip(m, -2.841, 2.841, 7.519, 7.593, .417, '#b1aaa0');
  const items = [['전산용품', '컴퓨터', '전자부품', '음향기기', '통신기기'], ['가전제품', '전자응용개발', '노래방', '냉난방기', 'CCTV']];
  for (const [row, names] of items.entries()) {
    for (const [i, name] of names.entries()) address(m, south, name, (i - 2) * 1.452, 6.857 - row * .402, .418, .172, '#c4c6bd', .096);
  }
}
