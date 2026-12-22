// 정본: [남산 정상 부위 · 받침 건물](../../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#받침-건물서울타워플라자) — R11, R13, R18, R23
import * as THREE from 'three';
import { bakeVerticalAO, chiseled, lofted, seeded, turnedProfile } from '../mesh-utils.js';

export const plazaRoof = 13.8;
const panel = '#3a3d40', black = '#26282a', lime = '#8bd13a', wood = '#8a6848';
const glass = { rough: .12, metal: .15 }, white = '#f4f4f2', silver = '#d9dbdb';
const kioskWidth = 14, deckY = .72;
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

function layer(parts, ring, low, high, color, finish, shade = .64) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: high - low - .06, bevelEnabled: true, bevelSegments: 1, bevelSize: .035, bevelThickness: .03,
  }).rotateX(-Math.PI / 2);
  parts.add(bakeVerticalAO(body, shade), [0, low + .03, 0], color, finish);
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
  // Positive glow keeps the glass tint under the shared .45 dusk / 1 night multiplier.
  const random = seeded(Math.round(low * 100));
  for (const { length, at } of edges) {
    const face = offset + .03;
    for (let x = 0; x < length; x += 1.5) {
      const row = y => [at(x, y, offset), at(Math.min(x + 1.5, length), y, offset)];
      const start = parts.color.length;
      // About a third of the panes are lit at night; the rest stay glass.
      const glow = random() < .36 ? .9 + random() * .7 : 0;
      parts.skin([row(low), row(low + height * .6), row(low + height)], '#4d5c63', { ...glass, glow });
      for (let i = 0; i < 18; i++) parts.color[start + i] *= i < 6 ? .8 : i < 12 ? 1.45 : 2;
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

// Join a level slab to the hillside instead of exposing the underside over a slope.
function retainingWall(parts, outline, terrain) {
  for (const { at, length } of walls(outline)) {
    const count = Math.ceil(length);
    const edge = Array.from({ length: count + 1 }, (_, i) => at(i * length / count, .02));
    const bottom = edge.map(([x, , z]) => [x, Math.min(-.3, terrain(x, z) - .3), z]);
    parts.skin([bottom, edge], '#736f69', { rough: .91 });
  }
}

function forecourt(parts, box, point, terrain) {
  const width = kioskWidth + 4, rand = seeded(18);
  const tint = (color, shade) => new THREE.Color(color).multiplyScalar(shade * (.94 + rand() * .12)).getHex();
  box([width, deckY, 6], 0, deckY / 2, 5, '#7a5a3c');
  for (let x = -width / 2; x < width / 2; x += .14) {
    const row = z => [point(x, deckY + .008, z), point(Math.min(x + .134, width / 2), deckY + .008, z)];
    parts.skin([row(8), row(2)], tint(wood, .46));
  }
  for (let i = 0; i < 3; i++) {
    const y = deckY - i * .2, z = 8 + i * .46;
    box([width, y, .46], 0, y / 2, z + .23, tint(wood, .46));
    box([width, .03, .06], 0, y - .018, z + .43, silver);
  }
  const post = turnedProfile([[.18, 0], [.17, .018], [.03, .074], [.022, .1], [.022, .85],
    [.048, .86], [.048, .98], [.04, 1], [.01, 1]], 8);
  for (const x of [-2.7, .6, 3.9]) {
    for (const z of [4, 6.5]) parts.add(post, point(x, deckY, z), silver, { metal: .7, rough: .3 });
    box([.03, .08, 2.5], x, deckY + .92, 5.25, black);
  }

  // Only the chipped upper corners show above the mortar bed.
  const stones = Array.from({ length: 13 }, (_, i) => {
    const vertices = chiseled(.6, .078, .6, i + 1, { rough: .3 }).attributes.position;
    return [30, 50, 54, 34].map(j => [vertices.getX(j), vertices.getY(j), vertices.getZ(j)]);
  });
  const start = 8 + 3 * .46;
  const apron = [[-9, 0], [-9, start], [-12, start], [-12, start + 12], [12, start + 12], [12, start], [9, start], [9, 0]];
  retainingWall(parts, apron.map(([u, v]) => {
    const [x, , z] = point(u, 0, v);
    return [x, z];
  }), terrain);
  box([24, .4, 12], 0, -.095, start + 6, new THREE.Color('#8a867f').multiplyScalar(.21).getHex(), { rough: .9 });
  for (let i = 0; i < 800; i++) {
    const x = (i % 40 - 19.5) * .6, z = start + (Math.floor(i / 40) + .5) * .6;
    const [a, b, c, d] = stones[i % stones.length].map(([u, v, w]) => point(x + u, .09 + v, z + w));
    parts.flat([...a, ...b, ...c, ...a, ...c, ...d], tint('#a7a39b', .29), { rough: .9 });
  }
}

function ticketOffice(parts, { length, at, angle }, terrain) {
  const point = (x, y, out) => at(length / 2 + x, y, out);
  const box = (size, x, y, out, color, finish) => parts.box(size, point(x, y, out), color,
    { turn: [0, angle, 0], soft: .06, ...finish });
  const print = (x, y, z, w, h, color) => {
    const row = v => [point(x - w / 2, v, z), point(x + w / 2, v, z)];
    parts.skin([row(y - h / 2), row(y + h / 2)], color);
  };
  // The counter glass reflects a pale sky above darker shapes at deck level.
  const reflection = (x, y, z, width, height, color, gain) => {
    const row = v => [point(x - width / 2, v, z), point(x + width / 2, v, z)];
    const start = parts.color.length;
    parts.skin([row(y - height / 2), row(y + height / 2)], color, glass);
    for (let i = 0; i < 12; i++) parts.color[start + i] *= i < 6 ? .68 : gain;
  };
  const corner = (x, z) => { const [u,, v] = point(x, 0, z); return [u, v]; };
  const half = kioskWidth / 2;
  layer(parts, [corner(-half, 0), corner(half, 0), corner(half, 2), corner(-half, 2)], 0, 3.7, panel, {}, .42);
  box([kioskWidth, .92, 2.9], 0, 4.14, 1.45, panel);
  box([kioskWidth - .1, .08, 1], 0, 3.68, 2.4, black);
  for (const side of [-1, 1]) {
    const x = side * (half - .24);
    box([.48, 3, .88], x, 2.2, 2.44, black);
    box([.075, 2.78, .035], x, 2.19, 2.89, lime, { turn: [0, angle, -side * .095] });
  }
  reflection(0, 4.14, 2.902, 13.88, .8, '#5f6f78', 1.4);
  box([7.82, .08, .045], -2.9, 3.91, 2.91, lime);
  box([2.06, .08, .045], 5.77, 3.91, 2.91, lime);
  sign(parts, point, angle, 'TICKET', 2.87, 3.78, 2.96, .52);

  for (let i = 0; i < 4; i++) {
    const x = -2.4 + i * 2.1;
    box([2.1, 2.9, .1], x, 2.18, 2.06, black);
    box([2.03, 1.09, .09], x, 1.33, 2.12, panel);
    box([2.03, .86, .06], x, 2.42, 2.12, '#4d5c63', glass);
    reflection(x, 1.33, 2.17, 1.98, 1.04, '#6a7980', 2);
    reflection(x, 2.42, 2.154, 1.99, .82, '#b9bcbe', i % 2 ? 1.45 : 2);
    print(x, 2.15, 2.16, 1.98, .045, black);
    print(x - .72, 2.28, 2.16, .34, .18, white);
    print(x, 2.79, 2.16, 2, .075, white);
    box([2.06, .58, .12], x, 3.22, 2.15, panel);
    reflection(x, 3.22, 2.215, 2, .54, '#5f6f78', 1);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
      print(x + (col - 2) * .38, 3.4 - row * .12, 2.22, (row + col) % 3 ? .26 : .14, .035, row ? white : lime);
    }
  }
  box([8.5, .09, .36], .75, 1.95, 2.25, black);
  box([1.4, 2.9, .16], 5.7, 2.18, 2.1, black);
  box([1.24, 2.72, .08], 5.7, 2.15, 2.2, panel);
  box([.9, 1.31, .06], 5.7, 2.62, 2.25, '#4d5c63', glass);
  reflection(5.7, 2.15, 2.245, 1.19, 2.67, '#6a7980', 1.6);
  reflection(5.7, 2.62, 2.285, .86, 1.27, '#b9bcbe', 1.2);
  box([.06, .31, .1], 5.22, 1.74, 2.28, silver);
  for (const x of [-5.65, -4.33]) {
    const z = x < -5 ? 2.64 : 2.14;
    box([1.14, 2.2, .1], x, 1.96, z, black);
    box([1.06, 2.1, .05], x, 1.96, z + .07, white);
    print(x, 2.79, z + .1, .94, .18, lime);
    for (let i = 0; i < 6; i++) {
      print(x - .35, 2.51 - .23 * i, z + .1, .12, .12, panel);
      print(x + .1, 2.51 - .23 * i, z + .1, .61, .045, black);
    }
  }
  for (const y of [4.8, 5.7, 6.6]) box([12, .055, .12], -1, y, 2.34, black);
  for (const x of [-5.9, -1, 4.6]) box([.06, 2.1, .12], x, 5.6, 2.34, black);
  sign(parts, point, angle, 'N', -5.9, 5.5, 2.5, 1);
  sign(parts, point, angle, 'SEOULTOWER', -.1, 4.7, 2.5, .7);
  forecourt(parts, box, point, terrain);
}

// R18. Stroke paths use a 6 by 8 grid with the baseline at zero.
function sign(parts, point, angle, text, center, baseline, depth, scale) {
  const glyphs = {
    I: ['30 38'], C: ['68 18 07 01 10 60'], K: ['00 08', '68 03', '24 60'],
    N: ['00 08 60 68'], S: ['68 18 07 05 14 54 63 61 50 00'],
    E: ['68 08 00 60', '04 54'], O: ['10 01 07 18 58 67 61 50 10'],
    U: ['08 01 10 50 61 68'], L: ['08 00 60'], T: ['08 68', '38 30'],
    W: ['08 10 34 50 68'], R: ['00 08 58 67 65 54 04', '34 60'],
  };
  for (const [i, letter] of [...text].entries()) {
    const origin = center + ((i - (text.length - 1) / 2) * 1.48 - .48) * scale;
    for (const path of glyphs[letter]) {
      const points = path.split(' ').map(pair => [+pair[0] * .16, +pair[1] * .175]);
      for (let j = 1; j < points.length; j++) {
        const [[x, y], [u, v]] = [points[j - 1], points[j]];
        parts.box([(Math.hypot(u - x, v - y) + .16) * scale, text === 'TICKET' ? .13 : .2 * scale, .24 * scale],
          point(origin + (x + u) * scale / 2, baseline + (y + v) * scale / 2, depth),
          letter === 'N' ? lime : white, { soft: .04, turn: [0, angle, Math.atan2(v - y, u - x)], glow: .38 });
      }
    }
  }
}

/** 광장을 부분마다 쉬어 가며 만든다. */
export function* plazaSteps(parts, outline, terrain) {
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
    yield;
  }
  // Column faces are .26 m outside the outline. Set the glass .40 m behind them.
  const shop = walls(inset(ground, .14));
  glazing(parts, shop, 1.2, 4.2);
  yield;
  for (const { length, at, angle } of ground) {
    for (let x = 0; x < length; x += 6) {
      parts.box([.46, 4.2, .52], at(x, 3.3), black, { soft: .09, turn: [0, angle, 0] });
    }
  }
  layer(parts, ring, 5.2, 5.4, panel, {});
  const front = ground.reduce((a, b) => a.length > b.length ? a : b);
  yield;
  retainingWall(parts, ring, terrain);
  yield;
  ticketOffice(parts, front, terrain);
  yield;
  upperFloor(parts, second, 5.4, 8.95);
  yield;
  terrace(parts, upperFloor(parts, third, 9.6, 13.35));
  yield;

  const top = plazaRoof + 4.2, seams = Math.round(9 * tau / .9);
  const drum = turnedProfile([[8.9, top - 12.6], [9, top - 12.5], [9, top - .1], [8.9, top], [6, top]], seams * 2);
  parts.add(drum, null, '#b9bcbe', { metal: .8, rough: .3 });
  for (let i = 0; i < seams; i++) {
    const a = i * tau / seams;
    const row = y => [a - .002, a + .002].map(t => [9.008 * Math.sin(t), y, 9.008 * Math.cos(t)]);
    parts.skin([row(plazaRoof), row(top - .1)], panel);
  }
}
