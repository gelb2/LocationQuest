// 정본: [이화장](../../../../../../design/landmarks/MODERN-CANON.md#이화장)
// 서쪽에서 안마당을 볼 때 오른쪽 날개가 왼쪽보다 3.4m 더 길다.
import { face } from '../mason.js';
import { frameHouse } from './ihwa-timber-modern.js';
import { tileRoofer } from './hanok-modern.js';
import { belt, stairs, walls } from './parts-modern.js';

const line = [[.53, -3.79], [7.69, -3.79], [7.69, -12.24], [14.62, -12.24], [14.62, -.37], [23.1, -.37], [23.1, -20.05], [.53, -20.05]];

// 앞쪽 두 끝의 짧은 지붕은 합각까지만 올라간다. 합각 위에서 좌우 면이 용마루와 만난다.
function tiled(m, wood, lime) {
  const { pitch, crest, mark, pt } = tileRoofer(m, 3.48, 1.85);
  const a = [.02, -2.91], b = [8.51, -2.91], c = [8.51, -11.03], d = [14.16, -11.03];
  const e = [14.16, .7], f = [23.92, .7], g = [23.92, -20.87], h = [.02, -20.87];
  const l = [4.265, -16.14], r = [19.04, -16.14];
  const end = (a, b, lipA = 1, lipB = 1) => {
    const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
    const normal = [-dz, 0, dx], off = length * .245;
    const mid = [(a[0] + b[0]) * .5 + dz * off, (a[1] + b[1]) * .5 - dx * off];
    const along = k => [mid[0] + dx * k * off, mid[1] + dz * k * off];
    const p = along(-.93), q = along(.93);
    const hip = pitch(a, b, p, q, { stop: .5, hip: true, lipA, lipB });
    const tip = pt(mid, 0, 1, 0);
    const steps = m.fine ? 8 : 3;
    for (let k = 0; k < steps; k++) {
      const v = hip(k / steps, .5, -.13), u = hip((k + 1) / steps, .5, -.13);
      m.poly([v, u, tip], lime, normal);
    }
    for (const u of [0, 1]) {
      const lift = u ? lipB : lipA;
      const foot = hip(u, .5), waist = pt(along(u ? .465 : -.465), lift, .75, 0);
      mark(foot, waist); mark(waist, tip);
      if (m.fine) {
        for (const drop of [0, .153]) {
          const start = [foot[0] - dz * .018, foot[1] - .16 - drop, foot[2] + dx * .018];
          const fin = [tip[0] - dz * .018, tip[1] - .105 - drop, tip[2] + dx * .018];
          m.parts.bar(m.place(start), m.place(fin), .051, '#472e22', { sides: 4, rough: .82 });
        }
      }
      m.poly([foot, waist, tip], wood, normal);
    }
    return [p, mid, q];
  };
  const [lp, lt, lq] = end(a, b), [rp, rt, rq] = end(e, f);
  pitch(b, c, lt, l, { bendA: lq, lipB: 0 });
  pitch(c, d, l, r, { lipA: 0, lipB: 0 });
  pitch(d, e, r, rt, { bendB: rp, lipA: 0 });
  // 동쪽 용마루가 두 긴 날개의 마루를 지나 양옆 합각까지 이어진다.
  const south = [g[0], -11.41], north = [h[0], -11.41];
  const [sp, st, sq] = end(south, g, 0, 1);
  const [np, nt, nq] = end(h, north, 1, 0);
  pitch(f, south, rt, r, { bendA: rq, bendB: sp, lipB: 0 });
  pitch(g, h, st, nt, { bendA: sq, bendB: np });
  pitch(north, a, l, lt, { bendA: nq, bendB: lp, lipA: 0 });
  for (const [foot, top, join] of [[sp, st, r], [nq, nt, l]]) {
    const n = m.fine ? 2 : 1;
    // 날개의 모서리 위에 있는 짧은 삼각면. 아래 두 지붕의 끝을 같은 점으로 잇는다.
    const at = (point, u) => pt([foot[0] + (point[0] - foot[0]) * u, foot[1] + (point[1] - foot[1]) * u], 0, .5 + u * .5, 0);
    const finish = m.finish('roof-tile', '#414447', .32, .3);
    for (let i = 0; i < n; i++) {
      const lo = i / n, hi = (i + 1) / n;
      const points = [at(top, lo), at(top, hi), at(join, hi)];
      if (i) points.push(at(join, lo));
      m.poly(points, finish, [0, 1, 0]);
      m.poly(points.map(([x, y, z]) => [x, y - .18, z]), wood, [0, -1, 0]);
    }
  }
  crest(l, r); crest(l, lt, .15); crest(r, rt, .15);
  crest(r, st, .157); crest(l, nt, .157);
}

const body = [[2.5, -4.47], [7.02, -4.47], [7.02, -12.78], [16.54, -12.78], [16.54, -1.12], [21.94, -1.12], [21.94, -18.79], [2.5, -18.79]];

function terrace({ m, dark, stone }) {
  const paver = m.finish('concrete', '#bfad90', .46, .46);
  m.box(.6, 23.12, -3.51, -.075, -20.02, -.03, dark, 'fblr');
  m.box(.6, 23.12, -.075, .057, -20.02, -.03, paver);
  // 가운데 길과 양옆을 두르는 마당. 서쪽 돌계단의 윗단은 길과 만난다.
  for (const [a, b, c, d] of [[11.62, 13.04, -11.86, 0], [7.37, 11.62, -8.35, -7.01], [13.04, 16.14, -8.35, -7.01]]) m.box(a, b, .035, .088, c, d, stone);
  const steps = face(0, -.107, 0, 1);
  stairs(m, steps, 10.52, 13.34, -4.272, .076, 0, stone, { n: 23, tread: .277 });
  if (m.fine) {
    const slate = m.finish('stone-large', '#8b877e', .43, .54);
    for (let i = 0; i < 14; i++) {
      for (const u of [8.55, 9.17, 9.79, 10.41, 11.03, 13.59]) {
        const z = -10.93 + i * .66, x = u + i % 2 * .21;
        if (z > -8.48 && z < -6.55) continue;
        m.box(x, x + .43, .043, .071, z, z + .29, slate, 't');
      }
    }
  }
  walls(m, line, .02, .249, stone);
  m.floor(line, .249, stone);
  walls(m, body, .084, .615, dark);
  belt(m, body, .198, .449, .502, stone);
  belt(m, body, .411, .618, .377, stone);
  belt(m, body, .591, .719, .22, dark);
  stairs(m, face(7.02, 0, 1, 0), 4.67, 7.06, .046, .723, .18, stone, { n: 4 });
  stairs(m, face(16.54, 0, -1, 0), -10.19, -7.61, .047, .723, .19, stone, { n: 4 });
  stairs(m, face(21.94, 0, 1, 0), 7.65, 9.78, .046, .723, .18, stone, { n: 4 });
  stairs(m, face(0, -12.78, 0, 1), 12.24, 14.62, .073, .73, .18, stone, { n: 4 });
}

function home(parts) {
  const { m, frame, wood, chalk } = parts;
  const left = face(7.02, 0, 1, 0), centre = face(0, -12.78, 0, 1);
  frame(left, 4.47, 12.78, [4.47, 7.02, 9.31, 11.72], [
    [4.69, 6.95, .87, 2.43, 'door', 4], [7.49, 8.51, .82, 2.53, 'shut'], [10.42, 11.36, 1.67, 2.62, 'glass'],
  ], { transom: true });
  frame(centre, 7.02, 16.54, [7.02, 10, 12.08, 14.59, 16.54], [
    [8.05, 9.12, 1.71, 2.63], [10.64, 11.65, 1.71, 2.63], [12.5, 14.31, .83, 2.63, 'door', 4], [15.18, 16.01, 1.71, 2.63],
  ], { rail: 1.71, transom: true });
  frame(face(0, -4.47, 0, 1), 2.5, 7.02, [2.5, 7.02], [], { rail: 1.38 });
  frame(face(0, -1.12, 0, 1), 16.54, 21.94, [16.54, 20.42, 21.94], [], { rail: 1.36 });
  frame(face(21.94, 0, 1, 0), 1.12, 18.79, [1.12, 3.27, 6.88, 10.35, 13.36, 15.61, 18.79], [
    [1.59, 2.82, 1.61, 2.63], [4.26, 5.98, 1.61, 2.63, 'glass', 4],
    [7.92, 9.35, .78, 2.63, 'shut'], [10.87, 12.38, 1.61, 2.63],
    [13.72, 14.89, 1.61, 2.63], [17.89, 18.651, .78, 2.62, 'shut', 1],
  ], { rail: 1.61, transom: true });
  frame(face(16.54, 0, -1, 0), -12.78, -1.12, [-12.78, -10.38, -7.54, -1.12], [
    [-11.75, -10.77, .763, 2.59, 'shut'], [-9.82, -8.08, .775, 2.625, 'door'],
  ], { rail: false });
  frame(face(0, -18.79, 0, -1), -21.94, -2.5, [-21.94, -19.4, -16.54, -14.53, -12.15, -9.86, -7.26, -4.71, -2.5], [
    [-21.78, -19.53, 1.69, 2.67, 'glass', 4], [-19.27, -16.73, 1.69, 2.67, 'glass', 4],
    [-13.77, -12.37, .78, 2.72], [-11.97, -10.04, .78, 2.72], [-9.69, -7.44, .78, 2.72, 'glass', 4],
    [-6.8, -5.97, .787, 1.97, 'shut'], [-4.19, -2.73, 2.04, 2.589],
  ], { rail: 1.97 });
  walls(m, body, .615, 3.37, chalk, { skip: ({ i }) => i !== 7 });
  walls(m, body, 3.37, 3.875, wood);
  m.floor(body, 3.87, wood);
  belt(m, body, 3.081, 3.28, .278, wood);
  belt(m, body, 3.265, 3.424, .45, wood);
}

export function ihwajangHouse(lib, place = {}) {
  const parts = frameHouse(lib, place);
  const { m, wood, chalk, stone } = parts;
  terrace(parts);
  home(parts);
  const brick = m.finish('brick', '#aa8370', .39, .39);
  m.box(14.08, 15.43, -2.11, 6.24, -21.99, -21.05, brick);
  m.box(14.02, 15.49, 6.218, 6.413, -22.04, -20.99, stone);
  if (m.fine) {
    for (const y of [5.708, 5.88, 6.062]) m.box(14.033, 15.477, y, y + .084, -22.02, -21.009, brick);
    for (const x of [14.304, 14.758, 15.212]) {
      m.box(x - .207, x + .207, 6.408, 6.584, -21.741, -21.224, stone);
      m.box(x - .153, x + .153, 6.58, 6.596, -21.667, -21.31, wood, 't');
    }
  }
  tiled(m, wood, chalk);
  return m.build('Ihwajang main house');
}
