// 건물마다 붙은 부품 수. 지도가 쓰는 건물 조립 코드(facade-props·ground-floor·building-details)를 그대로 돌려 센다.
// 이 코드들은 건물 하나를 한 걸음(yield)에 처리하므로 걸음 사이에 늘어난 삼각형·상자 수가 그 건물의 부품이다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GeometryBatch, PaintedBatch } from '../../../src/world-real/geometry.js';
import { facadePropSteps, propStride, streetIndex } from '../../../src/world-real/facade-props.js';
import { groundFloorSteps } from '../../../src/world-real/ground-floor.js';
import { buildingDetailSteps } from '../../../src/world-real/building-details.js';
import { roofLists } from '../../../src/world-real/roof-props.js';
import { areaIndex } from '../../../src/mapped/area-index.js';
import { root } from './lib.mjs';

// 서버 쪽에는 화면이 없다. 간판·실내 그림을 그리는 캔버스는 아무것도 하지 않는 것으로 대신한다.
const noop = new Proxy(function () {}, { get: (_, key) => key === Symbol.toPrimitive ? () => 0 : noop, apply: () => noop, set: () => true });
if (!globalThis.document) globalThis.document = { createElement: () => ({ getContext: () => noop, style: {}, width: 0, height: 0, addEventListener() {}, toDataURL: () => '' }) };

// 배치(batch)마다 삼각형 수와 상자(walls 호출) 수를 지금 걸음의 집계표(tally)에만 센다. 집계표를 걸음마다 새로 만들어 메모리가 쌓이지 않는다.
// 색칠 배치의 색과 메시가 된 배치의 재질 이름은 약한 표에 둔다.
const colourOf = new WeakMap(), nameOf = new WeakMap();
let tri = null, box = null;
const bump = (map, key) => { if (map) map.set(key, (map.get(key) ?? 0) + 1); };
{
  const triangle = GeometryBatch.prototype.triangle, walls = GeometryBatch.prototype.walls, mesh = GeometryBatch.prototype.mesh, paint = PaintedBatch.prototype.in;
  GeometryBatch.prototype.triangle = function (...a) { bump(tri, this); return triangle.apply(this, a); };
  GeometryBatch.prototype.walls = function (...a) { bump(box, this); return walls.apply(this, a); };
  GeometryBatch.prototype.mesh = function (material, options) { if (material?.name) nameOf.set(this, material.name); return mesh.call(this, material, options); };
  // in()이 돌려주는 조각의 triangle은 화살표 함수라 조각이 아니라 바탕 배치를 센다. 조각마다 따로 센다.
  PaintedBatch.prototype.in = function (hex) {
    const part = paint.call(this, hex), inner = part.triangle;
    part.triangle = (...a) => { bump(tri, part); return inner(...a); };
    colourOf.set(part, (hex.isColor ? hex : new THREE.Color(hex)).getHexString());
    return part;
  };
}

const hexOf = (file, from) => {
  const src = readFileSync(join(root, 'game-map/src/world-real', file), 'utf8'), at = src.indexOf(from);
  return Object.fromEntries([...src.slice(at, at + 1600).matchAll(/(\w+): \w+\.in\('#([0-9a-fA-F]{6})'\)/g)].map(([, name, hex]) => [name, hex.toLowerCase()]));
};
const floorHex = hexOf('ground-floor.js', 'const trims = new PaintedBatch'), roofHex = hexOf('building-details.js', 'const batches = {');
const drain = steps => { for (;;) { const { done, value } = steps.next(); if (done) return value; } };

const kinds = ['windowFrame', 'guard', 'rail', 'awning', 'pipe', 'unit', 'door', 'shopBay', 'sign', 'roofFixture', 'roof'];
export const partKinds = kinds;

/** 타일 하나에서 `buildings`(구역 안의 건물)마다 부품을 센다. 반환: Map<건물 id, { 부품: 수 }>. */
export function countParts(data, buildings, replaced = new Set()) {
  const built = areaIndex(data.structures.buildings), street = streetIndex(data), faced = () => false;
  const out = new Map(buildings.map(item => [item.id, Object.fromEntries(kinds.map(kind => [kind, 0]))]));

  // 벽에 매다는 부품: 건물 하나씩 같은 코드로. 창틀·띠창·지느러미를 창틀로 센다.
  for (const item of buildings) {
    const lists = drain(facadePropSteps([item], replaced, faced, { ground: () => item.baseY, built, street })), n = kind => lists[kind].length / propStride;
    Object.assign(out.get(item.id), { windowFrame: n('frame') + n('rim') + n('fin') + n('band'), guard: n('guard'), rail: n('rail'), awning: n('hood'), pipe: n('pipe'), unit: n('unit') });
  }

  // 1층 가게 앞·문·간판: 타일 전체를 한 번 돌리고 걸음마다 건물에 나눈다. 건물 사이의 가림도 코드가 그대로 본다.
  // 이 코드는 건물마다(전용 모형 건물도) 걸음 하나를 쓰고, 걸음의 처음에 멈춘다. 첫 호출은 준비까지, 그 뒤 호출 하나가 건물 하나다.
  const queue = [...data.structures.buildings], want = new Set(out.keys());
  const group = new THREE.Group(), steps = groundFloorSteps(group, data, () => -Infinity, replaced, faced), mine = new Map();
  tri = null;
  try { steps.next(); } catch { /* 준비 중 오류 */ }
  for (const item of queue) {
    tri = new Map();
    let step;
    try { step = steps.next(); } catch { step = { done: true }; }
    mine.set(item.id, tri);
    if (step.done && item !== queue.at(-1)) break;
  }
  // 마지막 건물 뒤에는 메시와 재질을 만든다(간판 그림 같은 것). 배치의 재질 이름이 여기서 정해진다.
  tri = new Map();
  try { steps.next(); } catch { /* 재질 준비가 서버에서 안 되는 부분 */ }
  tri = null;
  const doors = new Set(), glass = new Set(), signs = new Set();
  for (const tally of mine.values()) for (const batch of tally.keys()) {
    if (colourOf.get(batch) === floorHex.door) doors.add(batch);
    const name = nameOf.get(batch);
    if (name === 'Shop glass') glass.add(batch); else if (name === 'Shop signs') signs.add(batch);
  }
  const glassMesh = group.children.find(child => child.name === 'Shop glass'), room = glassMesh?.geometry.attributes.room;
  const glassBatch = [...glass][0];
  // 유리창 한 장은 꼭짓점 6개이고 꼭짓점마다 방 종류(0 가게, 1 주차, 2 현관)가 붙는다. 현관 유리는 문으로 센다.
  // 건물 순서대로 유리 삼각형이 쌓이므로 걸음마다 앞 건물들의 삼각형 수를 더해 이 건물의 꼭짓점 범위를 안다.
  let offset = 0, lettered = 0;
  const hung = group.children.find(child => child.name === 'Shop signs')?.geometry.userData.boards.rows ?? [], starts = Array.from({ length: hung.length / 20 }, (_, i) => hung[i * 20]);
  for (const b of data.structures.buildings) {
    const tally = mine.get(b.id);
    if (!tally) continue;
    const sum = batches => { let n = 0; for (const batch of batches) n += tally.get(batch) ?? 0; return n; };
    const glassTri = sum(glass), from = offset * 3, to = (offset + glassTri) * 3;
    offset += glassTri;
    const low = lettered * 3, high = (lettered += sum(signs)) * 3;
    if (!want.has(b.id)) continue;
    const row = out.get(b.id);
    let halls = 0;
    if (room && glassBatch) for (let v = from; v < to; v += 6) if (room.getZ(v) === 2) halls++;
    row.door = sum(doors) / 2 + halls;
    row.shopBay = glassTri / 2 - halls;
    row.sign = starts.filter(at => at >= low && at < high).length;
  }

  // 지붕 설비: 건물 하나씩 같은 코드로. 계단탑·물탱크·화분·천막·실외기 상자, 태양광 판, 낮은 집의 지붕 설비 목록.
  const boxy = new Set(['hut', 'tank', 'pot', 'tarp', 'unit'].map(name => roofHex[name]));
  for (const item of buildings) {
    const lists = roofLists(), triangles = new Map(), boxes = new Map(), parts = [];
    tri = triangles; box = boxes;
    drain(buildingDetailSteps(new THREE.Group(), { ...data, structures: { buildings: [item] } }, replaced, faced, lists));
    tri = box = null;
    let fixtures = 0, edge = 0;
    for (const [part, n] of triangles) { edge += n; if (colourOf.get(part) === roofHex.solar) fixtures += n / 4; }
    for (const [part, n] of boxes) if (boxy.has(colourOf.get(part))) fixtures += n;
    out.get(item.id).roof = edge + lists.parapet.length;
    out.get(item.id).roofFixture = fixtures + (lists.stair.length + lists.cistern.length + lists.condenser.length) / propStride;
  }
  return out;
}
