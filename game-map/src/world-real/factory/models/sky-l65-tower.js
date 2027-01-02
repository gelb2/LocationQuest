// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 청량리역 롯데캐슬 SKY-L65 아파트 네 동(2023, 지상 65층, 대장 높이 199.54m). 윤곽은 OpenStreetMap w1040459258~261이고
// A·C·D동은 같은 평면, B동은 다른 평면이다. 벽의 종류와 층 나눔은 사진 10ad1f4d·dbcdafa0(앞), cb9a7b6e(선로 쪽), 1dc30f4a(위)에서 읽었다.
// 좌표는 윤곽의 가운데가 원점이고 x는 동쪽, z는 남쪽이다.
import { Mason, face } from './mason.js';

export const plans = {
  A: [[-2, -25.5], [-1.3, -22], [-6.4, -17.5], [-.8, -10.8], [-6.4, -7.8], [-8.7, -16.7], [-15, -14.3], [-17.8, -16.9], [-21.4, -13.3], [-19.9, -12.1], [-22, -8.6], [-16.1, -4.3], [-14.6, -6.1], [-12, -3.5], [-15.5, 2.8], [-18.8, 1.4], [-20.6, 4.4], [-16.4, 7], [-13.9, 11.2], [-5.2, 10.1], [-4.2, 15], [-6, 15.9], [-5, 19.5], [-8.6, 21.2], [-6.5, 26.7], [-3.8, 25.6], [-2.9, 29], [8.8, 24.3], [6.7, 20.1], [15.1, 15.5], [16.4, 18.3], [22.5, 15], [19.6, 10.8], [21.8, 9.4], [19.1, 4.3], [16.4, 6.2], [14.1, 2.1], [10.9, 2.9], [9.9, 1.1], [21.6, -6.3], [19, -8.8], [19.7, -12.9], [13.6, -14.1], [13.3, -12.6], [6.8, -12.9], [7.6, -23.7], [4.6, -23.6], [4.6, -25.9]],
  B: [[-9.7, -18.4], [-14.3, -16.8], [-13.9, -15.4], [-19.3, -13.6], [-17.6, -9.8], [-19.3, -9.5], [-17.1, -1.8], [-13.5, -2.6], [-13, -.4], [-15.3, 4], [-17.5, 4.4], [-18.6, 8.2], [-15.3, 9.8], [-14.1, 13.9], [-4.6, 10.6], [-3.6, 13.1], [-5.3, 13.6], [-3.4, 16.6], [-4.9, 17.3], [-2.9, 21.4], [-.4, 20.7], [1.8, 24.7], [9.4, 21.6], [8.2, 19.1], [14.3, 16.3], [15.4, 18.6], [21.5, 15.4], [18.7, 10.4], [20.1, 10.4], [17.9, 5], [15.3, 5.6], [14.5, 2.9], [21.2, -2.9], [18.7, -6.9], [20.5, -12.5], [13.6, -13.6], [12.2, -10.4], [7.6, -13.2], [8.5, -15.1], [3.8, -20.8], [2.4, -19.6], [-1.1, -23.5], [-4.5, -20.3], [-5.1, -21.1], [-7.2, -19.7], [.5, -8.9], [-4.5, -6.7]],
};
const floors = 65, storey = 2.85, base = 11, roof = floors * storey, tops = { A: 0, B: -7.5 };
const tones = { white: '#e4e6e6', strip: '#5a6064', green: ['#24504a', '#285650', '#204a44', '#2c5b54'], slate: '#4a5358', navy: '#2c3846', stone: '#918d89', stoneDark: '#767370', glass: ['#5f7685', '#506675', '#748a98', '#465b69'] };
const matt = { rough: .75 }, sheen = { rough: .22, metal: .3 }, pane = { rough: .1, metal: .4, glow: -.5 };

const windingOf = plan => Math.sign(plan.reduce((s, [x, z], i) => { const [a, b] = plan[(i + 1) % plan.length]; return s + x * b - a * z; }, 0));

/** 윤곽의 `i` 번째 벽의 종류. 먼 실루엣(tools/build-far-towers.mjs)도 이 값으로 유리막이 서는 벽을 가린다. */
export function wallKind(plan, i) {
  const n = plan.length, at = k => plan[(k + n) % n], sign = windingOf(plan);
  const turnAt = k => { const [a, b, c] = [at(k - 1), at(k), at(k + 1)]; return ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) * sign; };
  const a = at(i), b = at(i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = -(b[0] - a[0]) / L * sign, out = turnAt(i) > 0, next = turnAt(i + 1) > 0;
  return out && next && L > 3 ? (nz > .75 && L > 6 ? 'punched' : 'tip') : !out && !next ? 'recess' : L >= 4 ? (nz > .75 && L > 7.5 ? 'punched' : 'green') : 'side';
}
/** 꼭대기에 유리막이 서는 벽. */
export const veiled = kind => kind === 'green' || kind === 'tip';

export function skyL65Tower(lib, place = {}) {
  const m = new Mason(lib, place), key = place.args?.plan ?? 'A', plan = plans[key], H = roof + (place.args?.drop ?? tops[key]), top = Math.round(H / storey);
  const n = plan.length, at = i => plan[(i + n) % n], sign = windingOf(plan);
  const rect = (u0, u1, y0, y1, w) => [[u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w]];
  const core = m.finish('concrete', '#6d6a66', .2, .3);
  for (let i = 0; i < n; i++) {
    const a = at(i), b = at(i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L * sign, nz = -(b[0] - a[0]) / L * sign;
    // 벽면 좌표의 u는 밖에서 볼 때 오른쪽이다: 두 끝 가운데 왼쪽에 있는 점에서 시작한다.
    const f0 = face(0, 0, nx, nz), [p, q] = a[0] * f0.tx + a[1] * f0.tz < b[0] * f0.tx + b[1] * f0.tz ? [a, b] : [b, a], f = face(p[0], p[1], nx, nz);
    const kind = wallKind(plan, i);
    const low = base * storey, color = { punched: tones.white, tip: tones.white, recess: tones.navy, green: tones.green[i % 4], side: i % 2 ? tones.white : tones.slate }[kind];
    // 아래 열한 층은 회갈색 돌, 위는 종류마다 다르다.
    m.leaf(f, rect(0, L, -3, low, 0), kind === 'recess' ? tones.stoneDark : tones.stone, matt); m.leaf(f, rect(0, L, low, H, 0), color, kind === 'green' ? sheen : matt);
    if (!m.fine) { if (kind === 'tip' || kind === 'punched') m.leaf(f, rect(L * .3, L * .7, low, H - 3, .06), tones.strip, matt); continue; }
    m.leaf(f, rect(0, L, low - .25, low + .25, .08), '#b9b7b2', matt);
    if (kind === 'green') { for (let k = base; k <= top; k++) m.leaf(f, rect(0, L, k * storey - .05, k * storey + .05, .03), '#17393a', sheen); for (const u of [.12, L - .12]) m.leaf(f, rect(u - .1, u + .1, low, H, .05), tones.white, matt); }
    if (kind === 'tip') { m.leaf(f, rect(L * .27, L * .73, low + 1.2, H - 4, .05), tones.strip, matt); for (let k = base + 5; k < top - 2; k += 6) m.leaf(f, rect(L * .25, L * .75, k * storey + .2, k * storey + .75, .1), tones.white, matt); }
    // 창: 종류마다 줄의 자리와 크기가 다르다.
    const columns = kind === 'side' ? (L > 2.2 ? [[L / 2, .8, 1.2]] : []) : kind === 'recess' ? (L > 2.5 ? [[L / 2, .9, 1.2]] : []) : kind === 'tip' ? [[L * .38, .75, 1.35], [L * .6, .75, 1.35]] : kind === 'punched' ? Array.from({ length: Math.max(1, Math.floor(L / 2.5)) }, (_, k, r) => [L * (k + .5) / Math.max(1, Math.floor(L / 2.5)), k % 2 ? 1.1 : 1.75, 1.55]) : Array.from({ length: Math.max(1, Math.floor(L / 3.1)) }, (_, k) => [L * (k + .5) / Math.max(1, Math.floor(L / 3.1)), 1.35, 1.45]);
    for (const [c, w, h] of columns) for (let k = 1; k < top - 1; k++) {
      if (kind !== 'tip' && (k === 33 || k === 20)) continue; // 대피층과 설비층
      const y = k * storey + .9, seed = (k * 7 + i * 13 + Math.round(c * 5)) % 11;
      m.leaf(f, rect(c - w / 2 - .09, c + w / 2 + .09, y - .09, y + h + .09, .07), kind === 'green' ? '#9fabaf' : '#42484c', matt); m.leaf(f, rect(c - w / 2, c + w / 2, y, y + h, .1), tones.glass[seed % 4], seed === 3 ? { ...pane, glow: -1.2 } : pane);
    }
    // 꼭대기의 기울어 올라간 초록 유리막. 바깥 끝이 높다.
    if (veiled(kind)) {
      const rise = ([x, z]) => 3 + Math.max(0, Math.hypot(x, z) - 9) * .55, s0 = p === a ? rise(a) : rise(b), s1 = p === a ? rise(b) : rise(a);
      m.leaf(f, [[0, H, 0], [L, H, 0], [L, H + s1, 0], [0, H + s0, 0]], '#2f655b', { rough: .2, metal: .35 }); for (let u = 0; u <= L; u += L / Math.max(1, Math.round(L / 1.6))) m.leaf(f, rect(u - .05, u + .05, H, H + s0 + (s1 - s0) * u / L, .06), '#87a39b', matt);
      for (const t of [.33, .66, 1]) m.leaf(f, [[0, H + s0 * t - .12, .07], [L, H + s1 * t - .12, .07], [L, H + s1 * t, .07], [0, H + s0 * t, .07]], '#87a39b', matt);
    }
  }
  m.floor(plan, H, core);
  // 그늘을 만드는 속심(벽이 한 겹이다).
  const inner = plan.map(([x, z]) => [x * .97, z * .97]);
  for (let i = 0; i < n; i++) { const [a, b] = [inner[i], inner[(i + 1) % n]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > .3) m.poly([[a[0], -2, a[1]], [b[0], -2, b[1]], [b[0], H - .2, b[1]], [a[0], H - .2, a[1]]], core, [(b[1] - a[1]) / L * sign, 0, -(b[0] - a[0]) / L * sign]); }
  crown(H);
  return m.build('SKY-L65 ' + key);

  /** 옥상: 태양광판이 둘러싼 가운데 탑과 위로 벌어진 헬기장. */
  function crown(y) {
    const yaw = .52, c = Math.cos(yaw), s = Math.sin(yaw), P = (u, h, v) => m.place([u * c + v * s + .6, h, -u * s + v * c + 3]), ring = (w, d, h) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => P(u, h, v));
    const wall = (lo, hi, color) => m.parts.flat([0, 1, 2, 3].flatMap(i => { const j = (i + 1) % 4; return [...lo[i], ...hi[i], ...hi[j], ...lo[i], ...hi[j], ...lo[j]]; }), color, matt), lid = (r, color, finish = matt) => m.parts.flat([0, 2, 1, 0, 3, 2].flatMap(i => r[i]), color, finish);
    wall(ring(8.2, 11, y), ring(8.2, 11, y + 12), '#6f7478'); wall(ring(8.2, 11, y + 12), ring(10.6, 13, y + 13.6), '#9aa0a3'); wall(ring(10.6, 13, y + 13.6), ring(10.6, 13, y + 14.2), '#d7dadb'); lid(ring(10.6, 13, y + 14.2), '#33414d', { rough: .25, metal: .4 }); lid(ring(6.2, 6.2, y + 14.35), '#e5e6e4');
    if (!m.fine) return;
    const dot = []; for (let k = 0; k < 28; k++) { const a = k * Math.PI / 14, b = (k + 1) * Math.PI / 14, q = (r, t) => P(Math.cos(t) * r, y + 14.45, Math.sin(t) * r); dot.push(...q(4.6, a), ...q(5, b), ...q(5, a), ...q(4.6, a), ...q(4.6, b), ...q(5, b)); }
    m.parts.flat(dot, '#9aa1a3', matt); for (const [u0, u1, v0, v1] of [[-1.9, -1.2, -2.4, 2.4], [1.2, 1.9, -2.4, 2.4], [-1.2, 1.2, -.35, .35]]) m.parts.flat([[u0, v0], [u1, v1], [u1, v0], [u0, v0], [u0, v1], [u1, v1]].flatMap(([u, v]) => P(u, y + 14.45, v)), '#9aa1a3', matt);
    for (let k = -3; k <= 3; k++) m.parts.bar(P(-10.4, y + 14.28, k * 3.6), P(10.4, y + 14.28, k * 3.6), .06, '#8d979d', { sides: 4 });
  }
}
