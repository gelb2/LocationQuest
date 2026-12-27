// 정본: [대한민국역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#대한민국역사박물관)
// 광장과 북쪽 길로 이어지는 ㄱ자 화면. 영상이 바뀌는 곳은 남서쪽 사진의 수목 색과 양쪽 띠만 남긴다.
import { face, front } from '../mason.js';
import { label } from './sight-name-modern.js';
import { metal } from './parts-modern.js';

const lit = { rough: .36, metal: .19, glow: .26 };
const left = -.636, end = 54.364, shift = 1.086, low = 13.44, high = 23.14;
const backing = '#4d5058';

// 북쪽에서 광장 쪽으로 이어지는 능선과 양지의 잎. 꺾이는 지점에서 같은 높이를 쓴다.
function landscape(m, f, start, end, z, side) {
  const horizon = t => 16.23 + Math.min(5.29, Math.abs(t - 9) * .249) + .44 * Math.sin(t * .58);
  const layers = ['#a2b3b9', '#82968a', '#55674b', '#424e37'];
  const h = (u, j) => {
    const t = u - (side ? end : start);
    const ridge = Math.sin(t * .8 + j * 2.1) * .277 + Math.cos(t * 3.73 - j) * .183;
    return Math.max(14.19, horizon(t) + ridge + 1.08 - j * .872);
  };
  const n = Math.ceil((end - start) / (m.fine ? .55 : 3.7));
  const x = i => start + (end - start) * i / n;
  const tile = (v, d, color) => m.leaf(f, v.map(([a, b]) => [a, b, z + d]), color, lit);
  for (let j = 0; j < layers.length; j += m.fine ? 1 : 2) {
    for (let k = 0; k < n; k++) {
      const a = x(k), b = x(k + 1);
      tile([[a, low], [a, h(a, j)], [b, h(b, j)], [b, low]], .044 + .009 * j, layers[j]);
    }
  }
  if (!m.fine) return;
  const sun = ['#9ba068', '#ebd6b5', '#b7af76', '#686f42', '#e7e6ce', '#9f8c67'];
  for (let i = 1; i < n; i++) {
    const a = x(i), cap = h(a, 1);
    for (let j = 0; j < 5; j++) {
      const t = .5 * Math.sin(31.78 * i + 16.34 * j) + .5;
      const y = low + .178 + (j + t) * (cap - low - .331) / 5;
      const w = .166 + .08 * Math.cos(i * j * 2.64);
      tile([[a - w, y], [a + w, y + .144], [a + .029, y - .068]], .078 + j * .005, sun[(i + j * 5) % sun.length]);
    }
  }
  if (side) return;
  // 남서쪽에서 보이는 왼편의 처마 선 두 줄.
  for (let j = 0; j < 2; j++) {
    const y = 15.09 + j * 1.582;
    const p = i => [start + (9.1 - j * .4) * i / 10, y + .789 * (i / 10) ** 3];
    for (let i = 0; i < 10; i++) {
      const [a, b] = p(i), [c, d] = p(i + 1);
      tile([[a, b], [c, d], [c, d + .28], [a, b + .28]], .117, '#523d3c');
      tile([[a, b], [c, d], [c, d - .962], [a, b - .962]], .112, i % 2 ? '#905b4d' : '#b3785d');
    }
  }
}

function screen(m, f, a, b, z, steel, side) {
  const leaf = (x, u, y, t, d, color, finish = lit) => m.leaf(f, [[x, y, d], [u, y, d], [u, t, d], [x, t, d]], color, finish);
  m.slab(f, a, b, low - .096, high + .094, side ? z - 2.55 : z - 1.23, z, steel, 'flrtu');
  leaf(a, b, low, high, z + .032, '#d3e3e9');
  landscape(m, f, side ? a + 5.9 : a, side ? b : b - 5.9, z, side);
  if (m.fine) for (let i = 0; i < 5; i++) {
    const y = high - .181 - i * .136;
    leaf(a, b, y, y + .118, z + .136, i % 2 ? '#534455' : '#90778b');
  }
  const border = side ? a : b - 5.9;
  leaf(border, border + 5.9, low, high, z + .143, backing);
  for (let j = 0; j < 4; j++) {
    const x = border + j * 1.45;
    leaf(x, x + .34, low, high, z + .153, '#66575e', metal);
  }
  for (const y of [low + 3.21, low + 6.43]) leaf(border, border + 5.9, y - .04, y + .04, z + .161, '#343039');
}

// 청색 원판 위에 붉은 호와 안쪽의 흰 곡선을 겹친다. 세 색의 깊이를 분리한다.
function emblem(m, f, x, y, z, r) {
  const n = 32, blue = '#173e71';
  const p = (u, v, w) => [x + r * u, y + r * v, z + w];
  const orbit = (i, w) => p(Math.cos(i * 2 * Math.PI / n), Math.sin(i * 2 * Math.PI / n), w);
  for (let i = 0; i < n; i++) {
    m.leaf(f, [p(0, 0, 0), orbit(i, 0), orbit(i + 1, 0)], blue, metal);
    if (i < 10 || i >= 26) m.leaf(f, [p(0, 0, .009), orbit(i, .009), orbit(i + 1, .009)], '#b3203a', metal);
  }
  const cap = i => p(.105 + .79 * Math.cos(i * Math.PI / 16), .795 * Math.sin(i * Math.PI / 16), .019);
  const curl = i => p(.105 + .79 * Math.cos(i * Math.PI / 16), -.795 * Math.sin(i * Math.PI / 16), .019);
  const wave = i => {
    const a = i * Math.PI / 8;
    return p(.105 + (i <= 8 ? .395 : -.395) + .395 * Math.cos(a), .321 * Math.sin(a), .032);
  };
  for (let i = 0; i < 16; i++) {
    m.leaf(f, [cap(i), cap(i + 1), curl(i + 1), curl(i)], '#f4f3ed', metal);
    const base = j => {
      const a = j * Math.PI / 16;
      return p(.105 + .79 * Math.cos(a), -.67 * Math.sin(a), .032);
    };
    m.leaf(f, [wave(i), wave(i + 1), base(i + 1), base(i)], blue, metal);
  }
}

export function museumScreen(m, edge) {
  const dark = m.finish('panel', '#45434a', .13, .14);
  screen(m, front, left, end, shift, dark, false);
  screen(m, face(left, 0, -1, 0), shift - 26, shift, 0, dark, true);
  m.box(left - .106, left + .04, low - .096, high + .094, shift - .041, shift + .132, dark, 'fltu');
  if (!m.fine) return;
  // 광화벽화 설치 뒤 상단 띠 양쪽에 영문과 한글을 놓고 그 사이에 상징을 붙였다.
  for (let j = 0; j < 18; j++) {
    const x = 39.53 + j * 1.172;
    m.slab(front, x - .044, x + .044, 26.225, 26.944, -.03, 1.11, edge, 'flrt');
  }
  m.slab(front, 39.41, 59.715, 26.301, 26.413, .818, 1.124, edge, 'flrtu');
  m.slab(front, 51.318, 59.731, 26.797, 26.88, .816, 1.136, edge, 'flrtu');
  emblem(m, front, 49.931, 26.344, 1.138, .911);
  label(m, front, '대한민국역사박물관', 55.461, 26.256, 1.188, .861, '#38404a', .099, .129);
  label(m, front, 'NATIONAL MUSEUM OF KOREAN CONTEMPORARY HISTORY', 44.138, 26.229, 1.196, .248, '#303842', .113, .131);
}
