// 정본: [구 러시아공사관 탑](../../../../../../design/landmarks/MODERN-CANON.md#구-러시아공사관-탑)
// 정동공원 탑과 낮은 잔존 벽. 정면은 계단에서 보이는 회청색 문 두 짝의 남동쪽이다.
import { Mason } from '../mason.js';
import { belt, cover, edges, holesAt, opening, wall } from './parts-modern.js';

const x0 = 1.1, x1 = 5.73, z0 = -5.8, z1 = -1.12;
const plan = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
const slate = '#435361', soft = '#afada5', bronze = '#6e5741';

function radials(m, f, u, y, r, w, color) {
  for (const a of [0, Math.PI / 4, Math.PI / 2, Math.PI * .75, Math.PI]) {
    const A = m.place(m.on(f, u, y, w)), B = m.place(m.on(f, u + r * Math.cos(a), y + r * Math.sin(a), w));
    m.parts.bar(A, B, .023, color, { sides: 4 });
  }
}

function doors(m, { i, length, f }, white, grey) {
  const centres = i === 0 ? [[1.19, 1.07, 4.03, .08], [3.24, 1.47, 4.03, .08]]
    : i === 2 ? [[3.39, 1.04, 3.56, .41]] : i === 3 ? [[2.9, 1.23, 2.99, .52]] : [[1.99, 1.11, 3.46, .52]];
  const holes = centres.map(([x, w, y1, y0]) => ({ u0: x - w / 2, u1: x + w / 2, y0, y1, arch: w / 2, bars: [0, 0], pane: 'door' }));
  if (i === 0) holes.push({ u0: 4.04, u1: 4.43, y0: 1.22, y1: 2.59, blind: true });
  wall(m, f, 0, length, -1.35, 9.4, white, holes, { depth: .29, glass: '#293741', frame: '#34454d' });
  if (i === 0 && m.fine) m.slab(f, 4.03, 4.44, 1.21, 2.6, -.23, -.17, white, 'f');
  for (const [x, w, y, start] of centres) {
    const r = w / 2, bar = y - r, greyBlue = m.finish('stucco', i === 0 ? '#6d7f94' : '#627588', .13, .14);

    m.slab(f, x - r - .045, x + r + .045, start - .11, start + .012, -.29, .07, grey, 'flrtu');
    if (!m.fine) {
      m.sheet(f, opening(x - r, x + r, start, y, r, 8).map(p => [...p, -.055]), greyBlue);
      continue;
    }
    m.slab(f, x - r, x + r, start, bar, -.265, -.202, greyBlue, 'ft');
    const n = i % 2 ? 2 : w > 1.3 ? 4 : 3;
    const rows = i % 2 ? 3 : 4, pitch = w / n, height = (bar - start) / rows;
    for (let j = 0; j < n; j++) for (let k = 0; k < rows; k++) {
      const u = x - r + pitch * j, v = start + k * height;
      m.slab(f, u + .045, u + pitch - .045, v + .064, v + height - .064, -.205, -.16, greyBlue, 'flrtu', { shade: 1.12 });
    }
    m.bar(f, x + (i ? -1 : 1) * (r - .105), start + 1.16, -.134, [.058, .089, .079], bronze);
    if (i % 2) {
      const cap = opening(x - r, x + r, bar - .022, y, r, 8);
      m.sheet(f, cap.map(p => [...p, -.174]), greyBlue);
      for (const k of [-1, 1]) {
        const u = x + k * r * .143;
        m.slab(f, u - .025, u + .025, bar, y - .018, -.18, -.138, greyBlue, 'flr');
      }
      m.slab(f, x - r, x + r, bar - .04, bar + .052, -.2, -.128, greyBlue, 'flrtu');
    } else radials(m, f, x, bar, r, -.19, slate);
    if (i === 1) for (let j = 0; j < 2; j++) {
      m.slab(f, .45, 3.9, -.42, start - .17 * j, .04, .38 + j * .27, grey, 'flrt');
    }
    if (i === 2) for (let j = 0; j < 2; j++) {
      m.slab(f, x - .67, x + .67, -.38, .41 - .107 * j, -.04, .32 + .31 * j, grey, 'flrt');
    }
  }
}

function topStorey(m, { f, length }, trim, white, reveal) {
  const c = length / 2, joints = [c - .92, c + .92], r = .546, y = 11.96;
  wall(m, f, 0, length, 9.4, 13.17, white, holesAt(joints, [
    { w: 2 * r, y0: 10.36, y1: y + r, arch: r, bars: [1, 2] },
  ]), { depth: .21, glass: '#697172', frame: soft });
  if (!m.fine) return;
  for (const u of joints) {
    const curve = d => Array.from({ length: 15 }, (_, j) => {
      const a = j / 14 * Math.PI;
      return [u + (r + d) * Math.cos(a), y + (r + d) * Math.sin(a)];
    });
    radials(m, f, u, y, r, -.11, soft);
    for (const [a, b, h, k, mat] of [[0, .077, 0, .086, trim], [.077, .14, .086, .044, reveal], [.14, .22, .044, .113, trim], [.22, .31, .113, 0, white]]) {
      m.band(f, curve(a), h, curve(b), k, mat);
    }
    m.slab(f, u - .63, u + .63, 10.18, 10.38, 0, .19, trim, 'flrtu');
    for (const x of [u - r + .023, u, u + r - .023]) m.slab(f, x - .028, x + .028, 10.35, y, -.19, -.063, trim, 'flr');
  }
  for (const u of [.31, c, length - .31]) {
    const w = u === c ? .195 : .31;
    m.slab(f, u - w, u + w, 9.36, 11.79, 0, .11, white, 'flr');
    m.slab(f, u - w - .04, u + w + .04, 9.43, 9.58, .08, .19, trim, 'flrtu');
    m.slab(f, u - w - .045, u + w + .045, 11.63, 11.87, .02, .16, reveal, 'flrtu');
    m.slab(f, u - w - .108, u + w + .108, 11.87, 12, .02, .24, trim, 'flrtu');
  }
}

function tympanum(m, { f, length, i }, white, trim, reveal) {
  const c = length / 2;
  m.slab(f, 0, length, 13.16, 14.94, 0, 0, white, 'f');
  m.slab(f, .29, length - .29, 13.17, 13.32, .015, .092, reveal, 'flrtu');
  const peak = [[0, 13.75], [c, 14.85], [length, 13.75]];
  m.sheet(f, peak.map(v => [...v, .045]), reveal);
  for (const s of [-1, 1]) {
    const u = c + s * (c - .37);
    m.slab(f, u - .31, u + .31, 13.13, 15.21, 0, .07, white, 'flr');
    const ends = [[c, 14.85], [c + s * (c + .04), 13.73]];
    m.band(f, ends.map(([x, y]) => [x, y - .071]), .05, ends, .16, reveal);
    m.band(f, ends, .16, ends.map(([x, y]) => [x, y + .16]), .2, trim);
    m.sheet(f, ends.map(([x, y]) => [x, y + .16, 0]).concat(ends.slice().reverse().map(([x, y]) => [x, y + .16, .2])), trim, [0, 1, 0]);
    if (!m.fine) continue;
    for (let j = 1; j < 12; j++) {
      const t = j / 14, x = c + s * c * t, y = 14.81 - t * 1.1;
      m.slab(f, x - .056, x + .056, y - .128, y, .04, .165, trim, 'flru');
    }
    if (i === 2) {
      m.parts.bar(m.place(m.on(f, c, 13.53, .19)), m.place(m.on(f, c + s * 1.34, 13.88, .19)), .029, bronze, { sides: 5 });
    }
  }
  if (!m.fine) return;
  const loop = r => Array.from({ length: 21 }, (_, j) => [c + r * Math.cos(j * Math.PI / 10), 13.99 + r * Math.sin(j * Math.PI / 10)]);
  m.sheet(f, loop(.225).slice(1).map(p => [...p, .071]), white);
  m.band(f, loop(.17), .071, loop(.23), .121, trim);
  m.band(f, loop(.23), .121, loop(.28), .045, white);
  if (i === 2) drain(m, f, c);
}

function drain(m, f, c) {
  // 띠의 양쪽에서 벽과의 거리를 바꾼다. 수평으로 튀어나온 마감 돌 앞에서도 홈통이 이어진다.
  const pipe = '#513931', clamp = '#322824';
  const path = [[.105, .545], [.18, .386], [.312, .271], [.484, .271], [.584, .132],
    [5.04, .132], [5.23, .354], [5.49, .354], [5.61, .15], [9.074, .15],
    [9.24, .302], [9.44, .302], [9.55, .197], [13.06, .197], [13.24, .262], [13.64, .262]];
  for (let j = 1; j < path.length; j++) {
    const [a, v] = path[j - 1], [b, w] = path[j];
    const dy = (b - a) * .04, dw = (w - v) * .04;
    m.parts.bar(m.place(m.on(f, c, a - dy, v - dw)), m.place(m.on(f, c, b + dy, w + dw)), .058, pipe, { sides: 8 });
  }
  for (const [h, w] of [[.476, .271], [5.46, .354], [9.431, .302], [12.28, .197]]) {
    m.bar(f, c, h, w, [.139, .075, .14], clamp);
    m.bar(f, c, h, w / 2, [.071, .057, w], bronze);
  }
  m.slab(f, c - .126, c + .126, 13.52, 13.715, .084, .369, m.finish('stucco', '#5b443d'), 'flrtu');
}

export function russianLegationTower(lib, place = {}) {
  const m = new Mason(lib, place);
  // 흰 벽은 지도의 한낮 빛에서 L7 명동 낮 사진의 흰 벽 밝기가 나오는 반사율(46%)로 칠한다. 돌림띠, 기단, 마당은 벽과의 밝기 비를 지킨다. 나머지 세 면의 문은 회벽 무늬가 푸른 회색을 지킬 수 있는 가장 어두운 값이다.
  const white = m.finish('stucco', '#b5b4af', .37, .49), reveal = m.finish('stucco', '#9f9d92', .42, .45);
  const trim = m.finish('stucco', '#bcbab4', .24, .32), grey = m.finish('stone', '#817f79', .49, .55);
  const earth = m.finish('stucco', '#786f5d', .64, .39);
  m.box(0, 8.02, -.72, .07, -8.64, 0, earth);
  if (m.fine) {
    const rail = '#423e3d';
    for (const y of [.21, .89]) m.bar(edges(plan)[0].f, 2.89, y, .888, [7.85, .058, .062], rail);
    for (let i = 0; i <= 30; i++) {
      const x = .09 + i * 7.8 / 30, deep = i % 5 === 0;
      const r = deep ? .039 : .012;
      m.parts.bar(m.place([x, deep ? .03 : .18, -.232]), m.place([x, deep ? .978 : .89, -.232]), r, rail, { sides: 5 });
      if (i < 30) for (const s of [-1, 1]) {
        const a = [x + .13, .837, -.232], b = [x + .13 + .13 * s, .666, -.232];
        m.parts.bar(m.place(a), m.place(b), .012, rail, { sides: 4 });
      }
    }
  }
  belt(m, plan, -.73, .37, .13, grey, e => e.i === 0);
  belt(m, plan, .36, .47, .081, reveal, e => e.i === 0);
  for (const e of edges(plan)) {
    doors(m, e, white, grey);
    topStorey(m, e, trim, white, reveal);
    tympanum(m, e, white, trim, reveal);
  }
  for (const [y, h, depth, mat] of [[5.2, 5.32, .124, reveal], [5.32, 5.46, .211, trim], [6.14, 6.23, .059, reveal], [8.46, 8.51, .036, reveal],
    [8.98, 9.04, .05, reveal], [9.21, 9.4, .18, trim], [13.01, 13.17, .14, trim], [14.94, 15.12, .1, trim]]) {
    if (m.fine || h - y > .15 || h === 5.46) belt(m, plan, y, h, depth, mat, undefined, y > 14 ? y : undefined);
  }
  cover(m, plan, 14.94, '#777873');
  for (const x of [x0 + .29, x1 - .29]) for (const z of [z0 + .29, z1 - .29]) {
    m.box(x - .295, x + .295, 14.81, 15.31, z - .295, z + .295, white);
    m.block([x - .38, x + .38, z - .38, z + .38], 15.31, [x - .41, x + .41, z - .41, z + .41], 15.42, trim, 'fblrtu');
    m.block([x - .355, x + .355, z - .355, z + .355], 15.42, [x - .09, x + .09, z - .09, z + .09], 15.5, white, 'fblrt');
  }
  m.box(5.6, 6.23, -.44, 3.8, -1.8, -1.36, white);
  m.box(5.58, 6.28, -.44, .44, -1.87, -1.32, grey);
  // 계단 쪽에서 오른편으로 보이는 낮은 벽과 북서쪽 뒤 모서리의 남은 기둥.
  m.box(x1 - .045, 7.78, -.85, 4.91, -5.78, -4.98, white, 'fbr');
  m.box(x1 - .062, 7.83, -.89, .37, -5.91, -4.85, grey, 'fbrt');
  m.box(5.65, 7.93, 4.9, 5.06, -5.92, -4.89, trim, 'fbrtu');
  for (const [x, z, w, d, h] of [[7.72, -5.38, .45, .59, 5.01], [1.33, -6.25, .327, .59, 6.39]]) {
    m.box(x - w, x + w, -.61, h, z - d, z + d, white);
    m.box(x - w - .045, x + w + .045, -.95, .35, z - d - .06, z + d + .06, grey);
    for (const y of h > 6 ? [5.46, h] : [h]) {
      if (m.fine) m.block([x - w, x + w, z - d, z + d], y - .16,
        [x - w - .092, x + w + .092, z - d - .078, z + d + .078], y - .04, reveal);
      m.box(x - w - .1, x + w + .1, y - .04, y + .14, z - d - .084, z + d + .084, trim, 'fblrtu');
    }
  }
  return m.build('Former Russian Legation');
}
