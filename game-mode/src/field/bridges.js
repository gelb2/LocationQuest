// 시험장의 다리: 지도 자료의 상판 윤곽을 지도와 같은 교각 자리에서 칸으로 나눈다. 칸마다 체력이 있고, 부서진 칸은 가운데가 꺾여 내려앉는다.
// 고가도로 자료가 들어오면 같은 makeDeck 에 윤곽·상판 높이·교각 자리만 넣으면 된다(README).
import * as THREE from '../compat/three.js';
import { boxOf } from '../../../game-map/src/mapped/area-index.js';
import { bridgeRails, deckThickness, railTop } from '../../../game-map/src/mapped/bridge-details.js';
import { bridgeSites } from '../../../game-map/src/mapped/bridge-sites.js';
import { assembleBridgeSupports } from '../../../game-map/src/world-real/bridge-supports.js';
import { GeometryBatch } from '../../../game-map/src/world-real/geometry.js';
import { assembleRoadPaint } from '../../../game-map/src/world-real/roads.js';
import { audio } from '../audio/index.js';
import { late } from '../late.js';
import { scene } from '../scene.js';
import { spawnShockwave } from '../effects/spawn.js';
import { destructibleBuildings, rubbleGroup, spawnBuildingDebris, spawnFloorDustRing } from '../world/buildings.js';
import { field } from './hook.js';
import { gap } from './ground.js';

const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: .95, metalness: .02, side: THREE.DoubleSide });
export const concreteMat = new THREE.MeshStandardMaterial({ color: 0x24231f, roughness: .92, metalness: .03, side: THREE.DoubleSide });
const railMat = new THREE.MeshStandardMaterial({ color: 0x1e2225, roughness: .5, metalness: .55 });

/** 다각형에서 축(dir) 방향 거리가 low..high 인 부분. */
function slice(ring, dir, low, high) {
  let points = ring.slice(0, -1);
  for (const [limit, sign] of [[low, 1], [high, -1]]) {
    const next = [], side = p => sign * (p[0] * dir[0] + p[1] * dir[1] - limit);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length], sa = side(a), sb = side(b);
      if (sa >= 0) next.push(a);
      if (sa * sb < 0) { const t = sa / (sa - sb); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    });
    points = next;
    if (points.length < 3) return undefined;
  }
  return [...points, points[0]];
}

const longest = rails => rails.map(({ start, end }) => [start, end, Math.hypot(end[0] - start[0], end[1] - start[1])]).sort((a, b) => b[2] - a[2])[0];

/** 칸 하나의 절반: 아스팔트 윗면, 콘크리트 옆·밑면, 난간. 가운데를 원점으로 한다. */
function slab(deck, ring, rails, dir, low, high, center, paint) {
  const grp = new THREE.Group(), item = { ring: ring.map(([x, z]) => [x - center[0], z - center[1]]), holes: [] }, top = new GeometryBatch(), side = new GeometryBatch(), metal = new GeometryBatch();
  top.floor(item, () => 0);
  side.floor(item, () => -deckThickness);
  side.walls(item, -deckThickness, 0);
  const bar = (a, b, y, half, tall) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1, nx = dz / length * half, nz = -dx / length * half;
    const p = (q, s, h) => [q[0] + nx * s - center[0], h, q[1] + nz * s - center[1]];
    for (const [s0, h0, s1, h1] of [[-1, y, -1, y + tall], [1, y + tall, 1, y], [-1, y + tall, 1, y + tall], [1, y, -1, y]]) {
      const [a0, a1, b0, b1] = [p(a, s0, h0), p(a, s1, h1), p(b, s0, h0), p(b, s1, h1)];
      metal.triangle(a0, a1, b0); metal.triangle(b0, a1, b1);
    }
  };
  for (const { start, end } of rails) {
    const s0 = start[0] * dir[0] + start[1] * dir[1], s1 = end[0] * dir[0] + end[1] * dir[1];
    if (Math.abs(s1 - s0) < .5) continue;
    const at = s => { const t = (s - s0) / (s1 - s0); return [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t]; };
    const from = Math.max(low, Math.min(s0, s1)), to = Math.min(high, Math.max(s0, s1));
    if (to - from < .3) continue;
    const a = at(from), b = at(to);
    bar(a, b, railTop - .11, .08, .11); bar(a, b, .5, .05, .09);
    for (let s = from + .3; s < to; s += 2.2) { const q = at(s), r = at(s + .14); bar(q, r, 0, .07, railTop); }
  }
  const road = deck.widthM >= 8 ? asphaltMat : concreteMat;
  for (const [batch, mat] of [[top, road], [side, concreteMat], [metal, railMat]]) { const mesh = batch.mesh(mat, { cast: true }); if (mesh) grp.add(mesh); }
  if (paint) for (const { geometry, material } of paint) {
    // 이 절반 위의 차선만 옮겨 담는다.
    const p = geometry.attributes.position.array, kept = [];
    for (let i = 0; i < p.length; i += 9) { const s = (p[i] + p[i + 3] + p[i + 6]) / 3 * dir[0] + (p[i + 2] + p[i + 5] + p[i + 8]) / 3 * dir[1]; if (s >= low && s < high) for (let k = 0; k < 9; k += 3) kept.push(p[i + k] - center[0], p[i + k + 1] - deck.deckY, p[i + k + 2] - center[1]); }
    if (!kept.length) continue;
    const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3)); lines.computeVertexNormals();
    const mesh = new THREE.Mesh(lines, material); mesh.receiveShadow = true; grp.add(mesh);
  }
  return grp;
}

export const group = new THREE.Group();

/** deck: { name, ring, widthM, deckY }, rails: 난간 선, dir: 건너는 방향 단위 벡터, cuts: 교각 자리(dir 방향 거리). */
export function makeDeck(deck, rails, dir, cuts, paint) {
  const along = deck.ring.map(([x, z]) => x * dir[0] + z * dir[1]), ends = [Math.min(...along), ...cuts, Math.max(...along)], out = [];
  for (let i = 0; i + 1 < ends.length; i++) {
    const [low, high] = [ends[i], ends[i + 1]], ring = slice(deck.ring, dir, low, high);
    if (!ring || high - low < .5) continue;
    const points = ring.slice(0, -1), x = points.reduce((s, p) => s + p[0], 0) / points.length, z = points.reduce((s, p) => s + p[1], 0) / points.length;
    const under = Math.max(0, deck.deckY - field.land(x, z));
    // 교량 체력은 시안에 없어 높은 건물의 식(280 + 높이×3.5)에 상판 높이를 넣었다.
    const hp = Math.round(280 + under * 3.5);
    const halves = [[low, (low + high) / 2, 1], [(low + high) / 2, high, -1]].map(([from, to, inner]) => {
      const part = slice(deck.ring, dir, from, to);
      if (!part) return undefined;
      const ps = part.slice(0, -1), center = [0, 1].map(axis => ps.reduce((s, p) => s + p[axis], 0) / ps.length);
      const grp = slab(deck, part, rails, dir, from, to, center, paint);
      grp.position.set(center[0], deck.deckY, center[1]);
      group.add(grp);
      return { grp, center, ring: part, holes: [], box: boxOf({ ring: part }), inner, half: (to - from) / 2 };
    }).filter(Boolean);
    const b = {
      isDeck: true, name: deck.name ?? '이름 없는 다리', part: out.length + 1, deck, deckY: deck.deckY, ring, holes: [], box: boxOf({ ring }), x, z, yaw: -Math.atan2(dir[1], dir[0]), w: high - low, d: deck.widthM,
      baseY: deck.deckY - deckThickness, h: deckThickness, under, isTall: true, isLandmark: false, facadeMat: concreteMat, group: null, coreMesh: null, tiers: [], craters: [], rubbleMesh: null, hitMeshes: [],
      hp, maxHp: hp, damageStage: 0, state: 'intact', shake: 0, hitCooldown: 0, smokeAcc: 0, leanAxis: new THREE.Vector3(1, 0, 0), leanAngle: 0, targetLean: 0, halves, dir,
    };
    b.fall = (push, hit) => breakDeck(b);
    out.push(b);
  }
  return out;
}

const falling = [];

/** 칸이 끊긴다. 두 조각이 가운데부터 꺾여 떨어지고, 올라가 있던 유닛은 받칠 것이 없어져 같이 떨어진다. */
function breakDeck(b) {
  for (const crater of b.craters) rubbleGroup.remove(crater);
  b.craters.length = 0;
  audio.playBuildingCollapse(true);
  late.camShake = Math.min(.65, late.camShake + .36);
  spawnFloorDustRing(b.x, b.deckY, b.z, Math.max(b.w, b.d) * .5, 16);
  spawnBuildingDebris(b.x, b.deckY - 1, b.z, b.w, 1.5, b.d, 24, new THREE.Vector3());
  for (const half of b.halves) {
    const bed = field.land(...half.center), tilt = Math.min(.3, Math.atan2(b.under * .55, half.half * 2));
    falling.push({ b, half, v: 0, angle: 0, tilt: tilt * half.inner, rest: bed + .4 + half.half * Math.sin(tilt) * .9, done: false });
  }
  field.onDeck(b);
}

export function updateDecks(dt) {
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i], { grp, center } = f.half, { dir } = f.b;
    f.v += 9.8 * dt;
    grp.position.y = Math.max(f.rest, grp.position.y - f.v * dt);
    f.angle += (f.tilt - f.angle) * Math.min(1, dt * 3.2);
    // dir 쪽이 내려가는 기울기: 축은 dir 를 왼쪽으로 돌린 수평선이다.
    grp.quaternion.setFromAxisAngle(new THREE.Vector3(dir[1], 0, -dir[0]), f.angle);
    if (grp.position.y > f.rest || Math.abs(f.angle - f.tilt) > .01) continue;
    falling.splice(i, 1);
    f.b.state = 'ruined';
    late.camShake = Math.min(.58, late.camShake + .2);
    spawnFloorDustRing(center[0], f.rest + .4, center[1], f.half.half + f.b.d * .3, 14);
    spawnShockwave({ pos: new THREE.Vector3(center[0], f.rest + .2, center[1]), normal: new THREE.Vector3(0, 1, 0), color: 0x9b958c, r0: 2.5, r1: 18, life: .95, opacity: .5 });
    const slope = Math.tan(f.tilt), { ring, box } = f.half;
    field.slabs.push({ b: f.b, top: (x, z) => x < box[0] || x > box[2] || z < box[1] || z > box[3] || gap(f.half, x, z) > 0 ? -Infinity : f.rest - ((x - center[0]) * dir[0] + (z - center[1]) * dir[1]) * slope });
  }
}

export function* makeBridges(data, ground, mats) {
  const decks = [], sites = bridgeSites(data), water = data.surface.water;
  for (const deck of data.mobility.bridges) {
    yield;
    if (deck.stones) continue;
    const found = bridgeRails(deck, water), rails = found.length ? found : [];
    const way = longest(rails);
    let dir = way ? [(way[1][0] - way[0][0]) / way[2], (way[1][1] - way[0][1]) / way[2]] : [1, 0];
    // 교각 자리는 지도의 pierRows 와 같다: 사진으로 확인한 다리는 기록한 칸 수, 나머지는 난간 길이의 30%와 70%.
    const site = sites.find(item => item.deck === deck), cuts = [];
    if (way && deck.crossesWater && deck.role === 'official_deck_outline' && way[2] > 18) {
      const from = way[0][0] * dir[0] + way[0][1] * dir[1], parts = site ? Array.from({ length: site.spans - 1 }, (_, i) => (i + 1) / site.spans) : [.3, .7];
      cuts.push(...parts.map(part => from + way[2] * part));
    }
    const paint = { children: [], add(mesh) { this.children.push(mesh); } };
    assembleRoadPaint(paint, { mobility: { roads: [], bridges: [deck] } }, ground, mats);
    decks.push(...makeDeck(deck, rails, dir, cuts, paint.children));
  }
  yield;
  assembleBridgeSupports(group, data, ground, data.mobility.bikePaths, { bridge: concreteMat });
  scene.add(group);
  destructibleBuildings.push(...decks);
  return decks;
}

export function restoreDecks(decks) {
  falling.length = 0;
  field.slabs.length = 0;
  for (const b of decks) {
    for (const crater of b.craters) rubbleGroup.remove(crater);
    Object.assign(b, { craters: [], hp: b.maxHp, state: 'intact', damageStage: 0, shake: 0 });
    for (const { grp, center } of b.halves) { grp.position.set(center[0], b.deckY, center[1]); grp.quaternion.identity(); }
  }
}
