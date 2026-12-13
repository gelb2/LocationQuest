// 정본: [남산 정상 부위 · 받침 건물](../../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#받침-건물서울타워플라자) — R11, R13, R18, R23
import * as THREE from 'three';
import { bakeVerticalAO, chiseled, lofted, turnedProfile } from '../mesh-utils.js';

export const plazaRoof = 13.8;
const panel = '#3a3d40', black = '#26282a', lime = '#8bd13a', wood = '#8a6848';
const glass = { rough: .12, metal: .15, glow: -.38 };
const tau = Math.PI * 2;

// The survey runs clockwise in map coordinates (+z south). Local x reads left to right outside.
function walls(ring) {
  return ring.map(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length], length = Math.hypot(x - u, z - v);
    const dx = (x - u) / length, dz = (z - v) / length;
    const at = (s, y, out = 0) => [u + dx * s - dz * out, y, v + dz * s + dx * out];
    return { length, dx, dz, at, angle: Math.atan2(-dz, dx) };
  });
}

function layer(parts, ring, low, high, color, finish) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: high - low - .06, bevelEnabled: true, bevelSegments: 1, bevelSize: .035, bevelThickness: .03,
  }).rotateX(-Math.PI / 2);
  parts.add(bakeVerticalAO(body, .64), [0, low + .03, 0], color, finish);
}

// Intersect adjacent parallel offsets. The surveyed corners all retain positive edge lengths at 4 m.
function inset(edges, distance) {
  return edges.map(({ at, length, dx, dz }, i) => {
    const prev = edges[(i + edges.length - 1) % edges.length];
    const [x,, z] = at(length, 0), k = distance / (1 + dx * prev.dx + dz * prev.dz);
    return [x + (dz + prev.dz) * k, z - (dx + prev.dx) * k];
  });
}

function glazing(parts, edges, low, height, offset = 0) {
  for (const { length, at } of edges) {
    const row = y => [at(0, y, offset), at(length, y, offset)];
    const start = parts.color.length;
    parts.skin([row(low), row(low + height * .6), row(low + height)], '#4d5c63', glass);
    for (let i = 0; i < 18; i++) parts.color[start + i] *= i < 6 ? .8 : i < 12 ? 1.45 : 2;
    const face = offset + .03;
    for (let x = 0; x < length; x += 1.5) {
      const end = Math.min(length, x + .085);
      parts.skin([[at(x, low, face), at(end, low, face)],
        [at(x, low + height, face), at(end, low + height, face)]], black);
    }
  }
}

function upperFloor(parts, ring, low, stripe) {
  const edges = walls(ring), joints = [];
  layer(parts, ring, low, low + 4.2, panel, {});
  for (const { length, at, angle } of edges) {
    const strip = (a, b, y, top) => {
      const p = at(a, y, .047), q = at(b, y, .047), r = at(b, top, .047), s = at(a, top, .047);
      joints.push(...p, ...q, ...r, ...p, ...r, ...s);
    };
    for (let i = 0; i < length; i += 1.2) strip(i, Math.min(length, i + .035), low, low + 4.2);
    for (const y of [low + 1.2, low + 3.6]) strip(0, length, y, y + .035);
    parts.box([length, .13, .14], at(length / 2, stripe, .07), lime, { soft: .035, turn: [0, angle, 0] });
  }
  parts.flat(joints, black);
  glazing(parts, edges, low + 1.4, 1.4, .06);
  return edges;
}

function terrace(parts, edges) {
  const y = plazaRoof + .012;
  // Each course follows the parapet, with mitred ends shared by neighbouring runs.
  const course = d => inset(edges, d).map(([x, z]) => [x, y, z]);
  for (let i = 0; i * .14 < 4; i++) {
    const outer = course(i * .14), inner = course(Math.min(4, i * .14 + .134));
    const boards = [];
    outer.forEach((p, j) => {
      const k = (j + 1) % edges.length;
      boards.push(...p, ...inner[j], ...inner[k], ...p, ...inner[k], ...outer[k]);
    });
    parts.flat(boards, new THREE.Color(wood).multiplyScalar(1 - i % 3 * .065).getHex());
  }
  for (const { length, at, angle } of edges) {
    const turn = [0, angle, 0];
    parts.box([length, .36, .1], at(length / 2, y + .18), wood, { turn, soft: .03 });
    parts.box([length, .1, .12], at(length / 2, y + 1.05), black, { turn, soft: .03 });
    for (let x = 0; x < length; x += 1.8) {
      const line = new THREE.LineCurve3(new THREE.Vector3(...at(x, y)), new THREE.Vector3(...at(x, y + 1.05)));
      parts.add(lofted(line, () => .055, 1, 6, 0), null, black);
    }
  }
}

function ticketOffice(parts, { length, at, angle }) {
  const box = (size, x, y, out, color, finish) => parts.box(size, at(length / 2 + x, y, out), color,
    { turn: [0, angle, 0], soft: .08, ...finish });
  box([10, 3.4, 2], 0, 2.9, 1, panel);
  box([10, .58, 2.7], 0, 4.31, 1.35, panel);
  box([9.9, .12, .12], 0, 4.18, 2.7, lime);
  for (const x of [-4.8, 4.8]) box([.4, 2.9, .72], x, 2.65, 2.3, panel);
  for (const x of [-2.8, 0, 2.8]) {
    box([2.65, 1.18, .14], x, 3.2, 2.04, '#4d5c63', glass);
    box([2.7, .07, .12], x, 3.52, 2.13, black);
    box([2.68, 1.2, .1], x, 1.88, 2, panel);
  }
  // The lettering spans beyond the kiosk on two continuous rails (R18).
  for (const y of [4.8, 5.7]) box([16, .08, .12], 0, y, 2.34, black);
  for (const x of [-4.6, 0, 4.6]) box([.09, 1.16, .12], x, 5.16, 2.34, black);
  box([8.6, .14, .52], 0, 2.57, 2.24, black);
  for (let i = 0; i < 3; i++) box([10, .4, 3.3 - i * .6], 0, .2 + i * .4, 1.65 - i * .3, wood);
}

// R18. Stroke paths use a 6 by 8 grid with the baseline at zero.
function sign(parts, { length, angle, at }) {
  const glyphs = {
    N: ['00 08 60 68'], S: ['68 18 07 05 14 54 63 61 50 00'],
    E: ['68 08 00 60', '04 54'], O: ['10 01 07 18 58 67 61 50 10'],
    U: ['08 01 10 50 61 68'], L: ['08 00 60'], T: ['08 68', '38 30'],
    W: ['08 10 34 50 68'], R: ['00 08 58 67 65 54 04', '34 60'],
  };
  for (const [i, letter] of [...'NSEOULTOWER'].entries()) {
    const origin = length / 2 + (i - 5) * 1.48 - .48;
    for (const path of glyphs[letter]) {
      const points = path.split(' ').map(pair => [+pair[0] * .16, +pair[1] * .175]);
      for (let j = 1; j < points.length; j++) {
        const [[x, y], [u, v]] = [points[j - 1], points[j]];
        parts.box([Math.hypot(u - x, v - y) + .16, .2, .24], at(origin + (x + u) / 2, 4.7 + (y + v) / 2, 2.5),
          i ? '#f4f4f2' : lime, { soft: .04, turn: [0, angle, Math.atan2(v - y, u - x)], glow: .38 });
      }
    }
  }
}

export function plaza(parts, outline) {
  const ring = outline.filter(([x, z], i) => x !== outline[(i + 1) % outline.length][0] || z !== outline[(i + 1) % outline.length][1]);
  const scale = factor => ring.map(([x, z]) => [x * factor, z * factor]);
  const second = scale(.9), third = scale(.76), ground = walls(ring);
  layer(parts, ring, 0, 1.2, '#8f8b84', { rough: .9 });
  for (const { length, at, angle } of ground) {
    const blocks = Math.ceil(length / 3);
    for (let i = 0; i < blocks; i++) {
      const block = chiseled(length / blocks - .05, 1.18, .24, i + 1, { rough: .32 }).rotateY(angle);
      parts.add(block, at((i + .5) * length / blocks, .59), '#8f8b84', { rough: .9 });
    }
  }
  // Column faces are .26 m outside the outline. Set the glass .40 m behind them.
  const shop = walls(inset(ground, .14));
  glazing(parts, shop, 1.2, 4.2);
  for (const { length, at, angle } of ground) {
    for (let x = 0; x < length; x += 6) {
      parts.box([.46, 4.2, .52], at(x, 3.3), black, { soft: .09, turn: [0, angle, 0] });
    }
  }
  layer(parts, ring, 5.2, 5.4, panel, {});
  const front = ground.reduce((a, b) => a.length > b.length ? a : b);
  ticketOffice(parts, front);
  sign(parts, front);
  upperFloor(parts, second, 5.4, 8.95);
  terrace(parts, upperFloor(parts, third, 9.6, 13.35));

  const top = plazaRoof + 4.2, seams = Math.round(9 * tau / .9);
  const drum = turnedProfile([[8.9, top - 12.6], [9, top - 12.5], [9, top - .1], [8.9, top], [6, top]], seams * 2);
  parts.add(drum, null, '#b9bcbe', { metal: .8, rough: .3 });
  for (let i = 0; i < seams; i++) {
    const a = i * tau / seams;
    const row = y => [a - .002, a + .002].map(t => [9.008 * Math.sin(t), y, 9.008 * Math.cos(t)]);
    parts.skin([row(plazaRoof), row(top - .1)], panel);
  }
}
