// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 현대 건물에 되풀이되는 부위: 유리 커튼월, 금속 패널 벽, 가로 차양, 평지붕과 난간, 실외기.
import { seeded } from '../../mesh-utils.js';

const metal = { rough: .42, metal: .45 };
const rect = (u0, u1, y0, y1, w) => [[u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w]];
const steps = (a, b, size) => { const n = Math.max(1, Math.round((b - a) / size)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };

/** 밤에 불이 켜진 방의 비율. window와 glass는 일반 건물의 벽(../facade-skin.js의 roomNight·curtainNight)과 같고, quiet는 밤에 비는 건물이다. */
export const nightRooms = { window: .48, glass: .4, quiet: .06 };
/** 방 하나의 불빛. roll은 0~1의 제비이고, 켜진 방의 밝기는 네 단계다. 꺼진 방은 꺼진 유리의 값을 그대로 쓴다. */
export function roomGlow(rooms, roll, dark = -.12) {
  const share = nightRooms[rooms]; if (roll >= share) return dark;
  if (rooms === 'quiet') return -.9;
  const step = Math.floor(roll / share * 4) / 3;
  return -Math.round((rooms === 'glass' ? .42 * (.6 + .28 * step) : .53 * (.35 + .75 * step)) * 1000) / 1000;
}

// 판유리는 한 장씩 조금 다르게 서 있어 비치는 하늘이 칸마다 다르다.
const warp = (u0, u1, y0, y1, w, by, rand) => { const a = (rand() - .5) * by, b = (rand() - .5) * by; return [[u0, y0, w + a + b], [u1, y0, w - a + b], [u1, y1, w - a - b], [u0, y1, w + a - b]]; };
/** 유리 칸마다 색이 조금씩 다르고 세로·가로 틀이 그 앞에 선다. tones = 유리색 목록, bay·row = 칸의 폭과 높이. blank(u, y)가 참이면 그 칸은 비운다. rooms(nightRooms의 이름)를 적으면 폭 3.6 m, 높이 한 층의 방마다 함께 켜고 끄며, night는 방마다 뽑는 제비다. backed이면 틀을 유리 앞의 띠 대신 유리 뒤의 판 한 장으로 그린다. */
export function curtain(m, f, u0, u1, y0, y1, w, { bay = 1.5, row = 2.2, tones, frame = '#a9b8b4', line = .07, proud = .06, seed = 1, finish = { rough: .14, metal: .28, glow: -.12 }, lit = 0, blind = 0, warped = 0, floor = 0, slab = '#a9c9c3', rooms, night, backed = false }) {
  const rand = seeded(Math.abs(Math.round(seed * 97)) + 3), us = steps(u0, u1, m.fine ? bay : bay * 6), ys = steps(y0, y1, m.fine ? row : row * 3);
  const across = Math.max(1, Math.round(3.6 / (us[1] - us[0]))), up = Math.max(1, Math.round(3.4 / (ys[1] - ys[0]))), rolls = [];
  const shine = (i, j) => {
    const roll = rand(), row = Math.floor((j - 1) / up);
    if (!rooms) return roll < lit ? { ...finish, glow: -.9 } : finish;
    if ((i - 1) % across === 0 && (j - 1) % up === 0) rolls[row] = night ? night() : roll;
    return { ...finish, glow: roomGlow(rooms, rolls[row], finish.glow ?? 0) };
  };
  if (backed && m.fine) {
    const edge = line / 2; m.leaf(f, rect(u0, u1, y0, y1, w), frame, metal);
    for (let i = 1; i < us.length; i++) for (let j = 1; j < ys.length; j++) {
      rand(); rand(); rand(); // 틀을 따로 그릴 때와 유리색이 같게 제비를 맞춘다.
      m.leaf(f, rect(us[i - 1] + edge, us[i] - edge, ys[j - 1] + edge, ys[j] - edge, w + .02), tones[Math.floor(rand() * tones.length)], shine(i, j));
    }
    return;
  }
  for (let i = 1; i < us.length; i++) for (let j = 1; j < ys.length; j++) m.leaf(f, warp(us[i - 1], us[i], ys[j - 1], ys[j], w, m.fine ? warped : 0, rand), rand() < blind ? ['#94bfb8', '#8bb7b0', '#9fc6bf'][Math.floor(rand() * 3)] : tones[Math.floor(rand() * tones.length)], shine(i, j));
  if (!m.fine) return;
  // 유리 뒤로 비치는 층 바닥: floor m마다 밝은 띠.
  if (floor) for (let y = y0 + floor; y < y1 - .3; y += floor) m.leaf(f, rect(u0, u1, y - .13, y + .13, w + .02), slab, { rough: .3, metal: .2 });
  for (const u of us) m.leaf(f, rect(u - line / 2, u + line / 2, y0, y1, w + proud), frame, metal);
  for (const y of ys) m.leaf(f, rect(u0, u1, y - line / 2, y + line / 2, w + proud + .01), frame, metal);
}

/** 금속 패널 벽: 판 한 장 위에 이음매 선. */
export function cladding(m, f, u0, u1, y0, y1, w, { color, seam = '#8d9397', bay = 1.6, row = 5.5, finish = { rough: .45, metal: .12 }, line = .05, vary = .03, seed = 5 }) {
  const us = steps(u0, u1, bay), ys = steps(y0, y1, row), rand = seeded(seed);
  if (!m.fine) { m.leaf(f, rect(u0, u1, y0, y1, w), color, finish); return; }
  const tone = k => '#' + [1, 3, 5].map(at => Math.max(0, Math.min(255, Math.round(parseInt(color.slice(at, at + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
  const shades = [1 - vary, 1 - vary / 2, 1, 1 + vary / 2, 1 + vary].map(tone);
  for (let j = 1; j < ys.length; j++) for (let i = 1; i < us.length; i += 2) m.leaf(f, rect(us[i - 1], us[Math.min(i + 1, us.length - 1)], ys[j - 1], ys[j], w), shades[Math.floor(rand() * 5)], finish);
  for (const u of us.slice(1, -1)) m.leaf(f, rect(u - line / 2, u + line / 2, y0, y1, w + .012), seam, { rough: .7 });
  for (const y of ys.slice(1, -1)) m.leaf(f, rect(u0, u1, y - line / 2, y + line / 2, w + .014), seam, { rough: .7 });
}

/** 벽면에 붙은 가로 날. */
export function blades(m, f, u0, u1, ys, w0, w1, color, thick = .12, finish = metal) {
  for (const y of ys) {
    m.leaf(f, rect(u0, u1, y - thick / 2, y + thick / 2, w1), color, finish);
    if (m.fine) { deck(m, f, u0, u1, y + thick / 2, w0, w1, color, finish); deck(m, f, u0, u1, y - thick / 2, w0, w1, color, finish, -1); }
  }
}

/** 금속 난간: 기둥과 가로대 셋. a와 b는 모형 좌표 [x, y, z]. */
export function railing(m, a, b, height = 1.1, color = '#c5caca', pitch = 1.6) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = m.fine ? Math.max(1, Math.round(L / pitch)) : 1, at = (t, h) => m.place([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h, a[2] + (b[2] - a[2]) * t]);
  for (const h of m.fine ? [.2, .48, .76, height] : [height]) m.parts.bar(at(0, h), at(1, h), h === height ? .045 : .025, color, { sides: 4, ...metal });
  if (m.fine) for (let i = 0; i <= n; i++) m.parts.bar(at(i / n, 0), at(i / n, height), .035, color, { sides: 4, ...metal });
}

/** 벽면 좌표의 수평 판. side가 -1이면 아래를 본다. */
export function deck(m, f, u0, u1, y, w0, w1, color, finish = { rough: .85 }, side = 1) {
  const p = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(([u, w]) => m.place(m.on(f, u, y, w)));
  const tri = side > 0 ? [p[0], p[2], p[1], p[0], p[3], p[2]] : [p[0], p[1], p[2], p[0], p[2], p[3]], [a, b, c] = tri, up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  m.parts.flat((up * side > 0 ? tri : tri.map((_, i) => tri[i - i % 3 + [0, 2, 1][i % 3]])).flat(), color, finish);
}

/** 부품 재질의 상자: 앞, 양옆, 위. x0~x1, z0~z1은 모형 좌표다. */
export function crate(m, x0, x1, y0, y1, z0, z1, color, finish = metal, top = color) {
  for (const [ox, oz, nx, nz, u0, u1] of [[0, z1, 0, 1, x0, x1], [0, z0, 0, -1, -x1, -x0], [x1, 0, 1, 0, -z1, -z0], [x0, 0, -1, 0, z0, z1]]) m.leaf({ ox, oz, nx, nz, tx: nz, tz: -nx }, rect(u0, u1, y0, y1, 0), color, finish);
  const f = { ox: 0, oz: 0, nx: 0, nz: 1, tx: 1, tz: 0 };
  if (top) deck(m, f, x0, x1, y1, z0, z1, top, { rough: .85 });
}

/** 둘러친 난간벽: 바깥은 이미 있고 안쪽과 윗면만 그린다. */
export function parapet(m, x0, x1, z0, z1, y0, y1, thick, color, finish = metal) {
  crate(m, x0, x1, y0, y1, z1 - thick, z1, color, finish); crate(m, x0, x1, y0, y1, z0, z0 + thick, color, finish);
  crate(m, x0, x0 + thick, y0, y1, z0 + thick, z1 - thick, color, finish); crate(m, x1 - thick, x1, y0, y1, z0 + thick, z1 - thick, color, finish);
}

/** 옥상 실외기: 상자와 위의 둥근 날개 자리. */
export function chillers(m, x0, x1, z0, z1, y, h, pitch = 2.6) {
  crate(m, x0, x1, y, y + h, z0, z1, '#9ba2a3', { rough: .6, metal: .3 }, '#8b9294');
  if (!m.fine) return;
  const along = x1 - x0 > z1 - z0, length = along ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(length / pitch)), r = Math.min(pitch, along ? z1 - z0 : x1 - x0) * .4;
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n, cx = along ? x0 + length * t : (x0 + x1) / 2, cz = along ? (z0 + z1) / 2 : z0 + length * t, p = [];
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, b = (k + 1) * Math.PI / 5; p.push(...m.place([cx, y + h + .06, cz]), ...m.place([cx + Math.cos(b) * r, y + h + .06, cz + Math.sin(b) * r]), ...m.place([cx + Math.cos(a) * r, y + h + .06, cz + Math.sin(a) * r])); }
    m.parts.flat(p, '#33393b', { rough: .7, metal: .3 });
  }
}

/** 네모 창을 낸 돌벽 한 면. windows = [u0, u1, y0, y1] 목록. 벽에서 depth만큼 들어간 유리와 틀을 끼운다. 밤에는 창 하나가 한 방이고, 유리벽(rooms: 'glass')은 창 세 칸이 한 방이다. */
export function pierced(m, f, u0, u1, y0, y1, w, windows, finish, { depth = .28, tones = ['#4f626b', '#44565f', '#5a6e77'], frame = '#3a4246', bay = 1.3, row = 1.5, rooms = 'window', backed, seed = 1, joints } = {}) {
  const inside = windows.filter(([a, b, c, d]) => b > u0 && a < u1 && d > y0 && c < y1);
  m.plate(f, rect(u0, u1, y0, y1, 0).map(([u, y]) => [u, y]), m.fine ? inside.map(([a, b, c, d]) => [[a, c], [b, c], [b, d], [a, d]]) : [], w, finish, { depth: m.fine ? depth : 0, eaves: y1 });
  if (joints && m.fine) seams(m, f, u0, u1, y0, y1, w + .012, inside, joints);
  // 창의 색을 고르는 제비는 옆 창과 위층에서 되풀이되므로 불빛은 층마다 따로 뽑는다.
  const draw = seeded(Math.abs(Math.round(seed * 7919)) + 11); let held;
  const night = rooms === 'glass' ? i => { if (i % 3 === 0) held = draw(); return () => held; } : () => draw;
  inside.forEach(([a, b, c, d], i) => curtain(m, f, a, b, c, d, m.fine ? w - depth : w + .04, { bay, row, tones, frame, seed: seed + i * 3, rooms, night: night(i), backed, line: .07, proud: .04 }));
}

/** 큰 판을 붙인 벽의 줄눈: 창을 비켜 곧게 이어지는 가로세로 선. */
export function seams(m, f, u0, u1, y0, y1, w, windows = [], { bay = 1.2, row = .9, color = '#a9a8a4', line = .022 } = {}) {
  const gaps = (from, to, cuts) => { let at = from; const out = []; for (const [a, b] of cuts.sort((p, q) => p[0] - q[0])) { if (a > at) out.push([at, Math.min(a, to)]); at = Math.max(at, b); } if (at < to) out.push([at, to]); return out; };
  for (const u of steps(u0, u1, bay).slice(1, -1)) for (const [a, b] of gaps(y0, y1, windows.filter(([p, q]) => p < u && q > u).map(([, , c, d]) => [c, d]))) m.leaf(f, rect(u - line / 2, u + line / 2, a, b, w), color, { rough: .85 });
  for (const y of steps(y0, y1, row).slice(1, -1)) for (const [a, b] of gaps(u0, u1, windows.filter(([, , c, d]) => c < y && d > y).map(([p, q]) => [p, q]))) m.leaf(f, rect(a, b, y - line / 2, y + line / 2, w), color, { rough: .85 });
}
