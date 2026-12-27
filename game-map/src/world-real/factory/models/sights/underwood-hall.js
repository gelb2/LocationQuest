// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#연세대학교-언더우드관)
import { Mason, face, front } from '../mason.js';
import { glassDoors, panel, perimeter, pitched, ribbon, sash, stairs, storey, strut } from './parts-large.js';

const granite = '#d3c4ab';
const iron = { metal: .43, rough: .43 };
const stone = [[-2.34, .81], [-1.56, 1.66], [1.56, 1.66], [2.34, .81]];

function bay(m, path, y, top, wall, trim, lip, transom = 0) {
  const mid = (path[0][0] + path[3][0]) / 2, z = path[0][1];
  const outline = scale => path.map(([u, v]) => [mid + (u - mid) * scale, z + (v - z) * scale]);
  storey(m, path, y, top, trim, trim);
  perimeter(path, (f, width, index) => {
    if (index > 2) return;
    const n = index === 1 ? 2 : 1;
    sash(m, f, width / 2, y + .16, top - .12, width * (n === 2 ? .79 : .55), n, .051, trim, { lip, trim: false });
    if (transom) m.slab(f, .073, width - .073, transom, transom + .163, .058, .21, trim, m.fine ? 'ftu' : 'f');
  });
  storey(m, outline(1.04), y - .21, y, wall, trim);
  storey(m, outline(1.056), top, top + .21, wall, trim);
  if (m.fine) {
    storey(m, outline(1.071), y - .073, y + .048, trim, trim);
    storey(m, outline(1.08), top + .17, top + .26, trim, trim);
    for (let i = 0; i < 3; i++) {
      const [x, v] = path[i], [u, w] = path[i + 1];
      m.poly([[x, y - .21, v], [u, y - .21, w], [u * .79 + mid * .21, y - .55, z + .033], [x * .79 + mid * .21, y - .55, z + .033]], wall, [0, -1, .45]);
    }
  }
}

function gableWindows(m, wall, trim) {
  const f = face(-26.06, -7.155, -1, 0);
  sash(m, f, 0, 12.09, 13.49, 1.79, 2, .058, trim, { across: 2, rows: 2 });
  for (const u of [-4.335, 0, 4.335]) {
    const n = u === 0 ? 1 : 3, span = n === 3 ? 3.37 : 1.28;
    sash(m, f, u, 7.17, 9.67, span, n, .071, trim, { rows: 5 });
    sash(m, f, u, 3.29, 5.86, 2.32, 2, .065, trim, { rows: 5 });
  }
  sash(m, f, 4.31, .04, 1.97, 2.33, 2, .08, trim);
  m.slab(f, -1.04, .99, -.23, 2.23, 0, .15, trim, 'flrt');
  panel(m, f, -.87, .82, -.18, 2.06, .19, '#665b50', { rough: .67 });
  if (m.fine) {
    for (const y of [.56, 1.45]) panel(m, f, -.86, .81, y, y + .041, .21, '#4d443a', iron);
    for (const v of [-.97, .94]) m.slab(f, v - .13, v + .13, -.18, 2.15, .14, .35, wall, 'flrt');
    for (const v of [-6.91, 6.91]) m.slab(f, v - .081, v + .081, -.18, 10.84, .03, .26, trim, 'flrt');
  }
}

function towerSides(m, wall, trim) {
  for (const s of [-1, 1]) {
    const f = face(5.16 * s, 0, s, 0);
    const len = s < 0 ? 4 : 3;
    const u = (s < 0 ? 6.815 : 6.17) * s;
    sash(m, f, u, 15.06, 17.73, len * 1.29, len, .07, trim);
    for (const z of s < 0 ? [1.92, 11.64] : [1.92]) {
      sash(m, f, s * z, 15.14, 17.78, 1.27, 1, .07, trim);
    }
    m.slab(f, Math.min(-.8 * s, 14.32 * s), Math.max(-.8 * s, 14.32 * s), 19.97, 20.22, -.23, .14, trim, 'ftu');
    for (let j = 0; j < 6; j++) {
      const x = s * (.39 + 2.59 * j);
      m.slab(f, x - .83, x + .83, 20.18, 20.57, -.56, .02, wall, m.fine ? 'flrt' : 'ft');
    }
    if (!m.fine) continue;
    const crest = 6.815 * s;
    m.sheet(f, [[crest - .41, 20, .243], [crest + .41, 20, .243], [crest + .38, 19.29, .243], [crest, 19.03, .243], [crest - .38, 19.29, .243]], trim);
    for (let j = 0; j < len; j++) {
      const x = u + (j - (len - 1) * .5) * 1.29;
      m.slab(f, x - .65, x + .65, 17.71, 17.92, -.03, .34, trim, 'ft');
    }
  }
}

function wings(m, wall, trim) {
  const roof = m.finish('slate', '#62605d', .5, .37);
  m.box(-26.06, 26.06, -1.69, 10.73, -14.31, 0, wall, 'lrb');
  for (const mid of [-14.53, 14.53]) m.box(mid - 11.53, mid + 11.53, -1.69, 10.73, -.15, 0, wall, 'f');
  pitched(m, [-26.06, 26.06, -14.31, 0], 10.73, 15.05, roof, { gable: wall, seam: '#878078', pitch: .318 });
  for (const s of [-1, 1]) {
    const inner = 5.16 * s, end = 26.06 * s, a = Math.min(inner, end), b = Math.max(inner, end);
    for (const [x, n] of [[8.68, 4], [15.02, 4], [21.6, 2]]) {
      const mid = x * s;
      for (const [low, high] of [[.38, 1.93], [3.29, 5.86], [7.17, 9.67]]) {
        if (n === 2 && low === 3.29) {
          const path = [[-1.76, 0], [-.99, .85], [.99, .85], [1.76, 0]].map(([u, z]) => [mid + u, z]);
          bay(m, path, low - .14, high + .19, wall, trim, .094);
          continue;
        }
        sash(m, front, mid, low, high, 1.233 * n, n, .05, trim, { rows: low < 1 ? 3 : 5 });
      }
    }
    for (const h of [2.29, 10.33, 10.63]) {
      m.box(a, b, h, h + .113, -.04, .18, h < 3 ? wall : trim, m.fine ? 'ftu' : 'f');
    }
    const f = face(end, -7.155, s, 0);
    m.slab(f, -7.16, 7.16, 10.65, 11.33, -.33, .07, wall, 'flrt');
    for (const slope of [-1, 1]) {
      const z = -7.155 + slope * 7.155;
      const A = [end, 11.26, z], B = [end, 15.38, -7.155];
      strut(m, A, B, .31, granite, iron);
      if (m.fine) for (const x of [end - s * .12, end + s * .05])
        m.poly([[x, 10.73, z], [x, 11.27, z], [x, 15.4, -7.155], [x, 14.95, -7.155]], wall, [s, 0, 0]);
    }
    if (!m.fine) continue;
    for (let i = 1; i < 25; i++) {
      const x = (4.33 + .87 * i) * s;
      ribbon(m, [x, 10.78, .012], [x, 15.1, -7.14], .048, [0, 1, .6], '#8e6257', iron);
    }
    for (const x of [19.42, 25.65]) m.slab(front, x * s - .057, x * s + .057, -.11, 10.32, .007, .143, wall, 'flr');
  }
}

function portal(m, wall, trim) {
  // 튜더 아치 안쪽에 문을 한 번 더 들인다. 두 아치의 너비와 높이가 다르다.
  const arch = (r, h, rise) => {
    const n = m.fine ? 7 : 2;
    const half = Array.from({ length: n + 1 }, (_, i) => {
      const t = i * Math.PI / (n * 2);
      return [r * Math.cos(t), h - rise * (1 - Math.sin(t) + .36 * Math.cos(t))];
    });
    return [...half.slice(0, -1).map(([x, y]) => [-x, y]), ...half.reverse()];
  };
  const entry = arch(1.33, 4.81, .61);
  const surround = m.fine ? 2.04 : 2.09;
  const shape = [[-1.33, 1.38], ...entry, [1.33, 1.38], [surround, 1.38], [surround, 5.21], [-surround, 5.21], [-surround, 1.38]];
  const path = [[-1.33, 1.38], ...entry, [1.33, 1.38]];
  m.plate(front, shape, [], 1.12, trim);
  m.edge(front, path, 1.12, -1.29, trim, false);
  m.edge(front, shape.slice(path.length - 1), 1.12, .795, trim, false, false);
  m.box(-1.46, 1.46, 1.78, 4.84, -1.42, -1.31, trim, 'f');
  const top = arch(.973, 4.44, .31);
  glassDoors(m, front, -.973, .973, 2.07, 1.948, -1.23, 1, { tone: '#222d30', steel: '#28221e', glow: -.087 });
  m.leaf(front, top.map(([u, y]) => [u, y, -1.23]), '#2e3638', iron);
  if (m.fine) {
    m.band(front, entry, 1.13, arch(1.51, 4.99, .65), 1.215, trim);
    m.band(front, arch(1.51, 4.99, .65), 1.215, arch(1.58, 5.08, .672), 1.126, trim);
    for (let i = -5; i <= 5; i++) {
      const x = .18 * i;
      panel(m, front, x - .023, x + .023, 2.08, 4.415 - .34 * x * x, -1.148, '#282421', iron);
    }
    for (const y of [2.43, 2.78, 3.14, 3.47, 3.79]) panel(m, front, -.967, .967, y, y + .031, -1.13, '#2b241f', iron);
    for (const x of [-1.51, 1.51]) m.slab(front, x - .089, x + .089, 1.33, 4.15, 1.09, 1.219, trim);
  }
  m.slab(front, -2.26, 2.26, 5.15, 5.37, .74, 1.19, trim, 'flrtu');
  m.box(-2.15, 2.15, -1.2, 1.38, -.1, 1.03, wall, 'flrt');
  stairs(m, -1.31, 1.31, -1.24, 2.19, .69, trim, 5, 1.39);
  if (m.fine) for (let k = 1; k <= 5; k++) {
    const y = 2.08 - .138 * (k - 1);
    panel(m, front, -1.31, 1.31, y - .037, y, -1.22 + 2.19 * k / 5, '#8b7c70', iron);
  }
  for (const [width, y, low, z, run, k] of [[4.89, 1.39, -.09, 1.53, 3.18, 9], [5.15, -.09, -.86, 5.48, 1.56, 5], [7.86, -.86, -1.59, 8.63, 1.7, 5]]) {
    const a = width * .5;
    m.box(-a, a, low - .41, y - .012, z - (z < 2 ? .5 : z < 6 ? .78 : 1.59), z, trim, 'flrt');
    stairs(m, -a, a, z, run, y - low, trim, k, low);
    m.box(-a, a, low - .91, low, z, z + run, wall, 'flr');
    if (m.fine) for (let j = 1; j <= k; j++) {
      const h = y - (y - low) * (j - 1) / k;
      const w = z + run * j / k;
      panel(m, front, -a, a, h - .045, h - .011, w + .022, '#857c6d', { metal: .04, rough: .7 });
    }
    for (const s of [-1, 1]) {
      const x = s * (a + .216);
      m.box(x - .231, x + .231, low - .83, low + .37, z - .14, z + run, wall, 'flrt');
      for (const q of [x - .215, x + .215]) m.poly([[q, low + .337, z + run], [q, low + .363, z + run], [q, y + .36, z], [q, low + .337, z]], wall, [q - x, 0, 0]);
      m.poly([[x - .267, y + .43, z], [x + .267, y + .43, z], [x + .267, low + .43, z + run], [x - .267, low + .43, z + run]], trim, [0, 1, .6]);
    }
  }
}

function tower(m, wall, trim) {
  m.box(-5.16, 5.16, -1.68, 20.06, -14.39, .81, wall, 'blrt');
  m.box(-5.16, 5.16, 5.19, 20.06, 0, .81, wall, 'f');
  for (const x of [-3.59, 3.59]) m.box(x - 1.57, x + 1.57, -1.68, 5.19, 0, .81, wall, 'f');
  bay(m, stone, 6.85, 9.71, wall, trim, .166);
  bay(m, stone, 10.66, 14.15, wall, trim, .163, 12.91);
  for (const y of [5.68, 10.03, 14.53]) {
    storey(m, stone, y, y + (y === 5.68 ? .994 : .49), wall, trim);
  }
  sash(m, front, 0, 16.13, 17.49, 3.63, 3, .874, trim, { rows: 3 });
  // 상부의 방패와 원형 교표는 돌 테두리와 바탕을 구분한다.
  m.slab(front, -1.28, 1.28, 18.17, 20.67, .79, .985, trim, 'flrt');
  m.slab(front, -1.62, 1.62, 20.62, 20.91, .785, 1.074, trim, 'flrtu');
  const n = m.fine ? 24 : 10;
  const ring = r => Array.from({ length: n + 1 }, (_, i) => {
    const a = 2 * Math.PI * i / n;
    return [r * Math.sin(a), 19.33 + r * Math.cos(a)];
  });
  m.leaf(front, ring(.607).slice(0, -1).map(p => [...p, 1.019]), '#675543', iron);
  if (m.fine) {
    for (const r of [.356, .511, .62]) m.band(front, ring(r), 1.059, ring(r + .032), 1.062, trim);
    for (const x of [-1.5, 1.5]) strut(m, [x, 20.14, .47], [x, 25.61, .47], .056, granite, iron);
    const shield = [[-.44, 16.13], [.44, 16.13], [.44, 15.46], [0, 15.17], [-.44, 15.46]];
    m.sheet(front, shield.map(p => [...p, 1.87]), trim);
    m.edge(front, shield, 1.87, .96, trim, true, false);
    for (const s of [-1, 1]) {
      for (const z of [.292, -14.021]) {
        const path = [[1.72, 20.06], [1.72, 20.27], [2.43, 20.27], [2.43, 20.52], [3.38, 20.52], [3.38, 20.65], [5.16, 20.65], [5.16, 20.06]];
        for (let i = 1; i + 1 < path.length; i += 2) {
          const x = s * path[i][0], u = s * path[i + 1][0];
          m.box(Math.min(x, u), Math.max(x, u), 20.06, path[i][1], z - .514, z + .514, wall);
          m.box(Math.min(x, u) - .016, Math.max(x, u) + .016, path[i][1], path[i][1] + .068, z - .56, z + .56, trim);
        }
      }
    }
  } else for (const x of [-3.37, 3.37]) m.box(x - 1.79, x + 1.79, 20.06, 20.6, -.17, .8, wall);
  m.box(4.62, 6.93, 12.81, 18.59, -14.47, -10.41, wall);
}

// 녹음이 짙은 백양로 사진. 짙은 부분은 탑 모서리와 돌출창 사이로 한정한다.
function ivy(m) {
  const leaves = ['#415133', '#536a39', '#425930', '#3a4b2d', '#6d7439'];
  const look = { rough: .81, metal: .03 };
  const stem = (x0, x1, y, top, w, step) => {
    const n = m.fine ? Math.ceil((top - y) / step) : 1;
    const width = (x1 - x0) * .5, mid = x0 + width;
    let a = x0 + .09, b = x1 - .22;
    for (let i = 0; i < n; i++) {
      const low = y + (top - y) * i / n, high = y + (top - y) * (i + 1) / n;
      const q = x0 + width * (.27 + .21 * Math.sin(x0 * 2 + i * 1.49));
      const r = x1 - width * (.31 + .28 * Math.sin(i * 1.81 + x1 * 5));
      const tint = leaves[(i + 3) % 4];
      m.leaf(front, [[a, low, w], [b, low, w], [r, high, w], [q, high, w]], tint, look);
      if (m.fine) for (let j = 0; j < 8; j++) {
        const u = mid + width * Math.sin(i * 7.1 + x1 + j * 1.02) * .95;
        const h = low + step * (.46 + .54 * Math.sin(i + x0 * j + j));
        const t = .069 + .094 * Math.cos(i + j) ** 2, v = w + .041 + j * .011;
        m.leaf(front, [[u - t, h, v], [u + t * .16, h + t * 1.27, v], [u + t, h, v], [u, h - t * 1.51, v + .046]], leaves[(i + j) % 5], look);
      }
      a = q;
      b = r;
    }
  };
  for (const s of [-1, 1]) {
    const field = (x, dx, y, top, w) => stem(s * x - dx, s * x + dx, y, top, w, .37);
    field(3.78, 1.362, 1.2, 20.17, .891);
    field(2.67, .412, .23, 14.37, .943);
    field(5.13, .526, 1.26, 10.29, .252);
    field(11.85, .54, .34, 10.38, .163);
    field(18.93, .86, .27, 7.01, .148);
    if (m.fine) {
      field(8.5, 2.74, 6.22, 6.93, .25);
      field(15.11, 2.81, 6.12, 6.81, .259);
      field(21.63, 1.93, 6.39, 6.84, 1.046);
    }
  }
}

export function underwoodHall(lib, place = {}) {
  const m = new Mason(lib, place);
  const wall = m.finish('stone-rough', '#554f43', .5, .3), trim = m.finish('stone', granite, .4, .21);
  wings(m, wall, trim);
  gableWindows(m, wall, trim);
  towerSides(m, wall, trim);
  tower(m, wall, trim);
  portal(m, wall, trim);
  ivy(m);
  return m.build('Yonsei Underwood Hall');
}
