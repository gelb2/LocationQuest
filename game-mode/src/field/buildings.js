// 시험장의 건물: 지도의 buildingSteps 로 한 채씩 만든 벽·지붕을 240m 칸마다 한 묶음으로 그리고, 건물마다 묶음 안 버텍스 구간을 적는다.
// 처음 맞은 건물은 그 구간만 지우고 층으로 나눈 독립 메쉬로 바꿔 원본의 파손·붕괴 코드에 넘긴다.
import * as THREE from '../compat/three.js';
import { boxOf } from '../../../game-map/src/mapped/area-index.js';
import { storeys, facadeSkirt } from '../../../game-map/src/mapped/facade-grid.js';
import { containsPoint } from '../../../game-map/src/mapped/polygon-coverage.js';
import { buildingStyle, districtPalette } from '../../../game-map/src/mapped/spatial.js';
import { assembleBuildings, assembleFoundations } from '../../../game-map/src/world-real/buildings.js';
import { GeometryBatch } from '../../../game-map/src/world-real/geometry.js';
import { scene } from '../scene.js';
import { bldBrickMat, bldCurtainMat, bldDmgMat, bldMat, bldOfficetelMat, bldSilverMat, buildInternalCore, concreteDebris, destructibleBuildings, exposedCoreMat, fallingTiers, fracturedChunks, rebarMat, refBuildings, rubbleGroup, rubbleMat } from '../world/buildings.js';
import { field } from './hook.js';

const cellSize = 240;
// 지도의 외벽 무늬 이름 → 원본 시안의 외벽 그림. cols·rows 는 그림 한 장에 든 창 수, shade 는 그림의 평균 색이다.
const walls = {
  brick: { mat: bldBrickMat, cols: 6, rows: 6, shade: '#4a3630' }, stone: { mat: bldMat, cols: 6, rows: 6, shade: '#7c7c78' },
  stucco: { mat: bldOfficetelMat, cols: 5, rows: 6, shade: '#6c7276' }, tile: { mat: bldOfficetelMat, cols: 5, rows: 6, shade: '#6c7276' },
  tower: { mat: bldOfficetelMat, cols: 5, rows: 6, shade: '#6c7276' }, glass: { mat: bldCurtainMat, cols: 8, rows: 8, shade: '#5c6e79' },
  panel: { mat: bldSilverMat, cols: 8, rows: 8, shade: '#b0bac0' },
};
const bay = 2.7; // 창 하나의 폭(m)
const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const rgb = hex => [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
const concrete = [1, 3, 5].map(i => parseInt('#8b826e'.slice(i, i + 2), 16) / 255); // buildings.js 의 concreteAverage 와 같은 값
const styles = districtPalette.map(({ facade, pattern }) => {
  const wall = walls[pattern] ?? walls.stucco, paint = rgb(facade), shade = rgb(wall.shade);
  return { ...wall, tint: paint.map((value, i) => Math.max(.45, Math.min(2.2, value / shade[i])) * .5) };
});
const wallMats = new Map([...new Set(styles.map(style => style.mat))].map(mat => [mat, new THREE.MeshStandardMaterial({ map: mat.map, vertexColors: true, roughness: mat.roughness, metalness: mat.metalness })]));
const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: .04, side: THREE.DoubleSide });
// 시험장은 실제 동네 색에 맞춰 원본보다 어둡다. 잔해와 파편도 같은 만큼 낮춘다(이 화면을 열 때만).
export const dim = () => { for (const mat of [bldMat, bldOfficetelMat, bldBrickMat, bldCurtainMat, bldSilverMat]) mat.color.setScalar(.55); for (const mat of [rubbleMat, exposedCoreMat, bldDmgMat]) mat.color.multiplyScalar(.42); };
const tokens = { roof: { key: 'roof' }, roofTile: { key: 'tile' }, facades: districtPalette.map((_, index) => ({ key: index })) };

/** 지도 함수가 만든 메쉬 하나를 시험장 재질과 색으로 바꾼다. */
function dressed(geometry, key) {
  const { position, normal, uv, color } = geometry.attributes, count = position.count, colors = new Float32Array(count * 3);
  if (typeof key === 'number') {
    const style = styles[key];
    for (let i = 0; i < count; i++) { colors.set(style.tint, i * 3); uv.array[i * 2] *= 12 / (style.cols * bay); uv.array[i * 2 + 1] *= 3 / style.rows; }
  } else if (key === 'foundation') for (let i = 0; i < count; i++) colors.set([.06, .057, .052], i * 3);
  else for (let i = 0; i < count * 3; i++) colors[i] = linear(Math.min(1, color.array[i] * (key === 'tile' ? concrete[i % 3] : 1))) * (key === 'tile' ? .8 : .42);
  return { mat: typeof key === 'number' ? wallMats.get(styles[key].mat) : paintMat, position: position.array, normal: normal.array, uv: uv.array, colors, count };
}

const geometryOf = parts => {
  const count = parts.reduce((sum, part) => sum + part.count, 0), geometry = new THREE.BufferGeometry();
  const position = new Float32Array(count * 3), normal = new Int8Array(count * 4), uv = new Float32Array(count * 2), colors = new Float32Array(count * 3);
  let at = 0;
  for (const part of parts) { position.set(part.position, at * 3); normal.set(part.normal, at * 4); uv.set(part.uv, at * 2); colors.set(part.colors, at * 3); at += part.count; }
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
};

function partsOf(item, ground) {
  const group = { meshes: [], add(mesh) { this.meshes.push(mesh); } };
  assembleBuildings(group, [item], tokens);
  assembleFoundations(group, [item], ground, { key: 'foundation' });
  return group.meshes.map(({ geometry, material }) => ({ key: material.key, ...dressed(geometry, material.key) }));
}

/** 가장 긴 변에 나란한 상자: 가운데, 폭, 깊이, 방향. */
function turnedBox(ring) {
  let span = 0, yaw = 0;
  for (let i = 1; i < ring.length; i++) {
    const dx = ring[i][0] - ring[i - 1][0], dz = ring[i][1] - ring[i - 1][1], length = Math.hypot(dx, dz);
    if (length > span) { span = length; yaw = -Math.atan2(dz, dx); }
  }
  const cos = Math.cos(yaw), sin = Math.sin(yaw), us = ring.map(([x, z]) => x * cos - z * sin), vs = ring.map(([x, z]) => x * sin + z * cos);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)], u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { x: u * cos + v * sin, z: -u * sin + v * cos, w: u1 - u0, d: v1 - v0, yaw };
}

export function* makeBuildings(data, ground) {
  const cells = new Map(), records = [];
  for (const [index, item] of data.structures.buildings.entries()) {
    if (index % 8 === 0) yield;
    const box = turnedBox(item.ring), h = item.heightM, isTall = h > 16, style = styles[buildingStyle(item)];
    // 체력·높은 건물 기준·붕괴 방식 고르기는 원본 registerDestructibleBuilding 의 식 그대로다. 40m부터는 원본의 고층 전도 방식으로 넘어진다.
    const hp = isTall ? Math.round(280 + h * 3.5) : Math.round(125 + h * 2.5);
    const b = {
      name: item.name ?? item.id, id: item.id, item, ring: item.ring, holes: item.holes, box: boxOf(item), ...box, baseY: item.baseY, h,
      group: null, pivot: null, coreMesh: null, hitMeshes: [], tiers: [], isTall, isLandmark: false,
      collapseMode: h >= 40 ? 'topple' : ['cake', 'shatter', 'scatter'][Math.abs(Math.round(box.x * 5 + box.z * 3)) % 3],
      facadeMat: style.mat, hp, maxHp: hp, damageStage: 0, state: 'intact', leanAngle: 0, targetLean: 0, leanAxis: new THREE.Vector3(1, 0, 0),
      shake: 0, hitCooldown: 0, smokeAcc: 0, rubbleMesh: null, craters: [], ruinH: isTall ? 1.1 : .7, ranges: [],
    };
    records.push(b);
    const key = Math.floor(box.x / cellSize) + ',' + Math.floor(box.z / cellSize);
    for (const part of partsOf(item, ground)) {
      const slot = key + '|' + part.mat.uuid;
      if (!cells.has(slot)) cells.set(slot, { mat: part.mat, parts: [], count: 0 });
      const cell = cells.get(slot);
      b.ranges.push({ cell, start: cell.count, count: part.count });
      cell.parts.push(part); cell.count += part.count;
    }
  }
  for (const cell of cells.values()) {
    yield;
    cell.mesh = new THREE.Mesh(geometryOf(cell.parts), cell.mat);
    cell.mesh.castShadow = cell.mesh.receiveShadow = true;
    cell.parts = null;
    refBuildings.add(cell.mesh);
  }
  destructibleBuildings.push(...records);
  return records;
}

/** 묶음에서 이 건물의 버텍스를 지우거나(면적 0) 되돌린다. */
function show(b, on) {
  for (const range of b.ranges) {
    const at = range.cell.mesh.geometry.attributes.position, from = range.start * 3, size = range.count * 3;
    if (on) { if (range.kept) at.array.set(range.kept, from); range.kept = null; }
    else if (!range.kept) { range.kept = at.array.slice(from, from + size); at.array.fill(0, from, from + size); }
    at.addUpdateRange(from, size);
    at.needsUpdate = true;
  }
}

/** 한 채를 원본 파괴 코드가 다루는 모양(층 묶음)으로 떼어 낸다. 층수 나누기는 원본과 같다. */
function separate(b) {
  if (b.group) return;
  const { x, z, baseY, h, item } = b, local = { ...item, ring: item.ring.map(([px, pz]) => [px - x, pz - z]), holes: item.holes.map(hole => hole.map(([px, pz]) => [px - x, pz - z])), baseY: 0 };
  b.group = new THREE.Group(); b.group.position.set(x, baseY, z);
  b.pivot = new THREE.Group(); b.group.add(b.pivot);
  b.coreMesh = buildInternalCore(b.w * .8, h, b.d * .8);
  b.coreMesh.rotation.y = b.yaw;
  b.pivot.add(b.coreMesh);
  const whole = partsOf(item, field.land).map(part => {
    for (let i = 0; i < part.count; i++) { part.position[i * 3] -= x; part.position[i * 3 + 1] -= baseY; part.position[i * 3 + 2] -= z; }
    return part;
  });
  const style = buildingStyle(item), count = h >= 26 ? 4 : h >= 15 ? 3 : 2, podium = Math.min(4.2, h * .28), each = (h - podium) / (count - 1);
  for (let t = 0; t < count; t++) {
    const low = t ? podium + each * (t - 1) : 0, high = t ? low + each : podium, grp = new THREE.Group(), meshes = [];
    const face = new GeometryBatch();
    face.walls(local, t ? low : -facadeSkirt, high, { base: 0, height: storeys(item).height });
    const add = parts => {
      for (const part of parts) for (let i = 0; i < part.count; i++) part.position[i * 3 + 1] -= low;
      const mesh = new THREE.Mesh(geometryOf(parts), parts[0].mat);
      mesh.castShadow = mesh.receiveShadow = true;
      grp.add(mesh); meshes.push({ mesh, mat: mesh.material });
    };
    add([dressed(face.mesh({}).geometry, style)]);
    if (t === count - 1) add(whole.filter(part => part.key === 'roof' || part.key === 'tile'));
    else {
      // 층이 갈라지면 보이는 슬래브 윗면.
      const slab = new GeometryBatch(); slab.floor(local, () => high - .02);
      const geometry = slab.mesh({}).geometry, colors = new Float32Array(geometry.attributes.position.count * 3).fill(.04);
      add([{ mat: paintMat, position: geometry.attributes.position.array, normal: geometry.attributes.normal.array, uv: geometry.attributes.uv.array, colors, count: geometry.attributes.position.count }]);
    }
    if (!t) { const foot = whole.filter(part => part.key === 'foundation'); if (foot.length) add(foot); }
    grp.position.y = low;
    b.pivot.add(grp);
    b.tiers.push({ grp, localY: low, h: high - low, origMats: meshes });
  }
  show(b, false);
  refBuildings.add(b.group);
  field.separate.push(b);
}

/** 무너진 자리의 잔해: 윤곽 안에 흩어진 덩어리·슬래브·철근을 재질마다 한 메쉬로 합친다. */
const cube = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), rod = new THREE.CylinderGeometry(.06, .06, 1, 5).toNonIndexed();
function rubble(b) {
  const grp = new THREE.Group(), lists = new Map([[exposedCoreMat, []], [rubbleMat, []], [rebarMat, []]]), helper = new THREE.Object3D();
  const area = Math.abs(b.ring.slice(1).reduce((sum, p, i) => sum + b.ring[i][0] * p[1] - p[0] * b.ring[i][1], 0)) / 2;
  const spot = () => {
    for (let tries = 0; tries < 8; tries++) {
      const [x, z] = field.turned(b, (Math.random() - .5) * b.w * .92, (Math.random() - .5) * b.d * .92);
      if (containsPoint(b, [x, z])) return [x, z];
    }
    return [b.x, b.z];
  };
  const put = (mat, base, y, sx, sy, sz, tilt) => {
    const [x, z] = spot();
    helper.position.set(x, field.land(x, z) + y, z);
    helper.rotation.set((Math.random() - .5) * tilt, Math.random() * Math.PI, (Math.random() - .5) * tilt);
    helper.scale.set(sx, sy, sz);
    helper.updateMatrix();
    lists.get(mat).push(base.clone().applyMatrix4(helper.matrix));
  };
  const chunks = Math.round(THREE.MathUtils.clamp(area / 9, 12, 150)), big = Math.min(6.5, Math.sqrt(area) * .45);
  for (let i = 0; i < chunks; i++) {
    const slab = i % 3 === 0, w = big * (slab ? .55 + Math.random() * .45 : .2 + Math.random() * .3), d = big * (slab ? .45 + Math.random() * .4 : .18 + Math.random() * .3);
    put(i % 4 === 0 ? exposedCoreMat : rubbleMat, cube, slab ? .5 + Math.random() * b.ruinH : .25 + Math.random() * .5, w, slab ? .35 + Math.random() * .25 : .5 + Math.random() * b.ruinH, d, .42);
  }
  for (let i = 0; i < Math.min(40, chunks * .5); i++) put(rebarMat, rod, .9 + Math.random(), 1.1, 1.5 + Math.random() * 2.2, 1.1, 1);
  for (const [mat, list] of lists) {
    if (!list.length) continue;
    const count = list.reduce((sum, g) => sum + g.attributes.position.count, 0), geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const out = new Float32Array(count * size); let at = 0;
      for (const g of list) { out.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      geometry.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    grp.add(mesh);
  }
  rubbleGroup.add(grp);
  return grp;
}

const chunkLimit = 260; // 가라앉은 파편을 이만큼만 남긴다. 원본은 건물 18채라 제한이 없다.

export function wireBuildings(records) {
  field.separate = [];
  field.turned = (b, u, v) => { const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw); return [b.x + u * cos + v * sin, b.z - u * sin + v * cos]; };
  field.rubble = rubble;
  field.beforeDamage = b => { if (!b.isDeck) separate(b); };
  field.beforeCollapse = (b, dir, hit) => {
    if (b.isDeck) { b.state = 'collapsing'; b.fall(dir, hit); return true; }
    separate(b);
    field.ruins.push(b);
    field.onCollapse(b);
    return false;
  };
  field.trim = () => {
    for (let i = 0; fracturedChunks.length > chunkLimit && i < fracturedChunks.length; i++) if (fracturedChunks[i].settled) { rubbleGroup.remove(fracturedChunks[i].mesh); fracturedChunks.splice(i--, 1); }
    for (let i = field.separate.length - 1; i >= 0; i--) {
      const b = field.separate[i];
      if (b.state !== 'ruined' || fallingTiers.some(tier => tier.building === b)) continue;
      // 다 가라앉은 층은 다시 쓰지 않는다. 복구할 때 묶음 안의 원래 버텍스를 되돌린다.
      for (const tier of b.tiers) { tier.grp.removeFromParent(); tier.grp.traverse(part => part.geometry?.dispose()); }
      b.tiers = []; b.group.removeFromParent(); b.group = b.pivot = b.coreMesh = null;
      field.separate.splice(i, 1);
    }
  };
  field.restoreBuildings = () => {
    for (const chunk of fracturedChunks) rubbleGroup.remove(chunk.mesh);
    for (const piece of concreteDebris) scene.remove(piece.mesh);
    fracturedChunks.length = fallingTiers.length = concreteDebris.length = 0;
    for (const b of records) {
      if (b.state === 'intact' && !b.group) continue;
      for (const tier of b.tiers) tier.grp.removeFromParent();
      b.group?.removeFromParent();
      b.rubbleMesh?.removeFromParent();
      for (const crater of b.craters) rubbleGroup.remove(crater);
      Object.assign(b, { group: null, pivot: null, coreMesh: null, rubbleMesh: null, tiers: [], craters: [], hp: b.maxHp, state: 'intact', damageStage: 0, leanAngle: 0, targetLean: 0, shake: 0, hitCooldown: 0, smokeAcc: 0 });
      show(b, true);
    }
    field.separate.length = field.ruins.length = 0;
  };
}
