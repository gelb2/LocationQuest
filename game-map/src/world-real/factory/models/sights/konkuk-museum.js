// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#건국대학교-박물관-상허기념관)
// 상허기념관. 동쪽 계단 위에서 시계탑과 벽돌 건물의 두 층을 바라본다.
import { Mason, face, front } from '../mason.js';
import { letters } from '../letters.js';
import { glassDoors, panel, pitched, ribbon, roundedSkin, stairs, strut, tube } from './parts-large.js';

const south = face(0, 0, -1, 0), north = face(0, 0, 1, 0);
const east = face(0, -2.66, 0, 1), west = face(0, -17.97, 0, -1);
const up = [0, 1, 0], outward = [0, 0, 1];
const bronze = { rough: .51, metal: .49 }, frame = { rough: .33, metal: .46 };
const gold = '#c8a653', ivory = '#d0c9b6', black = '#302a29';
const lacquer = { rough: .32, metal: .39, glow: .31 };
const rows = [[1.32, 3.41], [5.29, 7.38]];
const endRows = [[1.4, 3.46], [5.38, 7.38]];
const pane = (u, y, v, h) => [[u, y], [v, y], [v, h], [u, h]];

// 벽돌을 원호의 중심에서 부채처럼 벌려 놓고, 양 끝과 한가운데 돌을 끼운다.
function lintel(m, f, x, y, r, height, depth, brick, key, porch = false) {
  const n = m.fine ? 15 : 3;
  const arc = (j, extra, w) => {
    const a = (j / n - .5) * Math.PI;
    return [x + (r + extra) * Math.sin(a), y + (height + extra) * Math.cos(a), w];
  };
  for (let i = 0; i < n; i++) {
    const keystone = i === (n - 1) / 2;
    const edge = !porch && (i === 0 || i === n - 1);
    const delta = keystone ? .113 : edge ? .081 : .039;
    const extra = porch ? .43 : .34;
    const lift = extra + (keystone ? .16 : 0);
    const w = depth + delta;
    const low = keystone ? -.078 : 0;
    m.sheet(f, [arc(i, low, w), arc(i + 1, low, w), arc(i + 1, lift, w), arc(i, lift, w)], keystone || edge ? key : brick, outward, { shade: i % 2 ? 1 : .914 });
    if (m.fine) {
      const deep = porch ? depth - .67 : depth - .017;
      const p = arc(i, low, w), q = arc(i + 1, low, w);
      m.sheet(f, [p, q, arc(i + 1, low, deep), arc(i, low, deep)], keystone ? key : brick, [x - p[0], -.61, 0], { shade: .77 });
      m.leaf(f, [arc(i, 0, w + .019), arc(i + .08, 0, w + .019), arc(i + .08, lift, w + .019), arc(i, lift, w + .019)], '#673930', bronze);
    }
  }
}

function windowWall(m, f, left, right, openings, brick, key, sill) {
  const holes = [];
  for (const [i, [base, h]] of (f.nx ? endRows : rows).entries()) {
    for (const x of openings[i]) {
      const door = f.nx && !i && Math.abs(Math.abs(x) - 10.315) < .01;
      const y = door ? .65 : base;
      const a = x - .61, b = x + .61;
      const w = m.fine ? -.18 : .079;
      holes.push(pane(a, y, b, h));
      const glass = { rough: .19, metal: .26, glow: x < 0 && i ? -.12 : -.19 };
      panel(m, f, a, b, y, h, w, door ? '#384143' : i ? '#89aabd' : '#5b7e91', glass);
      if (door && m.fine) {
        panel(m, f, a + .073, b - .073, 2.34, h - .067, w + .042, '#6e8c96', glass);
        panel(m, f, a + .083, a + .174, 1.65, 1.734, w + .109, gold, bronze);
      }
      m.slab(f, a - .143, b + .143, y - .116, y, -.017, .19, sill, m.fine ? 'flrtu' : 'f');
      if (!m.fine) continue;
      for (const u of [a, b - .078]) panel(m, f, u, u + .078, y, h, w + .052, black, frame);
      for (const v of [y, door ? 2.27 : y + 1.02, h - .07]) panel(m, f, a, b, v, v + .081, w + .064, black, frame);
      lintel(m, f, x, h, .61, .39, 0, brick, key);
    }
  }
  if (m.fine && holes.length) m.plate(f, pane(left, .53, right, 8.29), holes, 0, brick, { depth: .208, eaves: 8.29 });
  else m.slab(f, left, right, .53, 8.29, 0, 0, brick, 'f');
  m.slab(f, left, right, 4.48, 4.66, 0, .122, brick, m.fine ? 'ftu' : 'f', { shade: .81 });
  if (m.fine) {
    for (const y of [4.42, 4.69]) m.slab(f, left, right, y, y + .052, 0, .158, brick, 'ftu', { shade: .77 });
    for (const s of [-1, 1]) {
      const a = s < 0 ? left : right;
      for (let i = 0; i < 22; i++) {
        const b = a - (i % 2 ? .39 : .66) * s, y = .55 + i * .352;
        // 모퉁이의 반대쪽 벽과 맞닿는 마구리는 이웃 벽의 돌이 닫는다.
        m.slab(f, Math.min(a, b), Math.max(a, b), y, y + .32, -.064, .075, key, s < 0 ? 'frt' : 'flt');
      }
    }
    for (let i = 0; i < (right - left) / 1.33 - .23; i++) {
      const a = left + .19 + 1.33 * i;
      m.slab(f, a, a + .262, 8.13, 8.32, 0, .174, sill, 'flru');
    }
  }
}

// 복원한 건물 양끝의 다섯 칸. 한가운데 아래창은 문까지 내려온다.
const endBays = [4.64, 7.49, 10.315, 13.11, 15.94];
function lowerWindow(m, f, x, w, key) {
  panel(m, f, x - .461, x + .461, -.86, .293, w + .09, '#31414a', frame);
  if (!m.fine) return;
  m.slab(f, x - .57, x + .57, -.948, -.841, w + .01, w + .259, key, 'ft');
  for (let i = -2; i <= 2; i++) panel(m, f, x + i * .178 - .02, x + i * .178 + .02, -.86, .285, w + .13, black, frame);
  for (const h of [-.61, -.29, .02]) panel(m, f, x - .459, x + .46, h, h + .039, w + .149, black, frame);
  for (const s of [-1, 1]) m.slab(f, x + s * .56 - .111, x + s * .56 + .111, -.049, .385, w + .03, w + .21, key, 'frlu');
}

// 낮은 석축 앞 실외기는 북쪽 두 대, 남쪽 세 대다.
function condenser(m, f, x) {
  m.slab(f, x - .483, x + .483, -1.049, -.23, 11.171, 11.611, m.finish('metal-cassette', '#d4dcde'), 'flrt');
  disk(m, f, x - .104, -.645, .314, 11.648, '#667885', bronze);
  for (let j = -4; j <= 4; j++) {
    const d = j * .062, r = Math.sqrt(.31 ** 2 - d * d);
    panel(m, f, x - .104 - r, x - .104 + r, -.653 + d, -.635 + d, 11.681, '#aab7bd', bronze);
  }
}

function plinth(m, key, sill) {
  for (const s of [-1, 1]) {
    const f = s > 0 ? north : south, x = s * 10.315;
    for (const d of [4.64, 7.49, 13.11, 15.94]) lowerWindow(m, f, s * d, 10.9, key);
    const n = m.fine ? 6 : 2;
    for (let j = 0; j < n; j++) {
      const y = .646 - j * 1.78 / n;
      m.slab(f, x - .81, x + .81, -1.38, y, 10.91 + j * 1.76 / n, 10.91 + (j + 1) * 1.76 / n, sill, 'frlt');
    }
    for (const d of [3.65, 16.96]) {
      if (!m.fine) {
        panel(m, f, s * d - .095, s * d + .095, -1.146, 8.69, 11.03, '#464247', bronze);
        continue;
      }
      tube(m, s * 11.03, -d, .094, .094, -1.146, 8.69, '#464247', bronze, 8);
      for (const y of [-.26, .72, 2.78, 4.67, 6.68, 8.19]) tube(m, s * 11.03, -d, .123, .123, y, y + .074, '#777576', bronze, 8);
    }
    if (!m.fine) continue;
    for (let j = 0; j < 4; j++) {
      const y = -1.13 + j * .38;
      m.slab(f, 3.08 * s - .384, 3.08 * s + .384, y, y + .358, 10.88, 10.996, key, 'flr');
    }
    for (const d of s > 0 ? [6.11, 8.52] : [5.99, 14.37, 16.08]) condenser(m, f, s * d);
  }
  for (const x of [-8.8, -5.94, -3.25, 3.25, 5.94, 8.8]) lowerWindow(m, east, x, .06, key);
}

function house(m, brick, key, sill, copper) {
  const row = [-8.8, -5.94, -3.25, 3.25, 5.94, 8.8];
  windowWall(m, east, -10.86, 10.86, [row, row], brick, key, sill);
  windowWall(m, west, -10.86, 10.86, [[], []], brick, key, sill);
  for (const s of [-1, 1]) {
    const bays = endBays.map(x => s * x), side = face(s * 10.86, 0, s, 0);
    windowWall(m, side, s < 0 ? -17.97 : 2.66, s < 0 ? -2.66 : 17.97, [bays, bays], brick, key, sill);
  }
  plinth(m, key, sill);
  m.box(-10.9, 10.9, -2.37, .57, -18.03, -2.6, sill, 'fblr');
  m.box(-10.97, 10.97, .39, .64, -18.11, -2.55, key);
  m.box(-11.02, 11.02, 8.28, 8.59, -18.12, -2.48, key, 'fblru');
  m.box(-11.23, 11.23, 8.58, 8.8, -18.33, -2.27, sill, 'fblru');
  pitched(m, [-11.26, 11.26, -18.34, -2.27], 8.8, 11.38, copper, { setback: 7.95, ridge: '#506854' });
  // 사면의 돌출 솔기와 북쪽 굴뚝.
  if (m.fine) {
    for (const s of [-1, 1]) for (let j = -20; j <= 20; j++) {
      const x = .539 * j, t = Math.min(1, (11.26 - Math.abs(x)) / 7.95);
      ribbon(m, [x, 8.839, -10.305 + s * 8.03], [x, 8.839 + 2.58 * t, -10.305 + s * 8.03 * (1 - t)], .068, [0, 1, s * .31], '#506553', bronze);
      if (Math.abs(x) < 7.91) {
        const k = 1 - Math.abs(x) / 8.035;
        ribbon(m, [s * 11.26, 8.843, -10.305 + x], [s * (11.26 - 7.95 * k), 8.843 + k * 2.58, -10.305 + x], .056, [s * .31, 1, 0], '#516752', bronze);
      }
    }
    for (const x of [-3.31, 3.31]) tube(m, x, -10.3, .075, .018, 11.33, 11.83, '#344439', bronze, 7);
  }
  m.box(6.56, 7.94, 8.62, 11.37, -4.93, -3.65, brick);
  m.box(6.47, 8.03, 11.33, 11.55, -4.99, -3.56, brick);
  if (m.fine) {
    for (const x of [6.92, 7.37]) panel(m, front, x, x + .204, 9.61, 10.88, -3.597, '#522b20', bronze);
    for (const u of [4.01, 4.42]) panel(m, north, u, u + .22, 9.61, 10.88, 7.982, '#522c23', bronze);
    m.box(6.52, 7.98, 11.51, 11.63, -4.93, -3.63, brick);
  }
}

function opening(m, f, mid, spring, high, radius, half, w, brick, key) {
  const n = m.fine ? 15 : 4;
  const arc = i => [mid - radius * Math.cos(i * Math.PI / n), spring + .628 * Math.sin(i * Math.PI / n), w];
  const upper = ([u]) => [u, high, w];
  const back = ([u, y]) => [u, y, w - .48];
  for (let i = 0; i < n; i++) {
    const a = arc(i), b = arc(i + 1);
    m.sheet(f, [a, b, upper(b), upper(a)], brick);
    m.sheet(f, [back(a), back(b), upper(back(b)), upper(back(a))], brick, [0, 0, -1]);
    if (!m.fine) m.sheet(f, [a, b, back(b), back(a)], brick, [mid - a[0], -1, 0]);
  }
  for (const s of [-1, 1]) {
    const a = mid + s * half, b = mid + s * radius;
    m.slab(f, Math.min(a, b), Math.max(a, b), spring, high, w - .41, w, brick, 'f');
  }
  if (m.fine) lintel(m, f, mid, spring, radius, .628, w, brick, key, true);
}

function porch(m, brick, key, sill) {
  m.box(-2.06, 2.06, -1.27, .581, -2.67, .26, sill);
  m.box(-1.99, 1.99, 4.41, 4.74, -2.67, .03, brick, 'fblrtu');
  m.box(-2.04, 2.04, 8.31, 8.56, -2.67, .04, sill, 'fblrtu');
  for (const [base, spring, high] of [[.58, 3.264, 4.42], [4.74, 7.112, 8.33]]) {
    opening(m, front, 0, spring, high, .92, 1.99, 0, brick, key);
    for (const s of [-1, 1]) {
      opening(m, s > 0 ? north : south, s * 1.46, spring, high, .598, 1.19, 1.99, brick, key);
      const a = s * 1.463;
      m.box(a - .526, a + .526, base, spring - .187, -.859, 0, brick, 'fblr');
      m.box(a - .526, a + .526, base, high, -2.67, -2.058, brick, 'fblr');
      const foot = base === .58;
      for (const [low, h, r] of [[spring - .36, .27, .556], [spring - .193, .196, .606]]) {
        for (const k of [0, 1]) {
          const z = k ? -2.42 : -.43;
          m.box(a - r, a + r, low, low + h, z - r + .08, z + r - .08, k ? sill : key);
        }
      }
      if (foot) m.box(a - .617, a + .617, .14, .764, -.98, .135, sill);
      if (m.fine) {
        for (const [low, h, r, material] of [[spring - 1.01, .261, .539, sill], [spring - .81, .092, .557, key],
          [spring - .69, .36, .545, key], [spring - .46, .074, .585, sill], [spring - .245, .087, .621, sill]]) {
          m.box(a - r, a + r, low, low + h, -.43 - r + .08, r - .51, material, 'fblrtu');
        }
        for (let j = 0; j < 5; j++) {
          const x = a - .449 + j * .21;
          panel(m, front, x, x + .052, spring - .658, spring - .443, .092, '#928572', bronze);
        }
        m.slab(front, a - .32, a + .32, base + .186, spring - 1.03, .02, .063, brick, 'flrt');
        if (foot) {
          panel(m, front, a - .117, a + .117, .99, 2.18, .115, '#272b2d', bronze);
          tablet(m, a, s > 0 ? '博物館' : '常虛記念館');
        }
      }
    }
    panel(m, east, -1, 1, base, spring + .51, .062, '#1d2630', frame);
    if (base < 1) {
      glassDoors(m, east, -.932, .932, base, 2.13, .107, 1, { tone: '#7a9baf', steel: '#a5bdc3' });
      panel(m, east, -.923, .923, base + 2.17, spring, .111, '#889ea8', frame);
    } else {
      panel(m, east, -.96, .96, base + .42, spring - .12, .094, '#8d9ca3', frame);
      m.box(-.969, .969, 5.526, 5.64, -.49, -.061, key, 'fblrtu');
      panel(m, front, -.928, .928, base, 5.53, -.29, '#747574', bronze);
      if (m.fine) {
        for (let j = 0; j < 9; j++) {
          const x = -.814 + j * .202;
          for (const y of [4.82, 5.16]) for (const s of [-1, 1]) {
            ribbon(m, [x - .094, y + (s > 0 ? .27 : 0), -.177], [x + .094, y + (s < 0 ? .27 : 0), -.177], .044, outward, ivory, bronze);
          }
        }
        for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) {
          const u = 1.03 + .118 * i, z = -u;
          m.box(s * 1.779 - .026, s * 1.779 + .026, 4.7, 5.64, z - .032, z + .032, sill, 'fblr');
        }
      }
      for (const s of [-1, 1]) m.box(s * 1.779 - .096, s * 1.779 + .096, 5.53, 5.653, -2.14, -.78, sill);
    }
  }
}

function disk(m, f, x, y, r, w, color, look, hole = 0) {
  const n = m.fine ? 44 : 12;
  const point = (i, d) => [x + d * Math.cos(i * 2 * Math.PI / n), y + d * Math.sin(i * 2 * Math.PI / n), w];
  for (let i = 0; i < n; i++) {
    const p = [point(i, r), point(i + 1, r), point(i + 1, hole)];
    if (hole) p.push(point(i, hole));
    m.leaf(f, p, color, look);
  }
}

function clock(m, brick, key, sill) {
  m.box(-2.04, 2.04, 8.52, 12.03, -2.77, -.01, brick);
  for (const [y, h, a] of [[8.32, .17, 2.084], [8.49, .28, 2.126], [8.78, .146, 2.203]]) {
    m.box(-a, a, y, y + h, -2.88, a - 1.99, h === .28 ? sill : key, 'fblrtu');
  }
  const y = 10.14;
  disk(m, front, 0, y, .739, .084, '#302b2c', bronze);
  disk(m, front, 0, y, .433, .13, '#f0ecdc', { rough: .49, metal: .21, glow: .56 });
  if (m.fine) {
    disk(m, front, 0, y, .728, .126, '#704431', bronze, .683);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const mark = (r, d) => [r * Math.sin(a) + d * Math.cos(a), y + r * Math.cos(a) - d * Math.sin(a), .164];
      m.leaf(front, [mark(.468, -.047), mark(.641, -.061), mark(.641, .061), mark(.468, .047)], gold, lacquer);
    }
    for (const [x, h] of [[-.206, -.211], [.312, .213]]) ribbon(m, [0, y, .183], [x, y + h, .183], .046, outward, '#92682b', bronze);
    disk(m, front, 0, y, .057, .202, gold, lacquer);
  }
  for (const s of [-1, 1]) {
    const f = s > 0 ? north : south, u = s * 1.36;
    disk(m, f, u, y, .72, 2.112, '#793c30', bronze);
    disk(m, f, u, y, .523, 2.163, '#405365', frame);
    panel(m, f, u - .025, u + .025, y - .49, y + .49, 2.223, '#514239', bronze);
    panel(m, f, u - .49, u + .49, y - .024, y + .024, 2.231, '#514239', bronze);
    if (m.fine) for (let i = 0; i < 30; i++) {
      const angle = Math.PI * i / 15;
      const p = (a, r) => [u + r * Math.cos(a), y + r * Math.sin(a), 2.167];
      m.leaf(f, [p(angle, .554), p(angle + .026, .554), p(angle + .026, .74), p(angle, .74)], '#542b20', bronze);
    }
  }
  m.box(-2.116, 2.116, 11.94, 12.11, -2.87, .066, sill, 'fblrtu');
  const n = m.fine ? 32 : 12, k = m.fine ? 11 : 4;
  const point = (i, j) => {
    const a = i * 2 * Math.PI / n, t = j * Math.PI / (k * 2);
    const g = v => Math.sign(v) * Math.pow(Math.abs(v), .59);
    const r = Math.cos(t) ** .72;
    return [1.934 * g(Math.sin(a)) * r, 12.063 + Math.sin(t) * 1.927, -1.39 + 1.364 * g(Math.cos(a)) * r];
  };
  const rings = Array.from({ length: k }, (_, j) => Array.from({ length: n }, (_, i) => point(i, j)));
  roundedSkin(m, rings, '#a2a06c', { rough: .58, metal: .46 }, [0, 13.99, -1.39]);
  if (m.fine) {
    for (let j = 1; j < k; j += 2) for (let i = 0; i < n; i++) {
      const a = point(i, j), b = point(i + 1, j);
      ribbon(m, a, b, .044, [a[0], a[1] - 12, a[2] + 1.39], '#555d46', bronze);
    }
    for (let i = 0; i < n; i += 4) {
      for (let j = 0; j < k - 1; j++) strut(m, point(i, j), point(i, j + 1), .037, '#666847', bronze);
    }
  }
  tube(m, 0, -1.39, .145, .066, 13.94, 14.52, '#737653', bronze, 8);
  tube(m, 0, -1.39, .094, .012, 14.49, 14.87, '#494738', bronze, 8);
}

// 양쪽 현판의 세로 한자. 원본 간판의 줄 수와 폭에 맞춰 중심선을 잇는다.
const strokes = {
  常: '50,0 50,23/18,5 29,22/81,5 71,22/6,38 6,23 94,23 94,38/27,34 73,34 73,51 27,51 27,34/17,91 17,64 83,64 83,90 70,90/50,53 50,100',
  虛: '8,98 18,72 18,24 94,24 87,40/49,1 49,24/49,11 82,11/26,47 76,37/44,31 44,57 84,57 87,46/25,92 99,92/34,67 43,81/48,63 48,91/68,62 68,91/76,83 85,64',
  記: '17,4 27,15/1,21 43,21/8,35 38,35/8,48 38,48/8,98 8,63 38,63 38,91 8,91/48,9 89,9 89,49 53,49 53,91 94,91 97,75',
  念: '2,34 50,2 98,34/36,33 64,33/20,47 80,47 65,65/17,70 7,91/32,68 32,94 74,94 76,82/47,63 57,79/80,67 96,87',
  館: '2,31 21,3 40,26/18,25 26,33/9,95 9,35 36,35 36,66 9,66/10,50 34,50/8,95 32,82/25,73 41,93/61,1 71,13/46,29 46,17 95,17 95,29/55,98 55,33 86,33 86,52 55,52/56,66 90,66 90,94 55,94',
  博: '20,4 20,98/1,35 38,35/35,16 98,16/67,4 67,58/82,1 92,10/43,59 43,28 92,28 92,58/43,39 91,39/43,50 91,50/34,68 100,68/81,60 81,96 69,96/47,78 59,88',
  物: '10,11 4,40/9,29 42,29/26,2 26,99/1,69 43,52/62,2 44,41/55,23 95,23 90,94 78,94/68,25 58,55 40,72/83,26 72,65 49,96',
};
function tablet(m, x, name) {
  for (const [i, ch] of [...name].entries()) for (const path of strokes[ch].split('/')) {
    const pts = path.split(' ').map(p => {
      const [u, v] = p.split(',').map(Number);
      return [x + (u - 50) * .00154, 2.094 - i * (.873 / (name.length - 1)) - v * .00157, .155];
    });
    for (let k = 1; k < pts.length; k++) ribbon(m, pts[k - 1], pts[k], .014, outward, gold, lacquer);
  }
}

// 두 계단 사이의 높이 차에 맞춰, 위아래 한 쌍씩 선 가로등.
function lamp(m, x, z, top, base) {
  const n = m.fine ? 8 : 4, metal = '#344552', edge = '#52616a';
  const shaft = (a, b, y, h, tone = metal, finish = bronze) => tube(m, x, z, a, b, y, h, tone, finish, n);
  shaft(.093, .063, base, top - .613);
  shaft(.084, .183, top - .616, top - .541, edge);
  shaft(.106, .169, top - .548, top - .205, '#ddcfa8', { rough: .36, glow: 1.46 });
  shaft(.214, .023, top - .207, top - .031);
  if (!m.fine) return;
  for (const [r, y, h] of [[.177, base, base + .228], [.133, base + .213, base + .716],
    [.147, base + .706, base + .764], [.11, top - .78, top - .68], [.204, top - .25, top - .207]]) {
    shaft(r, r, y, h, edge);
  }
  shaft(.032, .011, top - .054, top + .053);
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n;
    strut(m, [x + .103 * Math.sin(a), top - .552, z + .103 * Math.cos(a)],
      [x + .174 * Math.sin(a), top - .238, z + .174 * Math.cos(a)], .023, metal, bronze);
  }
}

function walk(m, key, sill) {
  const flights = [[9.28, 11.52, .045, -1.044, 7, 2.88], [14.57, 16.71, -1.04, -2.23, 9, 2.87]];
  m.box(-2.92, 2.92, -2.23, .046, -2.44, 9.3, sill);
  // 현관 바로 앞에서 기둥까지 이르는 여섯 단. 맨 아랫단이 양쪽으로 넓다.
  stairs(m, -2.26, 2.26, 1.74, .29, .27, key, 1, .046);
  stairs(m, -1.84, 1.84, 1.446, .294, .559, sill, 1, .046);
  stairs(m, -1.45, 1.45, .27, 1.176, 1.155, key, 4, .605);
  m.box(-3.31, 3.31, -2.73, -1.041, 11.51, 14.58, sill);
  m.box(-3.39, 3.39, -2.72, -2.232, 16.7, 17.62, sill, 'flrt');
  for (const [a, b, y0, y1, steps, w] of flights) {
    stairs(m, -w, w, a, b - a, y0 - y1, key, steps, y1);
    for (const s of [-1, 1]) {
      const x = s * w, u = s * (w + .42), h = y0 + .44, k = y1 + .44;
      m.poly([[x, h, a], [x, k, b], [u, k, b], [u, h, a]], key, up);
      for (const d of [x, u]) m.poly([[d, h, a], [d, k, b], [d, -2.66, b], [d, -2.66, a]], sill, [d === u ? s : -s, 0, 0]);
      m.poly([[x, k, b], [u, k, b], [u, -2.65, b], [x, -2.65, b]], key, outward);
      m.poly([[x, h, a], [u, h, a], [u, -2.62, a], [x, -2.62, a]], key, [0, 0, -1]);
    }
  }
  for (const s of [-1, 1]) {
    const x = 3.091 * s;
    m.box(x - .227, x + .227, -2.33, -.599, 11.52, 14.57, key);
    lamp(m, s * 3.384, 9.157, 3.711, -.73);
    lamp(m, s * 3.854, 18.18, 1.699, -2.51);
  }
}

function pagoda(m, rock, gray) {
  const x = 8.092, z = 10.834;
  const square = r => [x - r, x + r, z - r, z + r];
  const stone = (y, h, a, b, material) => m.block(square(a), y, square(b), y + h, material, 'fblrtu');
  stone(-2.81, 2.57, .98, .98, gray);
  stone(-.251, .22, 1.14, 1.14, gray);
  stone(-.035, .49, .91, .91, gray);
  stone(.441, .124, 1.17, 1.17, gray);
  for (let i = 0; i < 4; i++) {
    const y = [.56, 1.63, 2.42, 3.061][i], h = [.628, .36, .27, .18][i], r = .766 - .071 * i;
    stone(y, h + .06, r * .621, r * .584, rock);
    if (m.fine) for (let j = 0; j < 3; j++) stone(y + h + j * .054, .06, r * (.68 + j * .101), r * (.68 + j * .101), rock);
    stone(y + h + (m.fine ? .15 : .02), m.fine ? .12 : .25, r, r, rock);
    stone(y + h + .261, .151, r, r * .58, rock);
  }
  stone(3.64, .128, .28, .217, rock);
  if (m.fine) {
    tube(m, x, z, .083, .174, 3.764, 3.932, '#b3a68e', bronze, 8);
    tube(m, x, z, .174, .012, 3.932, 4.091, '#c1b49e', bronze, 8);
    const f = face(5.988, 16.136, -.1, .995);
    panel(m, f, -.82, .82, -2.64, -1.31, .04, '#e0e7db', bronze);
    panel(m, f, -.82, .82, -1.43, -1.126, .085, '#156d5b', bronze);
    for (const s of [-1, 1]) m.slab(f, .82 * s - .044, .82 * s + .044, -3.18, -1.12, -.01, .11, gray);
    letters(m, f, '7', -.681, -1.37, .133, .211, '#f5f5ea', { finish: bronze });
    letters(m, f, '상허기념관', -.446, -1.67, .111, .165, black);
    letters(m, f, 'Sanghuh Memorial Hall', -.496, -1.813, .111, .071, black);
    letters(m, f, '박 물 관', -.383, -2.058, .109, .151, black);
    letters(m, f, 'Museum', -.2, -2.19, .109, .085, black);
  }
}

export function konkukMuseum(lib, place = {}) {
  const m = new Mason(lib, place);
  const brick = m.finish('brick', '#8b4133', .354, .336);
  const key = m.finish('stone', '#cfc4b2', .43, .34);
  const sill = m.finish('stone-large', '#aba69d', .21, .31);
  const roof = m.finish('concrete', '#a29d70', .44, .22);
  // 별도 실측한 벽돌 마당은 1층 창을 잰 기존 기준선보다 1.18m 아래다.
  const court = m.at;
  m.at = [court[0], court[1] + 1.18, court[2]];
  house(m, brick, key, sill, roof);
  porch(m, brick, key, sill);
  clock(m, brick, key, sill);
  m.at = court;
  walk(m, key, sill);
  pagoda(m, m.finish('stone-rough', '#8e7f68', .64, .42), sill);
  return m.build('Konkuk University Museum');
}
