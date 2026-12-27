// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#서울어린이대공원-숲속의무대)
import { Mason, face } from '../mason.js';
import { foldedRoof, panel, perimeter, ribbon, storey, strut, tube } from './parts-large.js';

const metal = { rough: .51, metal: .42 }, white = '#c8cdcb', line = '#8e928e';
const fabric = { rough: .82, metal: .04, glow: -.16 };
const lip = -18.7, stageY = 1.33, wall = -19.32, rear = lip - 18.7;
const mix = (a, b, k) => a + (b - a) * k;
const rise = v => 4 * v * (1 - v);
const span = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

// 흰 막 네 칸은 앞에서 서로 다른 깊이로 잘렸다. 위에서 보면 바깥 두 줄이 뒤 기둥까지 좁아진다.
function sheet(u, t, h = 0) {
  const a = Math.abs(u) / 2, k = Math.max(0, 2 * t - 1);
  const outer = 15.47 - 4.17 * t + .32 * rise(t);
  const x = u * (outer * .5 - .96 * (1 - a) * (1 - t));
  const z = mix(-5.14 + 5.14 * a ** 2.58, -39.75 - 2.35 * a * a, t) + 1.58 * rise(t) * (1 - a);
  const arch = rise(u - Math.floor(u)) * (.69 * rise(t) + .21 - .36 * (1 - t) ** 16);
  const y = 12.23 + .86 * a ** 3 * (1 - t) - .76 * t - .87 * a * rise(t) - .6 * k + arch;
  return [x, y + h, z];
}

// 양끝의 날개는 가운데서 가장 넓고 한 점씩 당겨진다.
function wing(s, t, u) {
  const [x, y, z] = sheet(2 * s, t);
  const q = 2 * Math.abs(t - .5), edge = 27.72 - 11.57 * (1 - (1 - q) ** 2);
  return [mix(x, s * edge, u), mix(y, 9.28 + (t < .5 ? 3.81 : 1.13) * q ** 2, u) + .67 * rise(u) * rise(t),
    mix(z, t < .5 ? -45.4 * t : -22.7 - (t - .5) * 42.76, u)];
}

function sail(m) {
  const n = m.fine ? 22 : 10, k = m.fine ? 9 : 3;
  for (let b = -2; b < 2; b++) {
    const mesh = span(n, t => span(k, u => sheet(b + u, 1 - t)));
    foldedRoof(m, mesh, '#e8e5dc', fabric);
    for (const t of [0, 1]) {
      const edge = u => sheet(b + u, t, -.04);
      for (let i = 0; i < k; i++) {
        const a = edge(i / k), c = edge((i + 1) / k);
        ribbon(m, a, c, .16, [0, 0, 1], line, metal);
        if (m.fine) strut(m, a, c, .055, white);
      }
    }
    if (!m.fine) continue;
    for (const u of [.25, .5, .75]) {
      for (let i = 0; i < n; i++) {
        const at = t => sheet(b + u, t, -.033);
        ribbon(m, at(i / n), at((i + 1) / n), .035, [0, -1, 0], '#aeada4', metal);
      }
    }
  }
  for (const s of [-1, 1]) {
    const side = span(n, v => span(k, u => wing(s, 1 - v, s === 1 ? u : 1 - u)));
    foldedRoof(m, side, '#deddd5', fabric);
    for (let i = 0; i < n; i++) {
      const a = wing(s, i / n, 1), b = wing(s, (i + 1) / n, 1);
      if (m.fine) strut(m, a, b, .073, white);
      else ribbon(m, a, b, .16, [s, 0, 0], line, metal);
    }
  }
}

function ribs(m) {
  const n = m.fine ? 10 : 8;
  // 흰 막 위에서 비치는 주골과 뒤쪽의 가로보 자국이다.
  const seam = (a, b, width) => ribbon(m, a, b, width, [0, 1, 0], '#b2b2a9', fabric);
  for (let i = 0; i < 24; i++) {
    const u = i / 6 - 2;
    if (m.fine) seam(sheet(u, .915, .044), sheet(u + 1 / 6, .915, .044), .24);
    for (const b of [-2, -1, 0, 1, 2]) {
      if (!m.fine && Math.abs(b) !== 2) continue;
      seam(sheet(b, i / 24, .039), sheet(b, (i + 1) / 24, .039), Math.abs(b) === 2 ? .17 : .058);
    }
  }
  for (let b = -2; b <= 2; b++) {
    const chord = (t, lower) => sheet(b, t, lower ? -.86 : -.08);
    const flange = (t, s) => {
      const [x, y, z] = chord(t, false);
      return [x + s * .34, y, z];
    };
    for (let i = 0; i < n; i++) {
      const a = i / n, c = (i + 1) / n;
      if (!m.fine) {
        ribbon(m, chord(a, true), chord(c, true), .21, [0, -1, 0], white, metal);
        ribbon(m, chord(a, true), chord(c, true), .17, [1, 0, 0], line, metal);
        continue;
      }
      const joint = chord((i + .5) / n, true);
      strut(m, chord(a, true), chord(c, true), .088, white);
      for (const s of [-1, 1]) {
        strut(m, flange(a, s), flange(c, s), .064, white);
        strut(m, flange(a, s), joint, .047, white);
        strut(m, joint, flange(c, s), .047, white);
      }
    }
  }
  if (!m.fine) return;
  for (let j = 1; j < 8; j++) {
    const at = (u, h) => sheet(u, j / 8, h);
    for (let i = 0; i < 40; i++) {
      const a = i / 10 - 2, c = a + .1;
      ribbon(m, at(a, -.093), at(c, -.093), .133, [0, 0, 1], line, metal);
      ribbon(m, at(a, -.122), at(c, -.122), .15, [0, -1, 0], white, metal);
      if (j % 3 !== 1) continue;
      const low = u => [at(u, -.3)[0], mix(at(Math.floor(a), 0)[1], at(Math.floor(a) + 1, 0)[1], u - Math.floor(a)) - .69, at(u, -.3)[2]];
      ribbon(m, low(a), low(c), .091, [0, 0, 1], white, metal);
      ribbon(m, low(i % 2 ? a : c), at(i % 2 ? c : a, -.1), .071, [0, 0, 1], white, metal);
    }
  }
}

function bow(m) {
  const steps = m.fine ? 22 : 12;
  // 바깥 기둥과 무대 앞 기둥을 향해 휘어지는 위아래 두 줄을 가새로 잇는다.
  const at = (u, h, k = 0) => [27.72 * u, 11.88 - 2.6 * u * u + h, -19.11 - 3.59 * u * u + k];
  for (let i = 0; i < steps; i++) {
    const u = -1 + i * 2 / steps, v = u + 2 / steps;
    if (!m.fine) {
      for (const h of [-.12, -1.61]) ribbon(m, at(u, h), at(v, h), .29, [0, 0, 1], white, metal);
      ribbon(m, at(u, -.12), at(v, -1.61), .16, [0, 0, 1], white, metal);
      continue;
    }
    const low = t => at(t, -1.61);
    strut(m, low(u), low(v), .156, white);
    for (const s of [-1, 1]) {
      const top = t => at(t, -.14, s * .74);
      strut(m, top(u), top(v), .114, white);
      strut(m, top(u), low((u + v) / 2), .073, white);
      strut(m, low((u + v) / 2), top(v), .073, white);
    }
  }
  for (const s of [-1, 1]) {
    const base = s > 0 ? .08 : -1.14;
    const foot = [s * 27.46, base, -22.73];
    strut(m, foot, at(s, 0), .183, white);
    strut(m, [s * 13.14, stageY, -19.29], at(.476 * s, -1.4), .22, white);
    const k = m.fine ? 12 : 5;
    const spur = t => at(s * (1 - .38 * t), -6.98 + 5.37 * Math.sqrt(t));
    for (let i = 0; i < k; i++) {
      if (m.fine) strut(m, spur(i / k), spur((i + 1) / k), .138, white);
      else ribbon(m, spur(i / k), spur((i + 1) / k), .28, [0, 0, 1], white, metal);
    }
    if (!m.fine) continue;
    const baseX = 13.14 * s;
    for (const dx of [-.39, .39]) {
      const x = baseX + dx;
      tube(m, x, -19.72, .152, .152, stageY, 10.32, white, metal, 9);
      for (const y of [1.34, 9.19]) tube(m, x, -19.72, .249, .249, y, y + .26, line, metal, 9);
    }
    for (const dy of [1.61, 4.32, 7.04, 9.1]) strut(m, [baseX, dy, -19.29], [baseX, dy, -19.72], .088, white);
    const post = y => [s * 26.43, y, -23.81];
    strut(m, post(3.37), post(9.32), .102, white);
    for (let j = 0; j < 6; j++) strut(m, post(3.37 + j), [foot[0], 4.41 + j, foot[2]], .063, white);
  }
}

function stage(m) {
  const stone = m.finish('stone-large', '#d4d0c6', .21, .28);
  const inside = m.finish('stone-large', '#88837f', .2, .37);
  const shade = m.finish('stone-large', '#6a6664', .2, .34);
  const boards = m.finish('wood', '#623b2f', .38, .4);
  const front = face(0, wall, 0, 1), end = face(0, rear, 0, 1);
  const timber = [[-14.35, lip], [14.35, lip], [11.05, rear], [-11.05, rear]];
  storey(m, timber, -1.2, stageY, boards, boards);
  if (m.fine) {
    for (let i = -86; i <= 86; i++) {
      const x = .164 * i;
      ribbon(m, [x, -.59, lip + .015], [x, 1.31, lip + .015], .018, [0, 0, 1], '#462c22', metal);
    }
    for (const x of [-7.72, 7.72]) panel(m, front, x - .26, x + .26, .94, 1.17, lip - wall + .036, white, { glow: -.48 });
  }
  // 장면 뒤쪽 벽의 가운데 문과 환기구는 양쪽 돌벽 사이의 빈 무대에서 보인다.
  m.box(-11.09, 11.09, -1.48, 9.1, rear - 2, rear, shade, 'fbt');
  panel(m, end, -1.58, 1.58, stageY, 3.69, .074, '#adafac', metal);
  panel(m, end, -.039, .039, stageY, 3.69, .112, '#555552', metal);
  if (m.fine) {
    for (const y of [4.67, 4.87]) panel(m, end, -11.05, 11.05, y, y + .074, .05, '#534e45', metal);
    for (const x of [-8.25, -4.11, -2.06, 2.06, 4.11, 8.25]) {
      panel(m, end, x - .023, x + .023, stageY, 8.9, .026, '#757369', metal);
    }
    for (const x of [-.205, .205]) m.bar(end, x, 2.42, .121, [.2, .094, .092], '#4d4c49', metal);
  }
  for (const s of [-1, 1]) {
    const outer = [[14.18, wall], [19.97, wall], [16.1, rear - 2], [11.09, rear - 2], [11.09, rear]];
    const path = outer.map(([x, z]) => [s * x, z]);
    m.floor(path, 9.1, shade);
    perimeter(path, (f, length, j) => {
      m.slab(f, 0, length, -1.48, 9.1, 0, 0, j === 4 ? inside : stone, 'f');
    });
    const x = s * 17.02;
    panel(m, front, x - 2.31, x + 2.31, 5.28, 6.83, .037, '#6f7776', metal);
    if (m.fine) {
      for (let j = 0; j < 10; j++) panel(m, front, x - 2.31, x + 2.31, 5.27 + j * .16, 5.316 + j * .16, .089, '#bdc2c0', metal);
      panel(m, front, x - .04, x + .04, 5.24, 6.86, .136, white, metal);
      const a = Math.min(s * 14.19, s * 19.96);
      for (const y of [1.32, 3.08, 4.96, 7.02]) panel(m, front, a, a + 5.77, y, y + .033, .01, '#b1a99f', metal);
      for (let k = 1; k < 8; k++) {
        const u = a + k * .724;
        panel(m, front, u, u + .022, -.4, 9.09, .018, '#b3aea4', metal);
      }
      const rise = .173 / Math.hypot(1, .173);
      const side = face(s * 14.18, wall, -s / Math.hypot(1, .173), rise);
      for (const y of [2.48, 3.58, 4.86, 6.83, 8.01]) {
        const a = s > 0 ? -18.32 : 0;
        panel(m, side, a, a + 18.32, y, y + .027, .14, '#888780', metal);
      }
      for (const u of [6.3, 15.53]) panel(m, side, -s * u - .23, -s * u + .23, 5.64, 6.87, .143, '#353e3a', metal);
    }
    const speaker = m.finish('metal-cassette', '#26272b', .24, .18);
    const sx = s * 13.48;
    m.box(sx - .59, sx + .59, 6.03, 9.07, -17.84, -16.98, speaker, 'fblrtu');
    if (m.fine) {
      for (let i = 0; i < 10; i++) {
        const y = 6.11 + i * .301;
        panel(m, front, sx - .58, sx + .58, y, y + .033, -16.955 - wall, '#505358', metal);
      }
      for (const t of [-1, 1]) strut(m, [sx + t * .35, 9.07, -17.5], [sx, 10.38, -19.35], .07, line);
    }
  }
}

function grid(m) {
  const roof = m.finish('concrete', '#807f7c', .2, .28);
  m.box(-12.18, 12.18, 8.73, 9.1, rear, -19.76, roof, 'fblrtu');
  const header = face(0, -19.76, 0, 1);
  panel(m, header, -12.7, 12.7, 8.39, 9.51, .04, '#999080', metal);
  for (const h of [8.39, 9.47]) panel(m, header, -12.7, 12.7, h, h + .1, .087, '#c9cbc4', metal);
  for (let i = 0; i < (m.fine ? 7 : 2); i++) {
    const z = -20.24 - i * (m.fine ? 2.37 : 11.85), w = 12.33 - i * .26;
    const y = i === 0 ? 7.18 : 7.53;
    if (!m.fine) {
      ribbon(m, [-w, y, z], [w, y, z], .34, [0, 0, 1], line, metal);
      continue;
    }
    for (const h of [0, .41]) strut(m, [-w, y + h, z], [w, y + h, z], .063, line);
    for (let j = 0; j < 26; j++) {
      const p = v => [mix(-w, w, v / 26), y + v % 2 * .41, z];
      ribbon(m, p(j), p(j + 1), .071, [0, 0, 1], line, metal);
    }
    for (const x of [-w, 0, w]) strut(m, [x, y + .4, z], [x, 8.74, z], .051, line);
    for (let j = -8; j <= 8; j++) {
      const x = j * w / 9.65;
      const light = m.finish('metal-cassette', '#232425', .35, .32);
      m.box(x - .146, x + .146, y - .33, y, z - .231, z + .15, light, 'flru');
      panel(m, face(x, z + .18, 0, 1), -.118, .118, y - .302, y - .061, 0, j % 3 ? '#bca373' : '#c68b69', { glow: -1.7 });
    }
  }
}

export function forestStage(lib, place) {
  const m = new Mason(lib, place);
  sail(m);
  ribs(m);
  bow(m);
  stage(m);
  grid(m);
  return m.build('Forest Stage, Seoul Children’s Grand Park');
}
