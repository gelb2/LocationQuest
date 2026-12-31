// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#사랑의교회-서초-예배당과-종탑)
// 사랑의교회 서초 예배당(2013): 14층 남쪽 탑과 8층 북쪽 탑이 둥글게 파인 유리벽 하나로 이어지고, 가운데는 마당 위에 뜬 다리다. 북쪽 탑 앞에 벽돌 종탑이 따로 선다.
// 원점은 대조표 윤곽의 가운데, 동쪽(반포대로)이 +z, 북쪽이 +x다. 평면은 윤곽에서, 높이는 설계자의 단면도에서 읽고 동쪽 사진과 하늘 사진에서 함께 푼 카메라로 확인했다. 높이 0은 마당 바닥이다.
import { Mason, face } from '../mason.js';
import { strokesOf } from '../letters.js';
import { spun, turned } from './round-parts.js';

const lerp = (a, b, t) => a + (b - a) * t, S = [-1, 1], low = -4.5, back = -17.6;
/** 층의 높이. 남쪽 탑 열네 층, 북쪽 탑 여덟 층. */
const FS = [5.4, 13.3, 20, 25.8, 31.3, 36.8, 42.1, 48.2, 52.1, 56.1, 60.4, 64.3], FN = [4.6, 6.9, 13.6, 20.3, 26.4, 31.9, 36.6], topS = 71.6, topN = 48, midN = 29;
/** 마당 쪽으로 파인 벽의 꼭대기 선. 앞 모서리에서 다리 쪽으로 [x, z]. */
const BITE_S = [[-23.2, 16.1], [-25.6, 14.9], [-28.1, 13.1], [-30.3, 11], [-32.2, 8.6], [-33.7, 5.9], [-34.7, 3], [-35, .4], [-34.7, -1.8], [-33.6, -3.9], [-32, -5.7], [-30, -7.5], [-27.8, -9.4], [-25.2, -11], [-22.6, -12]];
const BITE_N = [[42.9, 6], [43.8, 3.8], [44.3, 1.6], [44.3, -.6], [43.7, -2.7], [42.7, -4.7], [41.3, -6.4], [39.4, -8.1], [37.2, -9.6]], KNEE_N = [[39.7, 6], [40.6, 3.8], [41.1, 1.6], [41.1, -.6], [40.5, -2.8], [39, -5.2], [36.6, -7.9], [33.4, -10.3], [29.4, -12]], FOOT_N = [[35.9, 6], [36.8, 3.8], [37.3, 1.6], [37.3, -.6], [36.4, -3], [34.6, -5.8], [31.6, -8.7], [28.3, -10.9], [25, -12]];
/** 바깥 벽: 앞면 끝에서 모퉁이와 끝면을 돌아 뒤 모서리까지. */
const RIM_S = [[-63.5, 17.6], [-66.8, 17.4], [-69.6, 16.4], [-71.7, 14.5], [-73, 12], [-73.6, 8.9], [-73.2, -11.5], [-72.4, -14.4], [-70.3, -16.7], [-67.2, back]], RIM_N = [[63, 6], [66.6, 5.7], [69.6, 4.4], [71.8, 2.2], [73.1, -.8], [73.6, -4], [73.3, -12], [72.4, -15.2], [69.5, back]];
/** 옥상 정원을 두른 앞 유리벽의 윗선. [앞면의 x 또는 바깥 벽의 차례, 높이] */
const SCOOP_S = [[-43.9, topS], [-45.2, 70.4], [-46.8, 69.2], [-48.6, 68.2], [-50.6, 67.3], [-53.4, 66.5], [-57, 65.9], [-60.5, 65.6], [-63.5, 65.4]], SCOOP_N = [[49.6, 46.4], [51.2, 44.8], [53.3, 43.5], [56, 42.4], [59.2, 41.6], [63, 41.3]];
const TURN_S = [65.4, 65.4, 65.4, 65.4, 65.4, 65.4], TURN_N = [41.3, 41.7, 42.6, 44, 45.7];
/** 정원 뒤의 휘어진 유리벽. 앞 꼭지에서 끝면까지. */
const COVE_S = [[-43.9, 16.9], [-45, 13.6], [-46.8, 10.4], [-49.4, 7.2], [-52.8, 4.4], [-56.8, 1.9], [-61.5, -.1], [-67, -1.6], [-73.5, -2.4]], COVE_N = [[49.6, 6], [50.4, 3.8], [52, 1.8], [54.6, -.2], [58, -1.8], [62.2, -2.8], [67.4, -3.3], [73.6, -4]];
/** 다리 윗선과 밑면의 아치. [x, y] */
const DECK = [[-15.6, 31.4], [-13.6, 30.4], [-10.6, 29.4], [-6.4, 28.4], [-1.4, 27.6], [4, 27.3], [10, 27.5], [16, 28.1], [21.4, 29], [26, 30.2], [29.4, 31.4]], VAULT = [[-12, 5], [-10, 7.6], [-6.4, 9.6], [-1.4, 10.8], [4, 11.2], [10, 11], [16, 10.1], [21, 8.4], [24, 6.4], [25.4, 4.6]];
/** 가로 살이 덮은 자리의 경계. [높이, 앞면의 x] */
const LOUVER_S = [[9.6, -30], [10.6, -26.5], [12.4, -23], [15.3, -20.7], [20, -20.1], [25.1, -20.4], [29.1, -21.8], [34.4, -23.2], [38.3, -24], [42.8, -24.8], [44.4, -26], [46.1, -27.6], [47.2, -31], [48.4, -37], [49.2, -43], [50.2, -52], [51.2, -58], [53, -63.4]], LOUVER_N = [[7.8, 52.9], [8.6, 51.2], [10.5, 49], [12.5, 47.4], [14.8, 46.7], [18.2, 46.5], [21, 47], [25.7, 47.5], [29.6, 48.3], [33.3, 49], [35.2, 49.7], [37.2, 50.7], [38.2, 52.5]];
const read = (list, v) => { let i = 1; while (i < list.length - 1 && list[i][0] < v) i++; const [a, b] = [list[i - 1], list[i]]; return lerp(a[1], b[1], Math.min(1, Math.max(0, (v - a[0]) / (b[0] - a[0] || 1)))); };
const edgeS = y => -23.2 + .172 * (72 - y), edgeN = y => 42.9 - .157 * (49.8 - y), frontS = x => 17.6 - Math.max(0, x + 63.5) * .0372;
const TEAL = ['#3c6474', '#345967', '#456f7e', '#2f5262', '#4f7b88'], DEEP = '#2a4857', white = '#ddd8cd', bronze = '#c2aa8c';
const shine = { rough: .2, metal: .4, glow: .05 }, matte = { rough: .8, metal: 0 }, steel = { rough: .5, metal: .35 };

export function sarangChurch(lib, options) {
  const m = new Mason(lib, options), { fine } = m, W = face(0, 0, 0, 1);
  let seed = 7; const pick = list => list[(seed = (seed * 16807) % 2147483647) % list.length];
  /** 모형 좌표의 볼록 다각형 한 장. hint 쪽이 앞이다. */
  const pane = (points, color, finish, hint) => {
    const [a, b, c] = points, last = points.at(-1), u = b.map((v, i) => v - a[i]), w = (points.length > 3 ? c : last).map((v, i) => v - a[i]);
    const turn = (u[1] * w[2] - u[2] * w[1]) * hint[0] + (u[2] * w[0] - u[0] * w[2]) * hint[1] + (u[0] * w[1] - u[1] * w[0]) * hint[2] > 0, p = (turn ? points : points.toReversed()).map(q => m.place(q)), tri = [];
    for (let i = 2; i < p.length; i++) tri.push(...p[0], ...p[i - 1], ...p[i]); m.parts.flat(tri, color, finish);
  };
  const out = ([x0, z0], [x1, z1], sign) => { const L = Math.hypot(x1 - x0, z1 - z0) || 1; return [(z1 - z0) / L * sign, 0, -(x1 - x0) / L * sign]; };
  /** 길(평면의 점들)을 따라 y0에서 y1까지 선 벽. sign은 바깥이 길의 어느 쪽인지, y는 수이거나 점마다의 높이다. */
  const strip = (path, y0, y1, color, finish, sign, w = 0) => { for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], h = out(a, b, sign), A = [a[0] + h[0] * w, a[1] + h[2] * w], B = [b[0] + h[0] * w, b[1] + h[2] * w], at = (v, k) => typeof v === 'number' ? v : v[k]; pane([[A[0], at(y0, i - 1), A[1]], [B[0], at(y0, i), B[1]], [B[0], at(y1, i), B[1]], [A[0], at(y1, i - 1), A[1]]], typeof color === 'function' ? color() : color, finish, h); } };
  /** 길의 점마다 바깥으로 w만큼 민 길. */
  const push = (path, w, sign) => path.map((p, i) => { const a = out(path[Math.max(0, i - 1)], path[Math.max(0, i - 1) + 1], sign), b = out(path[Math.min(path.length - 2, i)], path[Math.min(path.length - 2, i) + 1], sign), x = a[0] + b[0], z = a[2] + b[2], L = Math.hypot(x, z) || 1, k = w / Math.max(.6, (a[0] * x + a[2] * z) / L); return [p[0] + x / L * k, p[1] + z / L * k]; });
  /** 길을 따라 벽 밖에 뜬 가로 막대. 앞과 위, 아래 면만 만든다. */
  const rail = (path, y, tall, sign, near, deep, color, finish = matte, sides = 'ftu') => {
    const a = push(path, near, sign), b = push(path, near + deep, sign);
    for (let i = 1; i < path.length; i++) { const h = out(path[i - 1], path[i], sign), [p, q, r, s] = [a[i - 1], a[i], b[i], b[i - 1]], [ya, yb] = typeof y === 'number' ? [y, y] : [y[i - 1], y[i]]; if (sides.includes('f')) pane([[s[0], ya, s[1]], [r[0], yb, r[1]], [r[0], yb + tall, r[1]], [s[0], ya + tall, s[1]]], color, finish, h); if (sides.includes('t')) pane([[p[0], ya + tall, p[1]], [q[0], yb + tall, q[1]], [r[0], yb + tall, r[1]], [s[0], ya + tall, s[1]]], color, finish, [0, 1, 0]); if (sides.includes('u')) pane([[p[0], ya, p[1]], [q[0], yb, q[1]], [r[0], yb, r[1]], [s[0], ya, s[1]]], color, finish, [0, -1, 0]); if (sides.includes('b')) pane([[p[0], ya, p[1]], [q[0], yb, q[1]], [q[0], yb + tall, q[1]], [p[0], ya + tall, p[1]]], color, finish, h.map(v => -v)); }
  };
  const thin = path => fine ? path : path.filter((_, i) => i % 3 === 0 || i === path.length - 1);
  const glass = () => pick(TEAL);

  outside(); bite(); bridge(); gardens(); roofs(); ground(); sign();
  return m.build('sarang-church');

  /** 앞면과 끝면: 층마다 흰 가로띠, 3.6m마다 흰 세로대, 그 위를 덮은 가로 살. */
  function outside() {
    const sides = [{ floors: FS, rim: RIM_S, edge: edgeS, s: -1, x0: -63.5, louver: LOUVER_S, z: frontS, top: topS }, { floors: FN, rim: RIM_N, edge: edgeN, s: 1, x0: 63, louver: LOUVER_N, z: () => 6, top: 49.8 }];
    for (const { floors, rim, edge, s, x0, louver, z, top } of sides) {
      const bay = -3.6 * s, end = y => edge(y), front = y => [[end(y), z(end(y))], [x0, z(x0)]], sign = -s, lines = [...floors, ...(s < 0 ? [68] : [41.8, topN])];
      const rows = lines.slice(1).map((y, i) => [lines[i], y]);
      for (const [a, b] of rows) {
        if (!fine) { pane([[end(a), a, z(end(a))], [x0, a, z(x0)], [x0, b, z(x0)], [end(b), b, z(end(b))]], TEAL[1], shine, [0, 0, 1]); continue; }
        const from = s < 0 ? -43.9 : 49.6, beside = s > 0 && a > 36; if (a >= (s < 0 ? 64 : 41)) { pane([[end(a), a, z(end(a))], [from, a, z(from)], [from, b, z(from)], [end(b), b, z(end(b))]], glass(), shine, [0, 0, 1]); continue; }
        // 층 하나를 아래 짙은 띠와 위의 창으로 나눈다.
        const cut = Math.min(b, a + .8); for (const [p, q, tone] of [[a, cut, () => DEEP], [cut, b, glass]]) { let x = beside ? from : x0; while ((end(q) - x - bay) * s < 0) { pane([[x, p, z(x)], [x + bay, p, z(x + bay)], [x + bay, q, z(x + bay)], [x, q, z(x)]], tone(), shine, [0, 0, 1]); x += bay; } pane([[x, p, z(x)], [end(p), p, z(end(p))], [end(q), q, z(end(q))], [x, q, z(x)]], tone(), shine, [0, 0, 1]); }
        if (!beside) { strip(rim, a, cut, DEEP, shine, sign); strip(rim, cut, b, glass, shine, sign); }
      }
      const crown = s < 0 ? [topS, 71.4] : [49.8, 49.8], peak = s < 0 ? -43.9 : 49.6, last = lines.at(-1); pane([[end(last), last, z(end(last))], [peak, last, z(peak)], [peak, crown[0], z(peak)], [end(crown[1]), crown[1], z(end(crown[1]))]], fine ? glass() : TEAL[1], shine, [0, 0, 1]);
      if (!fine) { const lo = louver[0][0], hi = louver.at(-1)[0]; for (let y = lo; y < hi; y += (hi - lo) / 4) { const t = y + (hi - lo) / 9, x = read(louver, y + 2); pane([[x, y, z(x) + .5], [x0, y, z(x0) + .5], [x0, t, z(x0) + .5], [x, t, z(x) + .5]], bronze, matte, [0, 0, 1]); } strip(rim.filter((_, i) => i % 2 === 0 || i > 6), floors[0], floors.at(-1), '#5f7071', matte, sign); continue; }
      for (const y of lines) rail(y <= floors.at(-1) ? [...front(y), ...rim.slice(1)] : [[end(y), z(end(y))], [peak, z(peak)]], y - .12, .24, sign, 0, .3, white, matte, 'ftu');
      // 세로대: 흰 것은 칸마다, 가는 것은 칸을 셋으로.
      const roof = x => { const at = s < 0 ? (x + 23.2) / -.172 + 72 : (x - 42.9) / .157 + 49.8, cap = (x - peak) * s < 0 ? crown[0] : s < 0 ? read(SCOOP_S.toReversed(), x) : read(SCOOP_N, x); return Math.min(cap, at); };
      for (let k = 0, x = x0; (edge(floors[0]) - x) * s < -.4; k++, x = x0 + bay * k / 3) { const w = k % 3 ? .04 : .09, d = k % 3 ? .06 : .16, y = roof(x); if (y > floors[0] + 1) pane([[x - w, floors[0], z(x) + d], [x + w, floors[0], z(x) + d], [x + w, y, z(x) + d], [x - w, y, z(x) + d]], k % 3 ? '#1c2d35' : white, matte, [0, 0, 1]); }
      const lean = [[edge(floors[0]), floors[0]], [edge(crown[1]), crown[1]]]; for (const [d0, d1] of [[0, .3 * s]]) pane([[lean[0][0] + d0, lean[0][1], z(lean[0][0]) + .2], [lean[0][0] + d1, lean[0][1], z(lean[0][0]) + .2], [lean[1][0] + d1, lean[1][1], z(lean[1][0]) + .2], [lean[1][0] + d0, lean[1][1], z(lean[1][0]) + .2]], white, matte, [0, 0, 1]);
      // 가로 살: 층마다 한 번 비운다.
      const [lo, hi] = [louver[0][0], louver.at(-1)[0]], round = rim.slice(0, -2);
      for (const [a, b] of rows) for (let y = a + .5; y < b - .9; y += .74) if (y > lo && y < hi) { const x = read(louver, y); rail([[x, z(x)], ...(Math.abs(x - x0) > 6 ? [[lerp(x, x0, .5), z(lerp(x, x0, .5))]] : []), ...round], y, .26, sign, .34, .34, bronze); }
    }
  }

  /** 마당 쪽으로 파인 두 벽. 아래로 갈수록 마당으로 나오고 세로 살이 촘촘하다. */
  function bite() {
    const south = (i, y) => [BITE_S[i][0] + .172 * (72 - y), BITE_S[i][1]], north = (i, y) => { const [a, b, t] = y > midN ? [KNEE_N, BITE_N, (y - midN) / (topN - midN)] : [FOOT_N, KNEE_N, (y - 5) / (midN - 5)]; return [lerp(a[i][0], b[i][0], t), lerp(a[i][1], b[i][1], t)]; };
    for (const [at, count, floors, top, sign] of [[south, BITE_S.length, [low, ...FS, 68], topS, -1], [north, BITE_N.length, [low, ...FN, 41.8], topN, 1]]) {
      const index = Array.from({ length: count }, (_, i) => i).filter(i => fine || i % 4 === 0 || i === count - 1), rows = fine ? [...floors, top] : [low, floors[1], ...(sign > 0 ? [midN] : [40]), top];
      for (let r = 1; r < rows.length; r++) { const [a, b] = [rows[r - 1], rows[r]], cut = fine && r > 1 ? a + .8 : a; for (const [p, q, band] of cut > a ? [[a, cut, 1], [cut, b, 0]] : [[a, b, r === 1]]) for (let k = 1; k < index.length; k++) { const [i, j] = [index[k - 1], index[k]], A = at(i, p), B = at(j, p), C = at(j, q), D = at(i, q); pane([[A[0], p, A[1]], [B[0], p, B[1]], [C[0], q, C[1]], [D[0], q, D[1]]], band ? DEEP : fine ? glass() : TEAL[1], shine, out(A, B, sign)); } }
      if (!fine) continue;
      for (let k = 0; k < (count - 1) * 2 + 1; k++) { const i = Math.min(count - 2, k >> 1), t = k / 2 - i, on = y => { const [a, b] = [at(i, y), at(i + 1, y)]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }, h = out(at(i, 40), at(i + 1, 40), sign), ys = [floors[1], ...(sign > 0 ? [midN] : []), top]; for (let r = 1; r < ys.length; r++) { const [a, b] = [ys[r - 1], ys[r]], [A, B] = [on(a), on(b)], p = [A[0] + h[0] * .42, a, A[1] + h[2] * .42], q = [B[0] + h[0] * .42, b, B[1] + h[2] * .42]; for (const side of S) pane([[A[0], a, A[1]], p, q, [B[0], b, B[1]]], '#50626c', steel, [h[2] * side, 0, -h[0] * side]); } }
      const crest = Array.from({ length: count }, (_, i) => at(i, top)); rail(crest, top - .1, .4, sign, -.35, .6, white, matte, 'ftb');
    }
  }

  /** 두 탑을 잇는 다리: 앞뒤 유리벽, 두 탑의 옆면까지 이어 올라가는 지붕, 아치 모양 밑면. */
  function bridge() {
    const n = fine ? 16 : 5, left = y => -22.6 + .172 * (72 - y), right = y => y > midN ? lerp(29.4, 37.2, (y - midN) / (topN - midN)) : lerp(25, 29.4, (y - 5) / (midN - 5)), floors = [13.6, 14.3, 20.6, 21.3, 25.9, 26.5];
    const col = k => { const t = k / n, x = lerp(left(20), right(20), t), hi = read(DECK, lerp(left(29), right(29), t)), lo = read(VAULT, x), at = v => [lerp(left(v), right(v), t), v]; return y => at(y === 0 ? lo : y === 1 ? hi : y); }, rows = fine ? [0, ...floors, 1] : [0, 1];
    for (const [z, h] of [[-12, 1], [back, -1]]) for (let k = 1; k <= n; k++) for (let r = 1; r < rows.length; r++) { const a = col(k - 1), b = col(k), [A, B, C, D] = [a(rows[r - 1]), b(rows[r - 1]), b(rows[r]), a(rows[r])]; pane([[A[0], A[1], z], [B[0], B[1], z], [C[0], C[1], z], [D[0], D[1], z]], r % 2 === 0 ? DEEP : fine ? glass() : TEAL[1], shine, [0, 0, h]); }
    // 유리 뒤로 비치는 트러스
    if (fine) for (const [y0, y1] of [[14.3, 20.6], [21.3, 25.9]]) for (let k = 0; k < 8; k++) { const [a, b] = k % 2 ? [y1, y0] : [y0, y1], p = col(k * 2)(a), q = col(k * 2 + 2)(b); pane([[p[0] - .16, p[1], -11.96], [p[0] + .16, p[1], -11.96], [q[0] + .16, q[1], -11.96], [q[0] - .16, q[1], -11.96]], '#5d7f8c', matte, [0, 0, 1]); }
    if (fine) for (let k = 0; k <= n * 2; k++) { const a = col(k / 2), [x0, y0] = a(0), [x1, y1] = a(1); for (const s of S) pane([[x0, y0, -12], [x0, y0, -11.6], [x1, y1, -11.6], [x1, y1, -12]], '#50626c', steel, [s, 0, 0]); }
    pane([[29.4, midN, -12], [37.2, topN, -12], [37.2, topN, -9.6]], '#86a3ae', { rough: .3, metal: .25 }, [-1, 0, 0]); // 북쪽 탑의 파인 벽은 위로 갈수록 앞으로 나와 다리 앞선과 벌어진다.
    // 지붕과 두 탑의 옆면은 한 줄로 이어진 밝은 유리다.
    const top = [[-22.6, topS], [-19.1, 51.5], [-16.6, 37], [-15.9, 33], ...DECK, [31.2, 34], [33.4, 38.8], [37.2, topN]].filter((_, i) => fine || i % 3 === 0 || i === 17);
    for (let i = 1; i < top.length; i++) { const [a, b] = [top[i - 1], top[i]]; pane([[a[0], a[1], -12], [b[0], b[1], -12], [b[0], b[1], back], [a[0], a[1], back]], fine && i % 2 ? '#7d9aa6' : '#86a3ae', { rough: .3, metal: .25 }, [a[1] - b[1], b[0] - a[0], 0]); }
    if (fine) for (const z of [-12, back]) for (let i = 1; i < top.length; i++) { const [a, b] = [top[i - 1], top[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), p = -(b[1] - a[1]) / L * .28, q = (b[0] - a[0]) / L * .28; pane([[a[0] - p, a[1] - q, z + (z > -15 ? .2 : -.2)], [b[0] - p, b[1] - q, z + (z > -15 ? .2 : -.2)], [b[0] + p, b[1] + q, z + (z > -15 ? .2 : -.2)], [a[0] + p, a[1] + q, z + (z > -15 ? .2 : -.2)]], white, matte, [0, 0, z > -15 ? 1 : -1]); }
    const vault = VAULT.filter((_, i) => fine || i % 3 === 0); for (let i = 1; i < vault.length; i++) { const [a, b] = [vault[i - 1], vault[i]]; pane([[a[0], a[1], -11.6], [b[0], b[1], -11.6], [b[0], b[1], back], [a[0], a[1], back]], '#a9a497', steel, [0, -1, 0]); if (fine) pane([[a[0], a[1], -11.6], [b[0], b[1], -11.6], [b[0], b[1] + .55, -11.6], [a[0], a[1] + .55, -11.6]], '#8f8b80', steel, [0, 0, 1]); }
    // 뒷벽: 두 탑의 서쪽 면
    for (const [edge, x1, floors, top] of [[left, -67.2, [low, ...FS, 68, topS], topS], [right, 69.5, [low, ...FN, 41.8, topN], topN]]) { const list = fine ? floors : [low, floors[1], top], bays = fine ? 6 : 1; for (let r = 1; r < list.length; r++) for (let k = 0; k < bays; k++) { const [a, b] = [list[r - 1], list[r]], cut = fine && r > 1 ? a + .8 : a, x = (y, t) => lerp(x1, edge(Math.max(5, y)), t); for (const [p, q, tone] of cut > a ? [[a, cut, DEEP], [cut, b, glass()]] : [[a, b, r === 1 ? DEEP : TEAL[1]]]) pane([[x(p, k / bays), p, back], [x(p, (k + 1) / bays), p, back], [x(q, (k + 1) / bays), q, back], [x(q, k / bays), q, back]], tone, shine, [0, 0, -1]); } }
  }

  /** 두 탑 끝의 옥상 정원: 낮게 파인 앞 유리벽과 그 뒤의 휘어진 유리벽. */
  function gardens() {
    for (const [scoop, turn, rim, cove, floor, roof, z, sign] of [[SCOOP_S, TURN_S, RIM_S, COVE_S, 64.3, topS, frontS, 1], [SCOOP_N, TURN_N, RIM_N, COVE_N, 36.6, topN, () => 6, -1]]) {
      const end = cove.at(-1), path = [...scoop.map(([x]) => [x, z(x)]), ...rim.slice(1, turn.length), end], crest = [...scoop.map(([, y]) => y), ...turn.slice(1), sign > 0 ? turn[5] : roof], line = path.map((p, i) => [p, crest[i]]).filter((_, i) => fine || i % 3 === 0 || i === path.length - 1), P = line.map(l => l[0]), Y = line.map(l => l[1]);
      strip(P, floor, Y, fine ? glass : TEAL[1], shine, sign); if (fine) strip(P, floor, Y, '#6f8b92', shine, -sign, .03); if (fine) rail(P, Y, .3, sign, -.2, .5, white, matte, 'ftb');
      strip([end, ...rim.slice(6)], floor, roof, fine ? glass : TEAL[1], shine, sign);
      strip(thin(cove), floor, roof, fine ? glass : TEAL[1], shine, -sign); if (fine) { strip(cove, floor + 3.4, floor + 4.2, DEEP, shine, -sign, .03); rail(cove, roof - .1, .4, -sign, -.3, .5, white, matte, 'ftb'); for (let i = 0; i < cove.length * 2 - 1; i++) { const k = Math.min(cove.length - 2, i >> 1), t = i / 2 - k, h = out(cove[k], cove[k + 1], -sign), p = [lerp(cove[k][0], cove[k + 1][0], t) + h[0] * .08, lerp(cove[k][1], cove[k + 1][1], t) + h[2] * .08]; pane([[p[0] - h[2] * .07, floor, p[1] + h[0] * .07], [p[0] + h[2] * .07, floor, p[1] - h[0] * .07], [p[0] + h[2] * .07, roof, p[1] - h[0] * .07], [p[0] - h[2] * .07, roof, p[1] + h[0] * .07]], '#1c2d35', matte, h); } }
      m.floor([...P, ...thin(cove).toReversed().slice(1, -1)], floor, m.finish('concrete', '#7b7c62', .4, .5));
      if (fine) for (const [x, zz, a, b, tall] of sign > 0 ? [[-62, 10.5, 7, 3, 1.1], [-52, 11.5, 5, 3, 1.4], [-68.5, 5, 3, 5, 1.2]] : [[60, 2.4, 6, 2.2, 1.1], [66.5, .6, 4.5, 3, 1.4]]) m.box(x - a / 2, x + a / 2, floor, floor + tall, zz - b / 2, zz + b / 2, m.finish('stucco', '#4c5a39', .5, .5), 'fblrt', { eaves: null });
    }
  }

  /** 옥상 바닥과 옥탑. */
  function roofs() {
    const deck = m.finish('concrete', '#9a6f55', .3, .4), pale = m.finish('concrete', '#8f8f88', .3, .4);
    m.floor([...thin(COVE_S), [-73.2, -11.5], [-70.3, -16.7], [-67.2, back], [-22.6, back], ...thin(BITE_S).toReversed()], topS - .25, pale); m.floor([...thin(COVE_N), [73.3, -12], [72.4, -15.2], [69.5, back], [37.2, back], ...thin(BITE_N).toReversed()], topN - .25, deck);
    const box = (path, y0, z0, z1, color, roof) => { for (let i = 1; i < path.length; i++) { const [[a, ya], [b, yb]] = [path[i - 1], path[i]]; pane([[a, y0, z1], [b, y0, z1], [b, yb, z1], [a, ya, z1]], color(i), matte, [0, 0, 1]); pane([[a, y0, z0], [b, y0, z0], [b, yb, z0], [a, ya, z0]], color(i), matte, [0, 0, -1]); pane([[a, ya, z0], [b, yb, z0], [b, yb, z1], [a, ya, z1]], roof(i), matte, [0, 1, 0]); } for (const [k, h] of [[0, -1], [path.length - 1, 1]]) { const [x, y] = path[k]; pane([[x, y0, z0], [x, y0, z1], [x, y, z1], [x, y, z0]], color(k), matte, [h, 0, 0]); } };
    const long = [[-66, 74], [-60, 75.1], [-52, 75.9], [-44, 76.1], [-35.5, 75.3], [-29, 73.8], [-23, 71.9]]; box(long, topS - .3, -17.2, -7.6, i => i === 4 ? '#8b8e8f' : '#b5977a', i => i < 4 ? '#36465c' : '#a89a86');
    box([[41.5, 50], [47, 51.6], [55, 52.8], [63, 53.2], [71, 53]], topN - .3, -17, -10.6, () => '#cfc8bb', i => '#3a4b66');
    if (fine) { for (let i = 1; i < long.length; i++) if (i !== 4) { const [[a, ya], [b, yb]] = [long[i - 1], long[i]]; for (let k = 0; k <= 4; k++) { const x = lerp(a, b, k / 4), y = lerp(ya, yb, k / 4); pane([[x - .07, topS, -7.5], [x + .07, topS, -7.5], [x + .07, y, -7.5], [x - .07, y, -7.5]], '#e2cfb4', matte, [0, 0, 1]); } for (const t of [.35, .7, 1]) pane([[a, lerp(topS, ya, t) - .08, -7.48], [b, lerp(topS, yb, t) - .08, -7.48], [b, lerp(topS, yb, t) + .08, -7.48], [a, lerp(topS, ya, t) + .08, -7.48]], '#e2cfb4', matte, [0, 0, 1]); }
      m.box(-73, -70, topS - .3, 74.9, -9.4, -2.8, m.finish('metal-rib', '#57595a', .3, .4), 'fblrt', { eaves: null }); const flat = [[41.5, 50], [47, 51.6], [55, 52.8], [63, 53.2], [71, 53]]; for (const [z0, z1] of [[-17.2, -16.6], [-11, -10.4]]) for (let i = 1; i < flat.length; i++) { const [[a, ya], [b, yb]] = [flat[i - 1], flat[i]]; pane([[a, ya + .12, z0], [b, yb + .12, z0], [b, yb + .12, z1], [a, ya + .12, z1]], white, matte, [0, 1, 0]); pane([[a, ya - .35, z1], [b, yb - .35, z1], [b, yb + .12, z1], [a, ya + .12, z1]], white, matte, [0, 0, 1]); }
      for (const [x, z, y, tall] of [[52.6, -6.6, topN, 12], [60, -6.2, topN, 12], [-64, -5, topS, 11], [-56.4, -5, topS, 11]]) spun(m, [x, z], [[.22, y - .3], [.16, y + tall * .6], [.05, y + tall]], 6, '#e9ecee', matte); }
  }

  /** 두 탑의 1층: 유리벽 밑으로 물러난 벽과 기둥. 남쪽은 돌기둥 사이의 창, 북쪽은 둥근 기둥 뒤의 유리벽이다. */
  function ground() {
    const cream = m.finish('stone', '#cbbfae', .3, .4), dark = '#26353d';
    for (const [rim, edge, x0, base, sign, z, turn] of [[RIM_S, edgeS, -63.5, FS[0], 1, frontS, [-17.3, 12.7]], [RIM_N, edgeN, 63, FN[0], -1, () => 6, [37.4, 2.6]]]) {
      const outer = [[edge(base), z(edge(base))], ...thin(rim)], inner = push(outer, -3.4, sign).map((p, i) => i ? p : turn), dir = Math.sign(edge(base) - x0);
      for (let i = 1; i < outer.length; i++) {
        const [a, b, c, d] = [outer[i - 1], outer[i], inner[i], inner[i - 1]], h = out(d, c, sign), wall = (y0, y1, w) => [[d[0], y0, d[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [d[0], y1, d[1]]].map(([x, y, zz]) => [x + h[0] * w, y, zz + h[2] * w]);
        pane([[a[0], base, a[1]], [b[0], base, b[1]], [c[0], base, c[1]], [d[0], base, d[1]]], '#8e897d', matte, [0, -1, 0]);
        if (sign > 0 && i > 1) m.poly(wall(low, base, 0), cream, h, { eaves: null }); else { pane(wall(low, base, 0), dark, shine, h); if (fine) { pane(wall(3, 3.3, .06), '#a9a497', matte, h); if (sign > 0) m.poly(wall(low, .9, .1), cream, h, { eaves: null }); } }
      }
      pane([[outer[0][0], low, outer[0][1]], [turn[0], low, turn[1]], [turn[0], base, turn[1]], [outer[0][0], base, outer[0][1]]], DEEP, shine, [-dir, 0, 0]);
      // 물러난 벽의 끝과 뒷벽 모서리 사이, 마당 쪽 유리벽의 끝과 뒷벽 사이를 막는다. 마당 쪽은 다리 밑면에 닿는 높이까지다.
      const p = inner.at(-1), q = rim.at(-1), end = [[p[0], low, p[1]], [q[0], low, q[1]], [q[0], base, q[1]], [p[0], base, p[1]]]; if (sign > 0) m.poly(end, cream, [-1, 0, 0], { eaves: null }); else pane(end, dark, shine, [1, 0, 0]);
      const side = y => sign > 0 ? -22.6 + .172 * (72 - y) : lerp(25, 29.4, (y - 5) / (midN - 5)), under = sign > 0 ? 6.1 : 5.2; pane([[side(low), low, -12], [side(5), low, back], [side(under), under, back], [side(under), under, -12]], DEEP, shine, [sign, 0, 0]);
      if (fine) for (let k = 0, x = x0 + dir * 1.5; (turn[0] - x) * dir > 1; k++, x += dir * 7.6) if (sign > 0) m.slab(face(x, z(x) - 1.6, 0, 1), -.5, .5, low, base, -1.7, .9, cream, 'flr', { eaves: null }); else turned(m, [x, 4.2], [[.6, low], [.6, base]], 10, cream, { eaves: null });
    }
  }

  /** 북쪽 탑 모퉁이를 돌아가는 글자. */
  function sign() {
    if (!fine) return; const path = push([[56, 6], ...RIM_N.slice(0, 7)], .78, -1), size = 1.55, y = 34.6; let from = 0; const segs = path.slice(1).map((b, i) => { const a = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), s = [a, b, from, L]; from += L; return s; });
    const write = (text, start, step, wide) => [...text].forEach((c, i) => { if (c === ' ') return; const mid = start + step * i, [a, b, o, L] = segs.find(([, , o, L]) => mid < o + L) ?? segs.at(-1), t = (mid - o) / L, h = out(a, b, -1), f = face(lerp(a[0], b[0], t), lerp(a[1], b[1], t), h[0], h[2]); for (const line of strokesOf(c)) for (let k = 1; k < line.length; k++) { const [ax, ay, bx, by] = [(line[k - 1][0] - .5) * wide, line[k - 1][1] * size, (line[k][0] - .5) * wide, line[k][1] * size], l = Math.hypot(bx - ax, by - ay) || 1, p = (bx - ax) / l * .1, q = (by - ay) / l * .1; m.leaf(f, [[ax - p + q, y + ay - q - p, .1], [bx + p + q, y + by + q - p, .1], [bx + p - q, y + by + q + p, .1], [ax - p - q, y + ay - q + p, .1]], '#eef0ee', { rough: .5, metal: .1, glow: .35 }); } });
    write('사랑의교회', 6.9, 1.5, 1.28); write('SARANG CHURCH', 15.9, 1.22, .92);
  }
}

/** 북쪽 탑 앞마당의 벽돌 종탑. 면마다 가운데가 볼록한 살창, 시계, 난간을 두른 열린 종루가 있고 구리색 돔 위에 십자가가 선다. */
export function sarangBellTower(lib, options) {
  const m = new Mason(lib, options), { fine } = m, h = 3.3, brick = m.finish('brick', '#8c5a48', .25, .35), stone = m.finish('stone', '#d3cbbe', .3, .4), plain = { eaves: null }, rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]], leaf = (f, path, w, color, finish = matte) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish), ring = (y, r, n) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * r, y + Math.sin(i / n * Math.PI * 2) * r]);
  const arch = [[-1.5, low], [1.5, low], [1.5, 2.4], [1.1, 3.1], [.5, 3.5], [0, 3.6], [-.5, 3.5], [-1.1, 3.1], [-1.5, 2.4]], bow = [[-1.25, .06], [-.65, .33], [0, .42], [.65, .33], [1.25, .06]], grey = m.finish('stone', '#97876f', .3, .4);
  for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const f = face(a * h, b * h, a, b); m.plate(f, rect(-h, h, 4.7, 36), [rect(-1.25, 1.25, 31.6, 35.4)], 0, brick, { depth: .45, eaves: 36 });
    m.slab(f, -h - .35, h + .35, 3.8, 4.7, 0, .35, stone, 'ftu', plain); if (fine) { m.plate(f, rect(-h - .3, h + .3, low, 3.9), [arch], .3, stone, { depth: .8, eaves: 4 }); leaf(f, arch, -.45, '#3d3a36'); } else m.slab(f, -h - .3, h + .3, low, 3.9, 0, .3, stone, 'f', plain);
    m.slab(f, -h - .45, h + .45, 36, 36.9, 0, .45, stone, 'ftu', plain); m.slab(f, -h - .3, h + .3, 30.5, 31.6, 0, .3, stone, 'ftu', plain); m.slab(f, -1.35, 1.35, 30.9, 31.6, .3, 1.15, stone, 'flrtu', plain);
    leaf(f, ring(28.5, 1.4, fine ? 24 : 8), .5, '#e9ebea'); if (!fine) { leaf(f, rect(-1.25, 1.25, 4.8, 26.6), .06, '#33383a'); continue; }
    // 가운데 칸: 볼록한 짙은 판 앞에 세로 살을 세우고, 돌띠도 같은 곡선으로 부푼다.
    for (let i = 1; i < bow.length; i++) { const [[u0, w0], [u1, w1]] = [bow[i - 1], bow[i]]; m.leaf(f, [[u0, 4.7, w0], [u1, 4.7, w1], [u1, 26.6, w1], [u0, 26.6, w0]], '#2b2e2f', matte); for (const t of [0, .5]) { const u = lerp(u0, u1, t) + .05, w = lerp(w0, w1, t); if (i > 1 || t) m.bar(f, u, 15.5, w + .05, [.09, 21.6, .12], '#6d6f70', steel); } for (const y of [11.2, 16.2, 21.2, 26.6]) { m.sheet(f, [[u0, y - .14, w0 + .16], [u1, y - .14, w1 + .16], [u1, y + .14, w1 + .16], [u0, y + .14, w0 + .16]], stone); m.sheet(f, [[u0, y + .14, w0 + .16], [u1, y + .14, w1 + .16], [u1, y + .14, 0], [u0, y + .14, 0]], stone, [0, 1, 0]); m.sheet(f, [[u0, y - .14, w0 + .16], [u1, y - .14, w1 + .16], [u1, y - .14, 0], [u0, y - .14, 0]], stone, [0, -1, 0]); } }
    for (const y of [11.2, 16.2, 21.2, 26.6]) for (const s of S) { const [u0, u1] = [s * 1.25, s * (h + .1)].sort((p, q) => p - q); m.slab(f, u0, u1, y - .14, y + .14, 0, .12, stone, 'ftu', plain); }
    m.plate(f, rect(-1.35, 1.35, 22.2, 25.4), [-.82, 0, .82].flatMap(u => [22.95, 23.8, 24.65].map(y => rect(u - .28, u + .28, y - .28, y + .28))), .66, grey, { depth: .1, rim: .1 }); leaf(f, rect(-1.3, 1.3, 22.25, 25.35), .56, '#242322'); for (const s of S) m.slab(f, ...(s < 0 ? [-1.35, -1.34] : [1.34, 1.35]), 22.2, 25.4, 0, .66, grey, s < 0 ? 'l' : 'r', plain); m.sheet(f, [[-1.35, 25.4, .66], [1.35, 25.4, .66], [1.35, 25.4, 0], [-1.35, 25.4, 0]], grey, [0, 1, 0]); m.sheet(f, [[-1.35, 22.2, .66], [1.35, 22.2, .66], [1.35, 22.2, 0], [-1.35, 22.2, 0]], grey, [0, -1, 0]);
    const rim = ring(28.5, 1.4, 24), wide = ring(28.5, 1.55, 24); m.band(f, [...rim, rim[0]], .54, [...wide, wide[0]], .54, m.finish('concrete', '#33363c', .3, .4), plain); m.edge(f, wide, .54, 0, stone, true, false); for (const s of S) leaf(f, [[s * 2, 27.9], [s * 2.6, 29.1], [s * 1.85, 29.1]], .05, '#e2dccf');
    for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); leaf(f, [[-.05, .95], [.05, .95], [.05, 1.28], [-.05, 1.28]].map(([p, q]) => [p * c + q * s, 28.5 - p * s + q * c]), .53, '#26262a'); }
    for (const [t, l, w] of [[5.4, .75, .07], [.9, 1.08, .05]]) { const c = Math.cos(t), s = Math.sin(t); leaf(f, [[-w, -.15], [w, -.15], [w, l], [-w, l]].map(([p, q]) => [p * c + q * s, 28.5 - p * s + q * c]), .55, '#26262a'); }
    for (let k = -4; k <= 4; k++) m.bar(f, k * .3, 32.1, 1.08, [.05, 1, .05], '#b9bab6', steel); m.bar(f, 0, 32.65, 1.08, [2.6, .07, .07], '#b9bab6', steel); for (const s of S) { m.bar(f, s * 1.28, 32.65, .6, [.07, .07, 1], '#b9bab6', steel); m.bar(f, s * 1.28, 32.1, .55, [.05, 1, .05], '#b9bab6', steel); }
  }
  m.floor([[-h, -h], [h, -h], [h, h], [-h, h]], 31.58, stone); m.floor([[-h - .45, -h - .45], [h + .45, -h - .45], [h + .45, h + .45], [-h - .45, h + .45]], 36.9, stone);
  turned(m, [0, 0], [[2.85, 36.9], [2.85, 37.6]], fine ? 20 : 8, stone, { eaves: null }); const dome = [[2.75, 37.5], [2.72, 38], [2.52, 38.8], [2.1, 39.6], [1.45, 40.2], [.7, 40.55], [.28, 40.65], [.28, 41], [.12, 41.2]]; spun(m, [0, 0], fine ? dome : dome.filter((_, i) => i % 2 === 0), fine ? 20 : 8, '#5fa58e', { rough: .6, metal: .15 });
  const c = face(0, 0, 0, 1); m.bar(c, 0, 43.7, 0, [.32, 5.4, .32], '#c6c9ca', steel); m.bar(c, 0, 44.75, 0, [2.8, .32, .32], '#c6c9ca', steel);
  return m.build('sarang-bell-tower');
}
