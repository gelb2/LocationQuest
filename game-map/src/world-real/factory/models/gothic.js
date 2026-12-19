// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 고딕 석조의 부위: 뾰족 아치, 쇠시리 창틀, 나눔 살과 장식창, 스테인드글라스, 아치 띠, 총안 난간, 부벽.
import { seeded } from '../../mesh-utils.js';
import { clip } from './mason.js';

/** 반폭 h, 올림 rise인 뾰족 아치. out을 주면 같은 중심에서 그만큼 바깥으로 벌린 아치다. 왼쪽 시작점에서 꼭대기를 지나 오른쪽 시작점까지. */
export function arc(u, h, spring, rise, steps = 6, out = 0) {
  const r = (h * h + rise * rise) / (2 * h), R = r + out, end = Math.acos(Math.max(-1, Math.min(1, (h - r) / R))), half = [];
  for (let i = 0; i <= steps; i++) { const a = Math.PI + (end - Math.PI) * i / steps; half.push([u - h + r + R * Math.cos(a), spring + R * Math.sin(a)]); }
  return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [2 * u - x, y])];
}
/** 바닥 y0에서 시작하는 아치 개구부의 길(열린 길). */
export const opening = (u, h, y0, spring, rise, steps, out = 0) => [[u - h - out, y0], ...arc(u, h, spring, rise, steps, out), [u + h + out, y0]];
export const circle = (u, y, r, n, turn = 0) => Array.from({ length: n }, (_, i) => [u + r * Math.cos(turn + i * 2 * Math.PI / n), y + r * Math.sin(turn + i * 2 * Math.PI / n)]);
/** 네잎 무늬 구멍. r은 바깥 반지름. */
export function quatrefoil(u, y, r, steps = 3, lobes = 4, turn = 0) {
  const out = [], d = r * .52, k = r * .48;
  for (let l = 0; l < lobes; l++) { const m = turn + l * 2 * Math.PI / lobes; for (let i = 0; i <= steps; i++) { const a = m - 1.75 + 3.5 * i / steps; out.push([u + d * Math.cos(m) + k * Math.cos(a), y + d * Math.sin(m) + k * Math.sin(a)]); } }
  return out;
}

const glassTones = {
  // 정면 사진(94aa6732, c0fd2c82)에서 읽은 색 묶음.
  tower: ['#5f8a8c', '#7fa39a', '#3d6a7c', '#a9a35c', '#8fae98', '#49566a', '#9c6b4a', '#6a8f72', '#b8bfa0', '#2f5670'],
  sea: ['#2f7fa3', '#3f93ad', '#57a9b5', '#2a6488', '#6fb3ae', '#3a78a8', '#86b8a4', '#31708f'],
  field: ['#5f8f4e', '#86a24c', '#b9a545', '#a6573d', '#3f7f6a', '#c07a44', '#2f6f86', '#7c9c5a'],
  aisle: ['#2e6f9e', '#b33f36', '#c9b23f', '#3f8f63', '#2a4f86', '#8fb04a', '#4f9fb0', '#7d3550', '#d8cf9a'],
  flower: ['#4c5f46', '#8a8a48', '#5d6f58', '#b0a455', '#3c4f46'],
};

/** 낮에 밖에서 보는 색유리는 하늘이 비쳐 바랜다: 사진에서 읽은 만큼 회청색으로 당긴다. */
const pale = { tower: .62, sea: .5, field: .55, aisle: .58, flower: .35 }, haze = [0x66, 0x77, 0x7e];
for (const [name, list] of Object.entries(glassTones)) glassTones[name] = list.map(hex => '#' + [1, 3, 5].map((at, i) => Math.round(parseInt(hex.slice(at, at + 2), 16) * (1 - pale[name]) + haze[i] * pale[name]).toString(16).padStart(2, '0')).join(''));
glassTones.shade = glassTones.aisle.map(hex => '#' + [1, 3, 5].map(at => Math.round(parseInt(hex.slice(at, at + 2), 16) * .42).toString(16).padStart(2, '0')).join(''));

/** 아치 개구부를 채우는 스테인드글라스. 세로 살 columns칸, 가로 살의 높이 rows, 칸 하나는 split = [가로, 세로]장의 색유리다. */
export function stained(m, f, path, w, columns, rows, { tones = 'tower', split = [1, 2], seed = 7, pick } = {}) {
  const rand = seeded(seed), finish = { rough: .16, metal: .3, glow: 1.5 }, set = glassTones[tones];
  // 길은 왼쪽 아래에서 꼭대기를 지나 오른쪽 아래로 가는 시계 방향이라 뒤집어 반시계로 자른다.
  const ring = path.toReversed();
  for (let c = 1; c < columns.length; c++) for (let r = 1; r < rows.length; r++) {
    const [nx, ny] = m.fine ? split : [1, 1];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = columns[c - 1] + (columns[c] - columns[c - 1]) * i / nx, b = columns[c - 1] + (columns[c] - columns[c - 1]) * (i + 1) / nx;
      const p = rows[r - 1] + (rows[r] - rows[r - 1]) * j / ny, q = rows[r - 1] + (rows[r] - rows[r - 1]) * (j + 1) / ny;
      const cell = clip([[a, p], [b, p], [b, q], [a, q]], ring), from = pick ? glassTones[pick((a + b) / 2, (p + q) / 2)] ?? set : set;
      const tone = from[Math.floor(rand() * from.length)];
      if (cell.length > 2) m.leaf(f, cell.map(([u, y]) => [u, y, w]), tone, finish);
    }
  }
}

/** 벽의 뚫린 자리에 끼우는 창틀: 벽면에서 안으로 접혀 들어가는 쇠시리 여러 겹. steps = [[바깥 벌림, 깊이], ...] 바깥부터. */
export function jambs(m, f, { u, h, y0, spring, rise, n = 6 }, steps, finish) {
  const paths = steps.map(([out]) => opening(u, h, y0, spring, rise, n, out));
  for (let i = 1; i < steps.length; i++) m.band(f, paths[i - 1], steps[i - 1][1], paths[i], steps[i][1], finish, { shade: 1 - .06 * i });
  return paths;
}

/** 장식창의 돌판: 위는 큰 아치, 아래는 작은 쌍 아치 heads개로 파인 테두리, 그 사이에 네잎 구멍. */
export function tracery(m, f, u, h, spring, rise, { lights = 2, y, finish, w, depth = .16, foil = .34, foilY, n = 6, extra = [], top }) {
  const cell = 2 * h / lights, foot = y ?? spring, gap = cell * .12, lh = cell / 2 - gap;
  const under = [];
  for (let i = lights - 1; i >= 0; i--) { const c = u - h + cell * (i + .5); under.push(...arc(c, lh, foot, lh * 1.25, m.fine ? 4 : 2).toReversed()); }
  const outline = [...(top ?? arc(u, h, spring, rise, n)), ...(foot < (top ? top[0][1] : spring) - .01 ? [[u + h, foot]] : []), ...under, ...(foot < (top ? top[0][1] : spring) - .01 ? [[u - h, foot]] : [])];
  // 빛 칸마다 머리 위에 작은 세잎 구멍을 뚫는다.
  const holes = m.fine ? [...(foil ? [quatrefoil(u, foilY ?? spring + rise * .42, foil, 2)] : []), ...extra] : [];
  m.plate(f, outline, holes, w, finish, { depth: m.fine ? depth : 0 });
}

/** 세로 살과 가로 살. 살은 유리 앞 w0에서 w1까지 나온다. */
export function mullions(m, f, us, y0, y1, ys, u0, u1, w0, w1, width, finish, height = width * .8) {
  for (const u of us) m.slab(f, u - width / 2, u + width / 2, y0, y1, w0, w1, finish, m.fine ? 'flr' : 'f');
  for (const y of ys) m.slab(f, u0, u1, y - height / 2, y + height / 2, w0, w1 - .03, finish, m.fine ? 'ftu' : 'f');
}

/** 처마 아래 작은 반원 아치가 이어지는 띠. */
export function arcade(m, f, u0, u1, yTop, drop, pitch, w0, w1, finish) {
  if (!m.fine) { m.slab(f, u0, u1, yTop - drop, yTop, w0, w1, finish, 'f'); return; }
  const count = Math.max(1, Math.round((u1 - u0) / pitch)), step = (u1 - u0) / count, r = step * .36, outline = [[u0, yTop], [u1, yTop], [u1, yTop - drop]];
  for (let i = count - 1; i >= 0; i--) { const c = u0 + step * (i + .5), y = yTop - drop; const bits = 6; outline.push(...Array.from({ length: bits }, (_, k) => { const t = Math.PI * k / (bits - 1); return [c + r * Math.cos(t), y + r * Math.sin(t) * 1.15]; })); }
  outline.push([u0, yTop - drop]);
  m.plate(f, outline, [], w1, finish, { rim: w1 - w0 });
}

/** 벽면에 붙은 얕은 작은 첨탑: 기둥과 앞면의 뿔, 모서리 돌기, 꼭대기. */
export function applied(m, f, u, half, y0, y1, tip, w0, w1, finish) {
  m.slab(f, u - half, u + half, y0, y1, w0, w1, finish, 'flr');
  const g = half * 1.12, top = [u, tip, w0 + (w1 - w0) * .25];
  // 작은 박공 받침 위의 뿔.
  m.sheet(f, [[u - g, y1, w1 + .04], [u + g, y1, w1 + .04], [u, y1 + half * 1.9, w1 + .04]], finish, [0, .1, 1], { eaves: y1 + half * 2 });
  m.sheet(f, [[u - half, y1, w1], [u + half, y1, w1], top], finish, [0, .2, 1], { eaves: tip });
  m.sheet(f, [[u - half, y1, w0], [u - half, y1, w1], top], finish, [-1, .2, 0]);
  m.sheet(f, [[u + half, y1, w0], [u + half, y1, w1], top], finish, [1, .2, 0]);
  if (!m.fine) return;
  const s = half * .3;
  for (const side of [-1, 1]) for (const t of [.3, .55, .78]) {
    const cu = u + side * half * (1 - t), cy = y1 + (tip - y1) * t, cw = w1 + (top[2] - w1) * t;
    m.sheet(f, [[cu - side * s * .4, cy - s * .5, cw + .02], [cu + side * s, cy + s * .6, cw + .05], [cu - side * s * .5, cy + s * 1.1, cw + .02]], finish, [0, .1, 1]);
  }
  m.slab(f, u - s * .8, u + s * .8, tip - s * .6, tip + s * 1.2, w0, w0 + (w1 - w0) * .6, finish, 'flr');
}

/** 기둥 면 꼭대기의 얕은 장식: 뾰족 머리 두 개로 파인 띠. 사진의 기둥마다 줄띠 바로 아래에 있다. */
export function panelled(m, f, u0, u1, y1, w, finish) {
  if (!m.fine || u1 - u0 < .5) return;
  const count = Math.max(2, Math.round((u1 - u0) / .72)), cell = (u1 - u0) / count, h = cell / 2 - .1, foot = y1 - h * 1.5 - .5, under = [];
  for (let i = count - 1; i >= 0; i--) under.push(...arc(u0 + cell * (i + .5), h, foot + .22, h * 1.35, 2).toReversed());
  m.plate(f, [[u0, y1], [u1, y1], [u1, foot], ...under, [u0, foot]], [], w + .07, finish, { rim: .07, eaves: y1 + .4 });
}
