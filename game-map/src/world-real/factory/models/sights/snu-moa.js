// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#서울대학교-미술관)
// 경사진 땅 위의 MoA. 남쪽 진입 광장은 높은 쪽, 간판은 북쪽의 낮은 쪽에 있다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { solid, ribbon, panel, glassDoors } from './parts-large.js';

const half = 11.819, roof = 24.94, up = [0, 1, 0];
const frame = { rough: .38, metal: .35, glow: -.15 };
const glaze = { rough: .21, metal: .27, glow: -.21 };
const white = '#e9edea', trim = '#b8c4c4';
const mix = (a, b, u) => a + (b - a) * u;
const sideBottom = (s, d) => s > 0 ? mix(16.47, .32, d / 62)
  : d < 10.13 ? mix(13.81, 12.23, d / 10.13)
    : d < 19.55 ? mix(12.23, 12.53, (d - 10.13) / 9.42)
      : mix(12.53, .32, (d - 19.55) / 42.45);

// 아래로 갈수록 폭이 달라지는 흰 철골. 유리 뒤에서 보이는 부분까지만 자른다.
function screen(m, f, a, b, bottom, divisions, end) {
  const n = m.fine ? Math.round((b - a) / .262) : end ? 6 : 13;
  const dir = [f.nx, 0, f.nz];
  const at = (u, y, w = 0) => m.on(f, u, y, w);
  const beam = (u, y, v, z, width, c = white, w = .043) => {
    const l = y - bottom(u), r = z - bottom(v);
    if (l < 0 && r < 0) return;
    const t = l / (l - r);
    const p = l < 0 ? at(mix(u, v, t), mix(y, z, t), w) : at(u, y, w);
    const q = r < 0 ? at(mix(u, v, t), mix(y, z, t), w) : at(v, z, w);
    if (Math.hypot(...p.map((x, j) => x - q[j])) > .08) ribbon(m, p, q, width, dir, c, frame);
  };
  const shades = end === -1 ? ['#465660', '#596970', '#526470', '#435059'] : ['#63828a', '#799ca2', '#769294', '#698d91'];
  for (let i = 0; i < n; i++) {
    const u = mix(a, b, i / n), v = mix(a, b, (i + 1) / n);
    const strip = (x, y, back, front, color, look = glaze) => solid(m,
      [at(x, bottom(x), back), at(y, bottom(y), front), at(y, 24.04, front), at(x, 24.04, back)], color, look, dir);
    // U형 유리의 안쪽 모서리와 두꺼운 유리 끝에 비친 빛.
    const tone = shades[(i * 29 + Math.floor(i / 13)) % 4];
    if (!m.fine) strip(u, v, 0, 0, tone);
    else {
      strip(u, u + .028, -.025, 0, '#374d52');
      strip(u + .028, v - .046, 0, -.012, tone);
      strip(v - .046, v, -.012, -.025, end === -1 ? '#77848e' : '#a0b9bc');
      if (i % 2 === 0) beam(v, bottom(v), v, 24.02, .024, '#bdcfd0', .124);
    }
    beam(u, bottom(u), v, bottom(v), .21, trim, .112);
  }
  const levels = [3.19, 7.88, 13.03, 18.63, 24.03];
  // 양 끝은 각 여섯 칸. 긴 면은 접힌 곳에서 간격이 바뀐다.
  for (let i = 0; i < divisions.length; i++) {
    const u = divisions[i];
    if (i) {
      const v = divisions[i - 1];
      for (const h of levels) {
        beam(v, h, u, h, .16, trim, .153);
        if (m.fine) {
          beam(v, h - .114, u, h - .114, .046, '#697579', .151);
          beam(v, h + .086, u, h + .086, .046, '#f0f4ec', .147);
        }
      }
      for (let row = 1; row < levels.length; row++) {
        const lo = levels[row - 1], hi = levels[row];
        if (end === -1 && row !== 4 && row !== 1) continue;
        const right = end ? i % 2 === 0 : i < 5 || i > 9 || i === 7;
        const low = end === 1 && row === 3 ? 15.36 : end === -1 && row === 1 ? 4.73 : lo;
        beam(v, right ? low : hi, u, right ? hi : low, .403, end ? white : '#c7d7da');
        if ((end === 1 && row === 3) || (end === -1 && row === 1)) beam(v, low, u, low, .293, white, .064);
      }
    }
    beam(u, bottom(u), u, 24.03, i && i + 1 !== divisions.length ? .37 : .266, '#dce3e0', .082);
  }
  // 지붕의 외곽 마감판이 비스듬한 세로 부재의 끝을 덮는다.
  panel(m, f, a, b, 24.04, roof, .073, '#d4d9d9', frame);
  for (const [h, w, col] of [[24.09, .089, trim], [24.56, .098, '#444e56'], [24.87, .123, white]]) {
    beam(a, h, b, h, w, col, .107);
  }
  if (m.fine) for (let u = a + 1.96; u < b; u += 1.96) beam(u, 24.06, u, 24.82, .038, '#7e8789');
}

function opening(m, f, p) {
  const dir = [f.nx, 0, f.nz];
  const ring = p.map(([u, y]) => m.on(f, u, y, .197));
  solid(m, ring, '#284756', { rough: .13, metal: .47, glow: -.36 }, dir);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    ribbon(m, a.map((x, j) => x + .019 * dir[j]), b.map((x, j) => x + .019 * dir[j]), .194, dir, white, frame);
  }
}

function exterior(m) {
  const front = face(0, 0, 0, 1), back = face(0, -62, 0, -1);
  const bays = Array.from({ length: 7 }, (_, i) => half * (i - 3) / 3);
  screen(m, front, -half, half, x => 15.14 + x * 1.33 / half, bays, 1);
  screen(m, back, -half, half, () => .32, bays, -1);
  const west = face(-half, 0, -1, 0), east = face(half, 0, 1, 0);
  const lines = [0, 4.38, 8.59, 12.74, 17.01, 20.3, 25.59, 31.31, 37.24, 43.21, 47.8, 52.25, 56.8, 62];
  screen(m, east, 0, 62, d => sideBottom(1, d), lines, 0);
  screen(m, west, -62, 0, u => sideBottom(-1, -u), lines.map(d => -d).reverse(), 0);
  opening(m, front, [[9.74, 19.66], [half, 20.08], [half, 21.79], [11.36, 21.71], [9.74, 20.6]]);
  opening(m, back, [[-11.13, 19.46], [-9.46, 19.66], [-9.35, 22.53], [-11.13, 23.21]]);
  opening(m, west, [[-18.73, 14.69], [-11.45, 14.38], [-12.96, 16.22], [-15.74, 16.48]]);
  opening(m, west, [[-32.95, 12.05], [-28.61, 12.13], [-28.46, 14.32], [-29.94, 14.41]]);
  const cut = [[-53.6, 9.52], [-47.55, 7.19], [-40.29, 10.17], [-53.77, 16.67]];
  opening(m, west, cut);
  if (!m.fine) return;
  // 서쪽 큰 창을 따라 비스듬히 만나는 프레임.
  for (const t of [.33, .66]) {
    const lerp = (a, b) => m.on(west, mix(cut[a][0], cut[b][0], t), mix(cut[a][1], cut[b][1], t), .236);
    ribbon(m, lerp(3, 0), lerp(2, 1), .057, [-1, 0, 0], '#8a9d9d', frame);
  }
  letters(m, back, 'MoA', 5.68, 16.53, .243, 1.54, '#f9f8f2', { thick: .119, gap: .113, finish: frame });
  letters(m, back, '서울대학교미술관', 4.03, 15.13, .239, .809, white, { thick: .109, gap: .116, finish: frame });
}

function crown(m, cap) {
  m.box(-half, half, 24.02, 24.47, -62, 0, cap, 't');
  // 공중에서 보이는 사다리꼴과 가운데 네모. 유리 경계에만 낮은 턱이 솟는다.
  const light = (l, r, a, b, c, n) => {
    const rows = m.fine ? n : 1;
    const at = (t, v, y) => [mix(l, r, t), y, -mix(a, mix(b, c, t), v)];
    for (let i = 0; i < rows; i++) {
      const u = i / rows, v = (i + 1) / rows;
      for (const [s, t] of [[0, .5], [.5, 1]]) {
        const p = (u, v) => at(u, v, v === .5 ? 24.95 : 24.67);
        solid(m, [p(u, s), p(v, s), p(v, t), p(u, t)], i % 3 ? '#90b7b6' : '#89adab', glaze, up);
        ribbon(m, at(u, s, p(u, s)[1] + .044), at(u, t, p(u, t)[1] + .044), .099, up, trim, frame);
      }
    }
    const corners = [[0, 0], [0, 1], [1, 1], [1, 0]];
    for (let j = 0; j < 4; j++) {
      const [u, v] = corners[j], [x, z] = corners[(j + 1) % 4];
      const p = at(u, v, 24.74), q = at(x, z, 24.74);
      m.poly([p, q, at(x, z, 24.46), at(u, v, 24.46)], cap, [u === x ? u - .5 : 0, 0, v === z ? .5 - v : 0]);
      ribbon(m, p, q, .193, up, '#737f83', frame);
    }
  };
  light(-4.36, 7.12, 2.91, 7.27, 11.94, 10);
  light(-5.04, 4.33, 25.54, 34.73, 34.73, 8);
  if (!m.fine) return;
  for (const s of [-1, 1]) {
    m.box(s * 11.67 - .15, s * 11.67 + .15, 24.44, roof, -62, 0, cap, 'lrt');
    const z = s > 0 ? -.13 : -61.87;
    m.box(-half, half, 24.44, roof, z - .12, z + .12, cap, 'fbt');
  }
  for (let i = 1; i < 23; i++) {
    const d = 2.64 * i;
    if ((d > 12 && d < 25) || d > 35) ribbon(m, [-11.5, 24.499, -d], [11.5, 24.499, -d], .041, up, '#afb6b2', frame);
  }
  for (const [x, d, w, h] of [[9.2, 54.7, 1.41, 5.24], [6.34, 29.42, .57, 1.04], [-4.14, 40.17, .99, 1.19]]) {
    m.box(x - w, x + w, 24.47, 24.79, -d - h, -d + h, cap, 'fblrt');
    for (let k = -h + .11; k < h; k += .23) ribbon(m, [x - w, 24.814, -d + k], [x + w, 24.814, -d + k], .117, up, '#627275', frame);
  }
}

// 남쪽 항공사진에 남은 잔디 틈과 밝은 판석. 보도와 닿는 높이는 지형 표본에 맞춘다.
function approach(m, cap, stone) {
  const lawn = m.finish('stone-rough', '#8c9c60', .42, .33);
  const hedge = m.finish('stone-rough', '#4b683a', .31, .54);
  const height = (x, z) => mix(7.36, 3.27 + x * .078, Math.max(0, z - 3.12) / 31.88);
  const pt = (x, z, h = 0) => [x, height(x, z) + h, z];
  const line = (l, r, a, b, y = 0) => [pt(l, a, y), pt(r, a, y), pt(r, b, y), pt(l, b, y)];
  const n = m.fine ? 36 : 5, start = -.28;
  for (let i = 0; i < n; i++) {
    const a = mix(start, 35, i / n), b = mix(start, 35, (i + 1) / n);
    const l = -10.17, r = 11.09;
    m.poly(line(l, r, a, b), a > 18.37 && m.fine ? lawn : stone, up);
    for (const x of [l, r]) {
      m.poly([pt(x, a), pt(x, b), [x, 0, b], [x, 0, a]], stone, [x, 0, 0]);
      if (!m.fine || a > 32.1) continue;
      const u = x - Math.sign(x) * .108;
      const p = pt(u, a);
      m.box(u - .067, u + .067, p[1] - .08, p[1] + 1.02, a - .063, a + .063, cap, 'fblr');
      const beam = (y, v) => [[u - v, height(u, y) + 1 - v, y], [u + v, height(u, y) + 1 - v, y]];
      const band = z => [...beam(z, .102), ...beam(z, -.102)];
      const edge = band(a), next = band(b);
      for (let k = 0; k < 4; k++) {
        const t = (k + 1) % 4;
        m.poly([edge[k], edge[t], next[t], next[k]], cap, [[0, -1, 0], [1, 0, 0], up, [-1, 0, 0]][k]);
      }
    }
    if (!m.fine) continue;
    for (let j = 0; j < 21; j++) {
      const x = -10.02 + j;
      if (a < 18.37) {
        if (j === 0) ribbon(m, pt(l, a, .034), pt(r, a, .034), .029, up, '#939b90', frame);
        if (j % 3 === 0) ribbon(m, pt(x, a, .036), pt(x, b, .036), .029, up, '#939b90', frame);
        continue;
      }
      const w = (i + j) % 3 ? .68 : .93;
      if ((2 * i + 5 * j) % 7 || j === 10) m.poly(line(x, x + w, a + .1, b - .05, .047), stone, up);
    }
    if (i % 2 || a > 31) continue;
    const z = a + .39, x = -10.89, y = height(x, z) - .32;
    m.box(x - .53, l, .14, y, a - .04, b + .99, stone, 'lt');
    const point = (k, h) => [x + .51 * Math.cos(k * Math.PI / 4) * (1 - .78 * h), y + h, z + .55 * Math.sin(k * Math.PI / 4) * (1 - .78 * h)];
    for (let k = 0; k < 8; k++) {
      const p = point(k, 0), q = point(k + 1, 0);
      m.poly([p, q, point(k + 1, 1.14), point(k, 1.14)], hedge, [p[0] - x, .34, p[2] - z]);
      m.poly([point(k, 1.14), point(k + 1, 1.14), [x, y + 1.25, z]], hedge, up);
    }
  }
  m.poly([pt(-10.17, 35), pt(11.09, 35), [11.09, 0, 35], [-10.17, 0, 35]], stone, [0, 0, 1]);
}

export function snuMoa(lib, place = {}) {
  const m = new Mason(lib, place);
  const cap = m.finish('panel', '#dbdddc', .22, .11);
  const concrete = m.finish('concrete', '#b4b3a9', .38, .28);
  const stone = m.finish('stone-large', '#c5c8bc', .3, .21);
  const bottom = (x, d) => [mix(-half, half, x), mix(sideBottom(-1, d), sideBottom(1, d), x), -d];
  const n = m.fine ? 10 : 1, splits = [0, 10.13, 19.55, 62];
  for (let j = 1; j < splits.length; j++) {
    const a = splits[j - 1], b = splits[j];
    for (let i = 0; i < n; i++) {
      const x = i / n, z = (i + 1) / n;
      const A = bottom(x, a), B = bottom(z, a), C = bottom(z, b), D = bottom(x, b);
      m.poly([A, B, C, D], cap, [0, -1, 0]);
      if (m.fine) ribbon(m, [A[0], A[1] - .035, A[2]], [D[0], D[1] - .035, D[2]], .038, [0, -1, 0], '#8f9794', frame);
    }
  }
  // 안쪽의 지지벽은 비스듬한 유리 아래에서 바닥과 만난다.
  m.box(-8.58, 8.58, -.39, 12.81, -43.19, -19.55, cap, 'fblr');
  // 진입 광장 아래로 이어지는 돌출부.
  m.box(8.58, 15.08, -.24, 8.21, -27.87, -22.27, concrete);
  m.box(-10.17, 11.09, -.27, 7.36, -23, -.28, stone, 'blrt');
  approach(m, cap, stone);
  const entry = face(0, -19.55, 0, 1);
  glassDoors(m, entry, 3.96, 7.29, 7.36, 3.66, .088, 2, { tone: '#253c42', steel: '#bcc9c8', glow: -.24 });
  panel(m, entry, -7.36, -5.96, 7.39, 10.3, .063, '#b4c2bf', frame);
  if (m.fine) {
    for (const y of [8.66, 9.94, 11.19]) panel(m, entry, -5.94, 3.93, y, y + .022, .038, trim, frame);
    for (const x of [-3.13, .04, 3.44]) panel(m, entry, x, x + .025, 7.43, 11.85, .039, trim, frame);
    for (let i = 0; i < 18; i++) {
      const z = -1.04 * i - .74;
      m.box(-10.14, -10.01, 7.32, 8.31, z - .042, z + .042, cap, 'fblrt');
      m.box(10.92, 11.06, 7.33, 8.31, z - .042, z + .042, cap, 'fblrt');
    }
    for (const x of [-10.08, 10.98]) m.box(x - .112, x + .112, 8.29, 8.46, -18.98, -.37, cap);
  }
  exterior(m);
  crown(m, cap);
  return m.build('SNU Museum of Art');
}
