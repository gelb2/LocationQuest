// 정본: [세운전자상가](../../../../../../design/landmarks/MODERN-CANON.md#세운전자상가)
// 북쪽 광장의 옥외 승강기와 옥상 사이. 층마다 보이는 유리와 철골은 색이 다른 두께 있는 띠로 나눴다.
import { face } from '../mason.js';
import { metal, opening } from './parts-modern.js';

const x = 10.588, z = -4.11, y = 26.701, r = 1.95, depth = 2.28;
const f = face(x, z, 0, -1);
const mirror = { rough: .21, metal: .35 };
function tower(m, iron, trim) {
  const side = face(x + r, z + depth, 1, 0);
  const west = face(x - r, z, -1, 0);
  const north = face(x, z + depth, 0, 1);
  // 기둥 네 개와 아래층에서 보이는 사선 가새.
  for (const u of [-r, r - .212]) {
    for (const w of [-depth, -.221]) {
      m.slab(f, u, u + .212, 8.119, y + .084, w, w + .221, iron, 'fblr');
    }
  }
  for (const [a, b, c] of [[f, -r, r], [north, -r, r], [side, 0, depth], [west, 0, depth]]) {
    m.leaf(a, opening(b + .187, c - .187, 8.107, y + .028).map(p => [...p, -.125]), '#465258', mirror);
    for (let j = 0; j < 5; j++) {
      const h = 8.151 + (y - 8.151) * j / 5;
      m.slab(a, b + .095, c - .095, h, h + .172, -.19, .021, iron, 'ftu');
      if (!m.fine) continue;
      const edge = (u, v) => m.place(m.on(a, u, v, -.073));
      const brace = (p, q) => m.parts.bar(p, q, .066, '#292c2d', { sides: 4, ...metal });
      brace(edge(j % 2 ? b + .131 : c - .131, h + .098), edge(j % 2 ? c - .125 : b + .125, h + 3.695));
      m.slab(a, (b + c) / 2 - .052, (b + c) / 2 + .052, h, h + 3.811, -.16, -.018, trim, 'flr');
    }
  }
}

function door(m, iron, trim, light) {
  m.slab(f, -r, r, y - .534, y + 4.88, -depth, 0, iron, 'fblrtu');
  m.slab(f, -1.004, 1.004, y, y + 2.325, -.025, .051, trim, 'flrt');
  m.leaf(f, opening(-.531, .531, y + .054, y + 2.111).map(p => [...p, .064]), '#515554', mirror);
  m.slab(f, -1.924, 1.924, y + 2.346, y + 2.456, -.014, .946, trim, 'flrtu');
  m.slab(f, -r - .035, r + .035, y + 4.686, y + 4.885, -depth - .02, .041, iron, 'fblrtu');
  if (!m.fine) return;
  for (const u of [-.59, .59]) m.slab(f, u - .032, u + .032, y + .018, y + 2.236, .031, .099, iron, 'flr');
  m.slab(f, -.646, .646, y + 2.073, y + 2.233, .044, .092, iron, 'fu');
  m.slab(f, -.681, -.594, y + 1.171, y + 1.456, .023, .075, light, 'flrtu');
  m.slab(f, -1.901, 1.901, y + 2.477, y + 2.909, .01, .071, iron, 'flrt');
  for (let i = 0; i <= 7; i++) {
    const u = -1.896 + 3.792 * i / 7;
    m.slab(f, u - .015, u + .015, y + 2.489, y + 4.697, -.012, .087, trim, 'flr');
  }
  for (let j = 0; j < 8; j++) {
    const h = y + 2.496 + j * .057;
    m.slab(f, -1.896, 1.896, h, h + .027, .059, .117, trim, 'ftu');
  }
}

function walkway(m, stone, iron, trim, light) {
  m.slab(f, -1.923, 1.923, y - .598, y, -.059, 11.702, stone, 'flrtu');
  for (const k of [-1, 1]) {
    const u = k * 1.768;
    m.slab(f, u - .174, u + .174, y - .632, y + 1.309, -.042, 11.583, iron, 'fblrtu');
    m.slab(f, u - .184, u + .184, y + 1.289, y + 1.351, -.064, 11.625, trim, 'fblrtu');
    if (!m.fine) continue;
    const g = face(x - k * 1.594, z, k, 0);
    for (const a of [1.174, 6.598]) {
      const left = k > 0 ? a : -a - 3.93;
      m.slab(g, left, left + 3.93, y + .249, y + 1.08, -.018, .028, iron, 'flrt');
      for (let j = 0; j < 5; j++) {
        const lo = left + .13 + j * .764;
        m.slab(g, lo, lo + .521, y + .651, y + .758, .019, .041, light, 'f');
      }
    }
    for (let i = 0; i < 9; i++) {
      m.slab(f, u - .18, u + .18, y - .485, y + 1.329, .553 + i * 1.25, .575 + i * 1.25, trim, 'lrt');
    }
  }
  if (!m.fine) return;
  for (const d of [.76, 4.163, 7.414, 10.66]) {
    m.slab(f, -1.576, 1.576, y - .012, y + .015, d, d + .276, trim, 't');
    for (let j = -16; j <= 16; j++) m.slab(f, j * .093, j * .093 + .03, y + .009, y + .025, d + .021, d + .251, iron, 't');
  }
  for (let d = .393; d < 11.512; d += .536) {
    m.slab(f, -1.574, 1.574, y - .017, y + .009, d, d + .024, trim, 't');
  }
  for (let j = -4; j <= 4; j++) m.slab(f, j * .329, j * .329 + .018, y - .01, y + .008, .164, 11.399, trim, 't');
}

// 옥상 턱은 보행로가 닿는 지점에서 끊는다.
export function sewoonLift(m, s) {
  const iron = m.finish('metal-cassette', '#343438', .392, .421);
  const trim = m.finish('metal-cassette', '#515358', .327, .446);
  tower(m, iron, trim);
  door(m, iron, trim, s.rim);
  walkway(m, s.curb, iron, trim, s.rim);
}
