// 정본: [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import * as THREE from 'three';
import { Parts, partsMaterial } from './parts.js';
import { drain } from './steps.js';

const deckWidth = 3, deckDepth = .8, stairWidth = 2.4, tread = .3, landingDepth = 2.4;
const concrete = '#adaaa0', beam = '#5c686a', rail = '#69777a', steel = { rough: .57, metal: .45 };
const maxStairTreads = 400;

export function stairPlan(deckY, groundAtDistance) {
  if (groundAtDistance(0) >= deckY) return { count: 0, rise: 0, landing: 0, run: 0 };
  for (let count = 2; count <= maxStairTreads; count++) {
    const run = count * tread + landingDepth;
    const rise = Math.max(0, deckY - groundAtDistance(run)) / count;
    if (rise <= .15 || count === maxStairTreads) return { count, rise, landing: Math.floor(count / 2), run };
  }
}

const spanning = (a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  return { ux: dx / length, uz: dz / length, length };
};

const quad = (parts, a, b, c, d, color, finish) => parts.flat([...a, ...b, ...c, ...a, ...c, ...d], color, finish);

function rails(parts, a, b, first = true) {
  const count = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2);
  const top = ([x, y, z]) => [x, y + 1.2, z];
  if (!count) return;
  for (let step = first ? 0 : 1; step <= count; step++) {
    const base = a.map((value, axis) => value + (b[axis] - value) * step / count);
    parts.bar(base, top(base), .035, rail, steel);
  }
  parts.bar(top(a), top(b), .045, rail, steel);
}

function* deckSteps(parts, path, spans, deckY, ground, width) {
  const edges = path.map(([x, z], index) => {
    const before = spans[Math.max(index - 1, 0)], after = spans[Math.min(index, spans.length - 1)];
    // Bisect the corner so adjacent spans share a cross-section. Limit the miter at a sharp turn.
    const scale = width / 2 / Math.max(.5, 1 + before.ux * after.ux + before.uz * after.uz);
    const dx = (-before.uz - after.uz) * scale, dz = (before.ux + after.ux) * scale;
    return [[x + dx, deckY, z + dz], [x - dx, deckY, z - dz]];
  });
  const bottom = ([x, y, z]) => [x, y - deckDepth, z];
  const total = spans.reduce((sum, span) => sum + span.length, 0);
  let pier = (total % 10 || 10) / 2;
  for (const [index, { ux, uz, length }] of spans.entries()) {
    if (index % 4 === 3) yield;
    const [a, b] = edges[index], [c, d] = edges[index + 1];
    quad(parts, a, c, d, b, concrete);
    quad(parts, bottom(b), bottom(d), bottom(c), bottom(a), concrete);
    quad(parts, bottom(a), bottom(c), c, a, beam, steel);
    quad(parts, b, d, bottom(d), bottom(b), beam, steel);
    if (!index) quad(parts, bottom(b), bottom(a), a, b, beam, steel);
    if (index === spans.length - 1) quad(parts, bottom(c), bottom(d), d, c, beam, steel);
    rails(parts, a, c, index === 0);
    rails(parts, b, d, index === 0);
    while (pier < length) {
      const x = path[index][0] + ux * pier, z = path[index][1] + uz * pier;
      const bottomY = ground(x, z) - .08, topY = deckY - deckDepth;
      if (topY > bottomY) parts.bar([x, bottomY, z], [x, topY, z], .3, concrete, { sides: 12 });
      pier += 10;
    }
    pier -= length;
  }
}

function stairs(parts, end, inside, deckY, ground) {
  const { ux, uz } = spanning(inside, end);
  const at = (distance, y, side = 0) => [end[0] + ux * distance - uz * side, y, end[1] + uz * distance + ux * side];
  const { count, rise, landing, run } = stairPlan(deckY, distance => {
    const [x, , z] = at(distance, 0);
    return ground(x, z);
  });
  if (!count || !rise) return;
  const options = { turn: [0, Math.atan2(ux, uz), 0] };
  const step = (start, depth, y) => {
    const thickness = rise + .16;
    parts.box([stairWidth, thickness, depth], at(start + depth / 2, y - thickness / 2), concrete, options);
  };
  const firstRun = landing * tread, landingY = deckY - rise * landing;
  for (let index = 0; index < count; index++) {
    const start = index * tread + (index < landing ? 0 : landingDepth);
    step(start, tread, deckY - rise * (index + 1));
  }
  step(firstRun, landingDepth, landingY);
  for (const side of [-stairWidth / 2, stairWidth / 2]) {
    rails(parts, at(0, deckY, side), at(firstRun, landingY, side));
    rails(parts, at(firstRun, landingY, side), at(firstRun + landingDepth, landingY, side), false);
    rails(parts, at(firstRun + landingDepth, landingY, side), at(run, deckY - count * rise, side), false);
  }
  const [x, , z] = at(firstRun + landingDepth / 2, 0);
  const base = ground(x, z) - .08;
  if (landingY - .1 > base) parts.bar([x, base, z], [x, landingY - .1, z], .3, concrete, { sides: 12 });
}

export const assembleFootbridges = (...args) => drain(footbridgeSteps(...args));

/** 조각의 육교를 한 메시로 짓는다. 육교 하나의 상판과 계단 하나마다 쉰다. */
export function* footbridgeSteps(group, rows, ground, detail) {
  if (!rows?.length) return;
  const parts = Parts.streamed();
  // `wideM`은 자료의 폭을 적은 육교에만 있다.
  for (const { path, deckY, wideM = deckWidth } of rows) {
    const points = path.filter(([x, z], index) => !index || x !== path[index - 1][0] || z !== path[index - 1][1]);
    if (points.length < 2) continue;
    const spans = points.slice(1).map((point, index) => spanning(points[index], point));
    yield* deckSteps(parts, points, spans, deckY, ground, wideM);
    yield;
    stairs(parts, points[0], points[1], deckY, ground);
    yield;
    stairs(parts, points.at(-1), points.at(-2), deckY, ground);
    yield;
  }
  if (!parts.index.length) return;
  const mesh = new THREE.Mesh(parts.build(), partsMaterial('Footbridges', detail, [0, 0, 0]));
  mesh.name = 'Footbridges';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
