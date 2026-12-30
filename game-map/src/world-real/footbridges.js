// 정본: [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import * as THREE from 'three';
import { footDepth, footPlan, landingDepth, pierRadius, stairWidth, tread } from '../mapped/footbridges.js';
import { Parts, partsMaterial } from './parts.js';
import { drain } from './steps.js';
export { stairPlan } from '../mapped/footbridges.js';

const concrete = '#adaaa0', beam = '#5c686a', rail = '#69777a', steel = { rough: .57, metal: .45 };
const quad = (parts, a, b, c, d, color, finish) => parts.flat([...a, ...b, ...c, ...a, ...c, ...d], color, finish);
const column = (parts, [x, base, z, top]) => parts.bar([x, base, z], [x, top, z], pierRadius, concrete, { sides: 12 });
const top = ([x, y, z]) => [x, y + 1.2, z];
const bottom = ([x, y, z]) => [x, y - footDepth, z];

function rails(parts, a, b, first = true) {
  const count = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2);
  if (!count) return;
  for (let step = first ? 0 : 1; step <= count; step++) {
    const base = a.map((value, axis) => value + (b[axis] - value) * step / count);
    parts.bar(base, top(base), .035, rail, steel);
  }
  parts.bar(top(a), top(b), .045, rail, steel);
}

function plate(parts, from, to, y, first, last) {
  const at = ([x, z]) => [x, y, z];
  const a = at(from.l), b = at(from.r), c = at(to.l), d = at(to.r);
  quad(parts, a, c, d, b, concrete);
  quad(parts, bottom(b), bottom(d), bottom(c), bottom(a), concrete);
  quad(parts, bottom(a), bottom(c), c, a, beam, steel);
  quad(parts, b, d, bottom(d), bottom(b), beam, steel);
  if (first) quad(parts, bottom(b), bottom(a), a, b, beam, steel);
  if (last) quad(parts, bottom(c), bottom(d), d, c, beam, steel);
}
function handrail(parts, [x, z], [u, v], y) {
  if (x !== u || z !== v) parts.bar([x, y + 1.2, z], [u, y + 1.2, v], .045, rail, steel);
}

function stairs(parts, { at, ux, uz, count, rise, landing, run, deckY, landingY, firstRun, pier }) {
  const options = { turn: [0, Math.atan2(ux, uz), 0] };
  const step = (start, depth, y) => {
    const thickness = rise + .16;
    parts.box([stairWidth, thickness, depth], at(start + depth / 2, y - thickness / 2), concrete, options);
  };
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
  if (pier) column(parts, pier);
}

// 끊어질 때 접을 면과 걷을 기둥의 버텍스 범위다. 잇따른 범위는 한 번에 보낸다.
function mark(parts, ranges, build) {
  const start = parts.position.length / 3;
  build();
  const end = parts.position.length / 3;
  if (start === end) return;
  if (ranges.at(-1)?.end === start) ranges.at(-1).end = end;
  else ranges.push({ start, end });
}

/** 서 있을 때의 상판과 난간은 원래 길이와 순서 그대로 둔다. 반 칸을 가로지르는 면만 예비 구간도 마련한다. */
function* standing(parts, plan, reserve) {
  const { legs, deckY, halves } = plan;
  const ranges = halves.map(() => ({ move: [], remove: [], cuts: [] }));
  for (const [i, { a, b, spans, posts, columns }] of legs.entries()) {
    const first = !i, last = i === legs.length - 1;
    const cut = spans.length > 1 && { replace: [] };
    const fixed = cut ? cut.replace : ranges[spans[0].index].move;
    mark(parts, fixed, () => plate(parts, a, b, deckY, first, last));
    for (const side of ['l', 'r']) {
      for (const { index, at: [x, z] } of posts[side]) {
        mark(parts, ranges[index].move, () => parts.bar([x, deckY, z], [x, deckY + 1.2, z], .035, rail, steel));
      }
      mark(parts, fixed, () => handrail(parts, a[side], b[side], deckY));
    }
    for (const { index, at } of columns) mark(parts, ranges[index].remove, () => column(parts, at));
    if (i % 4 === 3) yield;
    if (cut) reserve.push(() => {
      cut.first = parts.position.length / 3;
      cut.from = parts.index.length;
      for (const [j, { row, next, index }] of spans.entries()) {
        ranges[index].cuts.push(cut);
        mark(parts, ranges[index].move, () => {
          plate(parts, row, next, deckY, !j && first, j === spans.length - 1 && last);
          for (const side of ['l', 'r']) handrail(parts, row[side], next[side], deckY);
        });
      }
      cut.to = parts.index.length;
      return cut;
    });
  }
  for (const [i, half] of halves.entries()) if (half.stairs) { yield; mark(parts, ranges[i].remove, () => stairs(parts, half.stairs)); }
  return ranges;
}

export const assembleFootbridges = (...args) => drain(footbridgeSteps(...args));

/** 조각의 육교를 한 메시로 짓는다. 육교 하나, 상판 네 변, 계단 하나마다 쉰다. `battle` 이면 끊어질 때 쓸 면을 뒤에 미리 마련한다. */
export function* footbridgeSteps(group, rows, ground, detail, battle = false) {
  if (!rows?.length) return;
  const parts = Parts.streamed(), reserve = [], records = [];
  for (const row of rows) {
    const plan = footPlan(row, ground, true);
    if (!plan) continue;
    records.push({ id: row.id, halves: yield* standing(parts, plan, reserve) });
    yield;
  }
  if (!parts.index.length) return;
  const cuts = battle && [];
  if (battle) for (const [i, build] of reserve.entries()) { cuts.push(build()); if (i % 4 === 3) yield; }
  const mesh = new THREE.Mesh(parts.build({ compact: true }), partsMaterial('Footbridges', detail, [0, 0, 0]));
  mesh.name = 'Footbridges';
  mesh.castShadow = mesh.receiveShadow = true;
  if (battle) {
    mesh.geometry.userData.reserve = cuts;
    group.userData.footbridges = records;
  }
  group.add(mesh);
}
