// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 지도의 건물이 맞고 무너지는 자리. 조각이 설 때 건물마다 윤곽과 높이만 적어 두고, 처음 맞은 한 채를 합친 메쉬에서 지워 같은 모양의 층 묶음으로 바꾼다.
// 층 묶음은 지도가 그 건물을 지을 때 쓴 함수·재질로 만든 벽과 지붕을 층 높이에서 자른 것이다. 붕괴 네 방식과 체력 식은 원본 코드(game-mode/src/world/buildings.js)가 맡는다.
import { Color } from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { ruinView } from './ruin-view.js';
import { borrowLean, returnLean, setLean, upright, wallDamage } from './wall-damage.js';
import { reserveCover } from '../world-real/occlusion.js';
import * as THREE from './three.js';
import { boxOf } from '../mapped/area-index.js';
import { facadeGrid, facadeSkirt, storeys } from '../mapped/facade-grid.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { buildingStyle, districtPalette, hashId } from '../mapped/spatial.js';
import { assembleBuildingDetails, rooftopLists, veilSkyline } from '../world-real/building-details.js';
import { assembleBuildings, assembleFoundations } from '../world-real/buildings.js';
import { cutPointCounts, withCutPoints as quiet } from './cut-points.js';
import { GeometryBatch } from '../world-real/geometry.js';
import { pilotisItems, pilotisSteps } from '../world-real/factory/pilotis.js';
import { drain } from '../world-real/steps.js';
import { hooks } from './hooks.js';
import { litTwin } from './merge.js';
import { batches } from './scene.js';
import { bindPiece, clip, clipEach, cutCollector, cutSource, cutCounts, cutEvictions, giveBack, mountPieces, eachPiece, releaseCuts, soup, watchCuts } from './cut.js';
import { battleWork } from './work.js';
import { wireCrumble } from './crumble.js';
import { looseChunks, ruinBars, ruinChunks, ruinFrame } from './ruin-frame.js';
import { brokenFloor, tornEdge, underside } from './torn.js';
import { clearedKey, place, unplace } from './ground.js';
import { clearModel, cutModel, modelParts, modelled, restoreModel } from './models.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { concreteDebris, debris, bldDmgMat, buildInternalCore, debrisGeo, exposedCoreMat, fallingTiers, fracturedChunks, rebarGeo, rebarMat, refBuildings, rubbleGroup, rubbleMat, winMat } from '../../../game-mode/src/world/buildings.js';
import { camera } from './scene.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';

/** 가장 긴 변에 나란한 상자: 가운데, 폭, 깊이, 방향. */
function turnedBox(ring) {
  let span = 0, yaw = 0;
  for (let i = 1; i < ring.length; i++) {
    const dx = ring[i][0] - ring[i - 1][0], dz = ring[i][1] - ring[i - 1][1], length = Math.hypot(dx, dz);
    if (length > span) { span = length; yaw = -Math.atan2(dz, dx); }
  }
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) { const u = x * cos - z * sin, v = x * sin + z * cos; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { x: u * cos + v * sin, z: -u * sin + v * cos, w: u1 - u0, d: v1 - v0, yaw };
}

/** 조각 안 건물 → 전투가 쓰는 건물. 체력·높은 건물 기준·붕괴 방식 고르기는 원본 registerDestructibleBuilding 의 식이다. 40m부터는 원본의 고층 전도 방식으로 넘어진다. */
function record(tile, item) {
  const [ox, oz] = tile.offset, move = ring => ring.map(([x, z]) => [x + ox, z + oz]), ring = move(item.ring), box = turnedBox(ring), h = item.heightM, isTall = h > 16, hp = isTall ? Math.round(280 + h * 3.5) : Math.round(125 + h * 2.5);
  return {
    name: item.name ?? item.id, id: item.id, key: tile.id + '|' + item.id, item, tile, ring, holes: item.holes.map(move), box: boxOf({ ring }), ...box, baseY: item.baseY, h,
    group: null, pivot: null, coreMesh: null, hitMeshes: [], tiers: [], isTall, isLandmark: false,
    collapseMode: h >= 40 ? 'topple' : ['cake', 'shatter', 'scatter'][Math.abs(Math.round(box.x * 5 + box.z * 3)) % 3],
    hp, maxHp: hp, damageStage: 0, state: 'intact', leanAngle: 0, targetLean: 0, leanAxis: upright,
    shake: 0, hitCooldown: 0, smokeAcc: 0, rubbleMesh: null, craters: [], ruinH: isTall ? 1.1 : .7, pushed: 0, fellAt: -99, cleared: null, push: null,
  };
}

/** 외벽 조각의 상자. 창 한 칸의 폭(2.4m)과 한 층의 높이가 실물 크기로 남도록 칸 수가 다른 세 가지를 둔다. */
const pieceGeos = [1, 2, 3].map(bays => {
  const geometry = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), { uv } = geometry.attributes, count = uv.count, rim = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { uv.setXY(i, uv.getX(i) * bays / facadeGrid.columns, uv.getY(i) / facadeGrid.rows); rim.set([2, 2, .5], i * 3); }
  geometry.setAttribute('rim', new THREE.BufferAttribute(rim, 3));
  return geometry;
});
const pieceGeo = width => pieceGeos[Math.min(2, Math.max(0, Math.round(width / 2.4) - 1))];

// 건물 하나를 떼어 내는 동안 다시 쓰는 것. 지도의 함수가 만든 부품, 자르는 평면, 바닥판을 적는 묶음이다.
const partStock = Array.from({ length: 64 }, () => ({ from: undefined, material: undefined })), partList = [];
const levels = [], planes = [], under = [0, 1, 0, 0], over = [0, -1, 0, 0], halfOnly = [undefined], still = [0, 0, 0], shift = [0, 0, 0];
const floorBatch = new GeometryBatch();
const batchValues = [floorBatch.positions, floorBatch.normals, floorBatch.rimValues, floorBatch.skins, floorBatch.tints, floorBatch.trims, floorBatch.uvs];
function emptyBatch() {
  for (let i = 0; i < batchValues.length; i++) batchValues[i].length = 0;
  floorBatch.low.fill(Infinity);
  floorBatch.high.fill(-Infinity);
  return floorBatch;
}
// 잔해 벽 한 칸의 꺾은 점 셋(거리, 높이)과 삼각형 둘의 모서리.
const bend = new Float64Array(6), turnedAt = [0, 0];

const rubbleColors = new Map([rubbleMat, exposedCoreMat, bldDmgMat].map(mat => [mat, mat.color.clone()]));
let trims;
export function wireRuins(renderer, world) {
  const { mats } = world, book = new Map();   // 건물 열쇠 → 무너진 기록. 조각이 닫혀도 남는다
  const redraw = () => field.shade();
  const view = ruinView(tankRoot.position, world.inDrawReach);
  const walls = wallDamage();
  const { protectedBuilding, protectedAt } = view;
  field.ruinView = view.aim;
  // 지도의 콘크리트는 실제 동네 색에 맞춰 원본 시안보다 어둡다. 잔해도 같은 만큼 낮춘다.
  // 이 재질들은 전투를 다시 만들어도 같은 것이다. 처음 색에서 셈해야 만들 때마다 더 어두워지지 않는다.
  for (const [mat, color] of rubbleColors) mat.color.copy(color).multiplyScalar(.5);
  // 파편은 인스턴스로 그린다. 외벽과 같은 값의 재질을 따로 두어 셰이더를 프레임마다 다시 고르지 않게 한다.
  const shards = new Map(mats.facades.map(mat => [mat, litTwin(mat)]));
  trims = new THREE.MeshStandardMaterial({ name: 'Battle trims', vertexColors: true, roughness: .86 });
  trims.color.setScalar(1);
  world.cover?.prepare([trims, rubbleMat, exposedCoreMat, bldDmgMat, ...shards.values()]);

  /** 조각의 합친 메쉬에서 주인이 `id` 인 구간을 지운다. 지운 좌표는 되돌릴 때 쓴다. */
  function erase(tile, id, wanted, saved) {
    for (const { mesh, at, start, count } of tile.owned?.get(id) ?? []) {
      if (!at.array || !wanted(mesh) || saved?.some(part => part.at === at && part.start === start)) continue;
      saved?.push({ at, start, was: at.array.slice(start * 3, (start + count) * 3) });
      at.array.fill(0, start * 3, (start + count) * 3);
      at.addUpdateRange(start * 3, count * 3);
      at.needsUpdate = true;
    }
  }
  /** 조각에 들어온 메쉬의 구간을 주인별로 모아 둔다. 맞을 때마다 조각 전체를 뒤지지 않는다. */
  function enroll(tile, group) {
    const owned = tile.owned ??= new Map(), seen = new Set();
    group.traverse(mesh => {
      const { geometry } = mesh, owners = geometry?.userData.owners, at = geometry?.attributes.position;
      if (!owners || !at || seen.has(at)) return;
      seen.add(at);
      owners.forEach(([id, start, count], i) => { if (!count) return; if (!owned.has(id)) owned.set(id, []); owned.get(id).push({ mesh, at, start, count, home: geometry.userData.spans?.homes?.[i] }); });
    });
  }
  /** 명소 모형이 들어오면 그 건물의 높이를 모형에 맞춘다. 자료의 높이는 롯데월드타워가 5m 다. 이미 읽은 건물은 모형을 다시 읽는다. */
  function raise(tile, group) {
    // 조각 하나가 수십 부분으로 나뉘어 들어온다. 건물 수천 채는 처음 한 번만 훑는다.
    const { houses = [], replaced } = tile;
    if (tile.special?.houses !== houses || tile.special.count !== houses.length || tile.special.size !== replaced.size) {
      tile.special = { houses, count: houses.length, size: replaced.size, list: houses.filter(modelled) };
    }
    const special = tile.special.list.filter(b => b.state === 'intact' && !b.group);
    if (!special.length) return;
    for (const b of special) if (b.model === null) { b.model = undefined; free(b); }
    const lift = (x, z, top) => {
      const [b] = special.filter(each => field.gap(each, x, z) < 6).sort((p, q) => field.gap(p, x, z) - field.gap(q, x, z));
      if (b && top - b.baseY > b.h) { b.h = top - b.baseY; b.isTall = b.h > 16; }
    };
    group.traverse(({ geometry, position, isInstancedMesh, userData }) => {
      const box = geometry?.boundingBox;
      const { spans } = geometry?.userData ?? {};
      // 묶은 부품 모형은 건물마다, 주인을 적지 않은 명소는 구간마다 상자가 있다.
      const boxes = spans && geometry.userData.whole && (userData.houses ? spans.ownerBoxes : geometry.userData.owners ? undefined : spans.boxes);
      if (boxes) {
        for (let i = 0; i < boxes.length; i += 6) lift((boxes[i] + boxes[i + 3]) / 2 + tile.offset[0], (boxes[i + 2] + boxes[i + 5]) / 2 + tile.offset[1], boxes[i + 4]);
        return;
      }
      if (!box || !geometry.userData.whole || geometry.userData.owners || isInstancedMesh) return;
      const x = (box.min.x + box.max.x) / 2 + position.x + tile.offset[0], z = (box.min.z + box.max.z) / 2 + position.z + tile.offset[1], top = box.max.y + position.y;
      lift(x, z, top);
    });
  }
  const shells = new Set(['facade', 'roof', 'tile', 'foundation']);
  const isShell = mesh => shells.has(mesh.userData.part) || mesh.name === 'Building trims' || mesh.name === 'Building foundations';

  // 한 건물의 층 수는 최고 7개다. 층·골조의 장면 연결은 로딩 중에만 만든다.
  let frames;
  function prepareFrame() {
    const group = new THREE.Group(), pivot = new THREE.Group(), core = buildInternalCore(1, 36, 1);
    // 바닥 파편과 골조가 같은 상자 도형을 공유하면 가림 번호도 다른 건물로 샌다.
    const box = reserveCover(new THREE.BoxGeometry());
    for (const piece of core.children) piece.geometry = box;
    group.userData.unit = true;
    group.visible = false;
    group.add(pivot);
    pivot.add(core);
    const levels = Array.from({ length: 7 }, () => {
      const grp = new THREE.Group();
      grp.userData.unit = true;
      grp.userData.cuts = [];
      pivot.add(grp);
      return grp;
    });
    field.layer(group);
    return { group, pivot, core, levels, box, axis: new THREE.Vector3(), owner: null };
  }
  function retireFrame(frame) {
    const b = frame.owner;
    if (!b) return;
    if (b.state === 'intact' && !swapped.has(b)) unpart(b);
    drop(b);
    if (b.state === 'intact') field.wallCracks.watch(b);
  }
  function borrowFrame(b) {
    const frame = frames.dequeue();
    borrowLean(b, frame.axis);
    b.frame = frame;
    frame.owner = b;
    b.group = frame.group;
    b.group.visible = true;
    b.group.position.set(b.x, b.baseY, b.z);
    b.pivot = frame.pivot;
    b.pivot.quaternion.identity();
    b.coreMesh = buildInternalCore(b.w * .8, b.h, b.d * .8, frame.core);
    b.coreMesh.rotation.y = b.yaw;
    const slabs = Math.max(2, Math.min(7, Math.floor(b.h / 4.8)));
    for (let i = 0; i < 4 + slabs; i++) skipId();
  }

  /** 한 채를 층 묶음으로 떼어 낸다. 층수 나누기는 원본과 같고, 나누는 높이는 그 건물의 층에 맞춘다. */
  function separate(b) {
    if (b.group || b.lasting) return;
    const own = modelOf(b);
    // 지도가 벽을 짓지 않은 자리다. 모형의 부품이 없으면 보통 건물을 대신 세우지 않는다.
    if (b.special && !own) return;
    cutAt = field.clock;
    const { x, z, baseY, h, item, tile } = b, ox = tile.offset[0], oz = tile.offset[1], style = buildingStyle(item);
    shift[0] = ox - x; shift[1] = -baseY; shift[2] = oz - z;
    b.facadeMat = shards.get(mats.facades[style]);
    b.pieceGeo = pieceGeo;
    borrowFrame(b);
    b.hue = hueOf(item);
    const made = cutCollector(trims), raised = pilotisItems([item]);
    if (!own) quiet(() => {
      assembleBuildings(made, raised, mats);
      drain(pilotisSteps(made, raised, mats.roofTile));
      assembleFoundations(made, [item], tile.terrainAt, mats.bridge);
      assembleBuildingDetails(made, { structures: { buildings: raised } }, new Set(), () => false);
    });
    // 층 묶음이 옥상 물건을 갖고 서므로 인스턴스는 감춘다.
    const rooftop = !own && world.roofs && rooftopLists(raised[0]);
    if (rooftop) world.roofs.veil(tile, tile.offset, b.id, rooftop);
    const work = battleWork(), mark = work.mark();
    let parts = own;
    // 인스턴스로 선 명소는 자기 모형을, 보통 건물은 지도의 함수가 만든 벽을 작업 자리에 읽는다.
    if (!parts || parts[0].mesh) {
      parts = partList;
      partList.length = 0;
      for (let i = 0; own && i < own.length; i++) {
        const part = partStock[partList.length];
        part.from = cutModel(own[i], shift, work);
        part.material = own[i].material;
        partList.push(part);
      }
      for (let i = 0; !own && i < made.children.length; i++) {
        const mesh = made.children[i];
        if (!mesh.isMesh) continue;
        const part = partStock[partList.length];
        part.from = soup(mesh, shift, undefined, work);
        part.material = mesh.name === 'Building trims' ? trims : mesh.material;
        partList.push(part);
      }
    }
    const floor = storeys(item).height, count = h >= 60 ? 7 : h >= 40 ? 6 : h >= 26 ? 5 : h > 16 ? 4 : 2;
    levels.length = 0;
    levels.push(-Infinity);
    for (let t = 1; t < count; t++) { const level = t === 1 ? Math.max(1, Math.round(Math.min(4.2, h * .28) / floor)) * floor : Math.round((h / count * t) / floor) * floor; if (level > (levels.at(-1) === -Infinity ? 0 : levels.at(-1)) + .5 && level < h - .5) levels.push(level); }
    levels.push(Infinity);
    const local = { ring: b.ring.map(([px, pz]) => [px - x, pz - z]), holes: b.holes.map(hole => hole.map(([px, pz]) => [px - x, pz - z])) };
    // 낮은 건물은 맞은 쪽과 먼 쪽 두 덩이로도 자른다. 맞은 쪽이 먼저 무너진다.
    const [px, pz] = b.push ?? [Math.sin(b.yaw), Math.cos(b.yaw)], halves = b.isTall ? [null] : [[-px, 0, -pz, 0], [px, 0, pz, 0]];
    let state = hashId('torn' + b.id) % 2147483646 + 1;
    const random = () => (state = state * 16807 % 2147483647) / 2147483647;
    // 깨진 단면은 무너지기 시작할 때 보인다(crumble.js). 떼어 내는 프레임이 길어지지 않게 한 프레임에 하나씩 만든다.
    // 윤곽보다 가는 탑(N서울타워)은 자료에 적힌 높이 위에서 슬래브를 만들지 않는다.
    const tear = (grp, make, foot, level) => b.special && level > item.heightM + 1 || b.tears.push(() => {
      const work = battleWork(), mark = work.mark();
      eachPiece(make(work), trims, [0, foot, 0], mesh => {
        mesh.visible = b.state !== 'intact';
        mesh.userData.torn = true;
        bindPiece(mesh, grp);
        field.layer(mesh);
      });
      work.rewind(mark);
    });
    b.tears = [];
    // 넓은 바닥판은 칸을 넓혀 한 장이 400칸쯤을 넘지 않게 한다.
    const grid = Math.max(b.isTall ? 3 : 6, Math.sqrt(b.w * b.d / 400));
    for (let t = 0; t + 1 < levels.length; t++) for (const half of halves) {
      const side = half ? (u, v) => u * half[0] + v * half[2] >= 0 : undefined;
      const [low, high] = [levels[t], levels[t + 1]], foot = low === -Infinity ? 0 : low, grp = b.frame.levels[b.tiers.length];
      skipId();
      grp.visible = true;
      grp.position.set(0, foot, 0);
      grp.quaternion.identity();
      grp.scale.set(1, 1, 1);
      grp.userData.house = b;
      planes.length = 0;
      if (low > -Infinity) { under[3] = low; planes.push(under); }
      if (high < Infinity) { over[3] = -high; planes.push(over); }
      if (half) planes.push(half);
      still[1] = foot;
      for (let i = 0; i < parts.length; i++) {
        const { from, material } = parts[i];
        clipEach(from, planes, work, part => eachPiece(part, material, still, mesh => {
          bindPiece(mesh, grp);
          world.cover?.add(mesh, true, b.tile, b.id);
        }));
      }
      if (high < Infinity) {
        // 층이 갈라지면 보이는 슬래브 윗면.
        tear(grp, work => brokenFloor(slab(work, local, (u, v) => high - .04 - .55 * Math.abs(Math.sin(u * 1.7 + v * .6) * Math.sin(v * 1.3 - u * .4 + b.yaw)), grid, half), random, work), foot, high);
        tear(grp, work => tornEdge(local, high, 1, b.hue, random, floor, side, undefined, work), foot, high);
      }
      if (low > -Infinity) {
        tear(grp, work => underside(slab(work, local, () => low + .06, undefined, half), work), foot, low);
        tear(grp, work => tornEdge(local, low, -1, b.hue, random, floor, side, undefined, work), foot, low);
      }
      // 원본은 부서진 층의 재질을 회갈색 하나로 바꾼다. 지도의 건물은 그 건물의 벽을 그대로 둔다.
      b.tiers.push({ grp, far: half === halves[1], localY: foot, h: Math.min(h, high) - foot, origMats: [] });
    }
    work.rewind(mark);
    field.wallCracks.open(b);
    if (b.damageStage >= 2) b.coreMesh.visible = true;
    if (b.leanAngle) b.pivot.quaternion.setFromAxisAngle(b.leanAxis, b.leanAngle);
    b.saved = [];
    if (b.special) { erase(tile, item.id, () => true, b.saved); clearModel(b, field.gap); } else erase(tile, item.id, isShell, b.saved);
    world.cover?.add(b.group, true, b.tile, b.id);
    field.separate.push(b);
    redraw();
  }

  /** 윤곽을 채운 바닥판을 작업 자리에 만든다. `half` 가 있으면 그쪽만 남긴다. */
  function slab(work, local, height, spacing, half) {
    const source = quiet(() => { const batch = emptyBatch(); batch.floor(local, height, spacing); return cutSource(batch, mats.bridge); });
    const made = soup(source, undefined, undefined, work);
    if (!half) return made;
    halfOnly[0] = half;
    const cut = clip(made, halfOnly, work);
    if (!cut) throw new RangeError(`절단 작업 자리 부족 ${made.count}`);
    return cut;
  }

  /** 지도가 따로 만든 모형이 선 건물이면 그 모형의 부품. 보통 건물이면 아무것도 주지 않는다. */
  function modelOf(b) {
    if (b.model !== undefined) return b.model;
    if (!modelled(b)) return b.model = null;
    b.special = true;
    const parts = modelParts(b, field.gap);
    if (!parts) return null;
    // 자료의 높이보다 높은 모형(롯데월드타워, 명동대성당 등)은 모형의 높이로 층을 나눈다.
    for (const { from, top } of parts) {
      if (!from) { b.h = Math.max(b.h, top - b.baseY); continue; }
      for (let i = 1; i < from.position.length; i += 3) if (from.position[i] > b.h) b.h = from.position[i];
    }
    if (b.h > 16) b.isTall = true;
    if (parts.length) return b.model = parts;
    // 모형이 아직 다 서지 않았으면 다음에 다시 읽는다. 다 선 조각에서도 부품이 없으면 부수지 않는다.
    if (b.tile.state !== 'built') return null;
    keep(b);
    return b.model = null;
  }
  /** 부술 조각이 없는 자리(땅속 시설 위의 동상, 인스턴스로 선 명소). 포탄과 전차는 막고, 체력은 깎이지 않는다. */
  function keep(b) {
    if (b.lasting) return;
    b.full = b.maxHp;
    Object.assign(b, { lasting: true, hp: Infinity, maxHp: Infinity, hold: Infinity, damageStage: 0, leanAngle: 0, targetLean: 0 });
  }
  /** 조각에 새 모형이 들어오면 다시 읽어 정한다. */
  function free(b) {
    if (!b.lasting) return;
    Object.assign(b, { lasting: false, hp: b.full, maxHp: b.full, hold: undefined });
  }
  /** 떼어 냈지만 무너지지 않고 지나친 건물을(깎인 체력은 남는다) 합친 메쉬로 되돌린다. */
  function unpart(b) {
    for (const { at, start, was } of b.saved ?? []) if (at.array) { at.array.set(was, start * 3); at.addUpdateRange(start * 3, was.length); at.needsUpdate = true; }
    restoreModel(b);
    world.roofs?.unveil(b.tile, b.id);
    b.saved = null;
    swapped.add(b);
    redraw();
  }
  const hues = new Map(districtPalette.map(({ facade }) => [facade, new Color(facade).toArray().map((value, i) => value * .45 + [.2, .187, .168][i] * .55)]));
  /** 잔조각에 칠할 벽 색(선형). */
  function hueOf(item) {
    const paint = districtPalette[buildingStyle(item)].facade;
    return hues.get(paint);
  }
  const ahead = [], around = [];
  /** 45m 안에 든 모형은 부품을 미리 읽고, 달려가는 앞 14m 안의 건물 한 채는 미리 떼어 낸다. 닿거나 무너지는 순간에 하지 않는다. */
  function warm() {
    if (field.tick % 12) return;
    const { x, z } = tankRoot.position, way = Math.sign(late.steeringPolicy.linearVel), sin = Math.sin(tankRoot.rotation.y) * way, cos = Math.cos(tankRoot.rotation.y) * way;
    if (way) for (const b of field.near(x + sin * 10, z + cos * 10, 5, ahead)) if (!b.isDeck && !b.over && !b.lasting && b.state === 'intact' && !b.group && field.gap(b, x + sin * 11, z + cos * 11) < 3) { b.push ??= [sin, cos]; separate(b); return; }
    for (const b of field.near(x, z, 45, around)) if (!b.isDeck && b.state === 'intact' && b.tile.state === 'built' && b.model === undefined && modelled(b)) { modelOf(b); if (b.model !== undefined) return; }
  }

  /** 무너지는 순간: 가게 앞면·간판과 벽에 달린 것까지 지우고 기록에 남긴다. */
  function strip(b) {
    b.bare = true;
    const { tile } = b, [w, n, e, s] = b.box;
    world.props.drop(tile, [w - 1, n - 1, e + 1, s + 1], (x, z) => field.gap(b, x, z) < 1.1 && !field.cellOf(x, z).some(o => o !== b && !o.isDeck && o.state === 'intact' && field.gap(o, x, z) < field.gap(b, x, z)));
  }
  function fall(b) {
    const { tile, item } = b;
    erase(tile, item.id, mesh => !isShell(mesh), b.saved);
    if (!b.bare) strip(b);
    if (b.special) tile.planting?.fell((px, pz) => field.gap(b, px + tile.offset[0], pz + tile.offset[1]) < .2); // 옥상 정원의 나무
    veilSkyline(tile.skyline, item.id, true);
    tile.replaced.add(item.id);
    tile.special = undefined;
    if (!hooks.fallen.has(tile.id)) hooks.fallen.set(tile.id, new Set());
    hooks.fallen.get(tile.id).add(item.id);
    book.set(b.key, b);
    redraw();
  }

  /** 무너진 자리의 잔해: 그 건물의 벽이 한두 층 높이로 들쭉날쭉 남고, 윤곽 안에 벽 조각·슬래브·철근이 쌓인다. */
  const helper = new THREE.Object3D();
  // 제거한 Group과 Mesh의 UUID가 쓰던 난수 차례를 유지한다.
  function skipId() { for (let i = 0; i < 4; i++) Math.random(); }
  let groundParts;
  const wallNames = ['position', 'normal', 'uv', 'rim'], at = [0, 0, 0];
  function clearRubble(b) {
    if (!b.rubbleMesh) return;
    const data = b.rubbleMesh.userData;
    groundParts.clear(data);
    releaseCuts(data);
  }
  function rubble(b) {
    let state = hashId('ruin' + b.id) % 2147483646 + 1;
    const random = () => (state = state * 16807 % 2147483647) / 2147483647;
    skipId();
    const grp = b.floorState ??= { userData: { scraps: [], points: [], cuts: [] } };
    const { item, ring } = b, floor = storeys(item).height;
    let doubled = 0;
    for (let i = 0; i + 1 < ring.length; i++) doubled = doubled + ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    const area = Math.abs(doubled) / 2;
    // 벽의 꼭짓점은 작업 자리에 바로 적는다.
    const work = battleWork(), mark = work.mark(), wall = work.open();
    for (const name of wallNames) wall[name] = work.buffers[name];
    let next = wall.first;
    for (let i = 1; i < ring.length; i++) {
      const [ax, az] = ring[i - 1], [bx, bz] = ring[i], span = Math.hypot(bx - ax, bz - az);
      if (span < 1.2) continue;
      const dx = (bx - ax) / span, dz = (bz - az) / span, bays = Math.max(1, Math.round(span / 2.4)), width = span / bays;
      // 모서리는 높게, 가운데는 낮게 남는다.
      let height = floor * (.5 + random() * .9);
      for (let k = 0; k < bays; k++) {
        const ends = Math.min(k, bays - 1 - k) === 0, top = random() < .26 && !ends ? .25 : floor * (ends ? .6 + random() * (b.isTall ? 1.5 : .7) : .25 + random() * (b.isTall ? 1.1 : .75));
        bend[0] = k * width; bend[1] = height;
        bend[2] = (k + .34 + random() * .3) * width; bend[3] = top * (.6 + random() * .6);
        bend[4] = (k + 1) * width; bend[5] = top;
        for (let q = 2; q < 6; q += 2) {
          const u0 = bend[q - 2], h0 = bend[q - 1], u1 = bend[q], h1 = bend[q + 1];
          work.need(next - wall.first + 6);
          const { position, normal, uv, rim } = work.buffers;
          // 삼각형 둘: 왼쪽 아래, 왼쪽 위, 오른쪽 위 / 왼쪽 아래, 오른쪽 위, 오른쪽 아래.
          for (let corner = 0; corner < 6; corner++, next++) {
            const u = corner === 0 || corner === 1 || corner === 3 ? u0 : u1, y = corner === 0 || corner === 3 || corner === 5 ? -facadeSkirt : corner === 1 ? h0 : h1, to = next * 3;
            position[to] = ax + dx * u; position[to + 1] = b.baseY + y; position[to + 2] = az + dz * u;
            normal[to] = dz; normal[to + 1] = 0; normal[to + 2] = -dx;
            uv[next * 2] = u / facadeGrid.width; uv[next * 2 + 1] = y / floor / facadeGrid.rows;
            rim[to] = span - u; rim[to + 1] = 3; rim[to + 2] = .5;
          }
        }
        height = top;
      }
    }
    const corners = next - wall.first;
    work.seal(wall, corners);
    at[0] = b.x; at[1] = b.baseY; at[2] = b.z;
    eachPiece(wall, mats.facades[buildingStyle(item)], at, walls => {
      walls.position.set(at[0], at[1], at[2]);
      bindPiece(walls, null, grp.userData);
    });
    work.rewind(mark);
    if (corners) skipId();
    const put = (geometry, mat, y, width, height, depth, tilt) => {
      for (let tries = 0; tries < 8; tries++) {
        const [x, z] = field.turned(b, (random() - .5) * b.w * .92, (random() - .5) * b.d * .92);
        if (!containsPoint(b, [x, z])) continue;
        skipId();
        helper.position.set(x, field.land(x, z) + y, z);
        helper.rotation.set((random() - .5) * tilt, random() * Math.PI, (random() - .5) * tilt);
        helper.scale.set(width, height, depth);
        groundParts.put(grp.userData, geometry, mat, helper, mat === b.facadeMat ? b.hue : undefined);
        return;
      }
    };
    const { columns, beams } = ruinFrame(b, floor, random, field.turned, field.land);
    const stand = (geometry, mat, x, y, z, width, height, depth, turn, tilt = 0) => {
      skipId();
      helper.position.set(x, y, z);
      helper.rotation.set(tilt && (random() - .5) * tilt, turn, tilt && (random() - .5) * tilt);
      helper.scale.set(width, height, depth);
      groundParts.put(grp.userData, geometry, mat, helper, undefined);
    };
    for (const [x, z, base, tall] of columns) stand(debrisGeo, exposedCoreMat, x, base + tall / 2, z, .56, tall, .56, b.yaw);
    // 보는 기둥 뒤에 둔다. 궤도는 뒤에 놓인 것부터 부순다.
    for (const [p, q] of beams) stand(debrisGeo, exposedCoreMat, (p[0] + q[0]) / 2, (p[2] + q[2]) / 2 + floor - .17, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]) + .56, .34, .34, Math.atan2(p[1] - q[1], q[0] - p[0]));
    const chunks = ruinChunks(area, columns.length + beams.length), big = Math.min(6.5, Math.sqrt(area) * .45);
    for (let i = 0, loose = 0; i < chunks; i++) {
      const slab = i % 3 === 0, facade = i % 3 === 1, w = big * (slab ? .55 + random() * .45 : .2 + random() * .3), d = big * (slab ? .45 + random() * .4 : .18 + random() * .3);
      // 벽 조각은 한 층 높이의 판이 눕거나 기댄 것이다.
      if (facade) { const wide = 2.4 * (1 + Math.floor(random() * 3)); put(pieceGeo(wide), b.facadeMat ?? shards.get(mats.facades[buildingStyle(item)]), .5 + random() * b.ruinH, wide, floor * .9, .34, 2.6); }
      else if (loose++ < looseChunks) put(debrisGeo, rubbleMat, slab ? .5 + random() * b.ruinH : .25 + random() * .5, w, slab ? .3 + random() * .25 : .5 + random() * b.ruinH, d, .42);
    }
    const bars = Math.min(ruinBars, chunks * .5);
    let used = 0;
    // 철근은 먼저 기둥 머리에 둘씩 꽂는다.
    for (const [x, z, base, tall] of columns) for (let k = 0; k < 2 && used < bars; k++, used++) stand(rebarGeo, rebarMat, x + (k - .5) * .3, base + tall + .35, z, 1.1, .6 + random() * .6, 1.1, 0, .6);
    for (; used < bars; used++) put(rebarGeo, rebarMat, .9 + random(), 1.1, 1.5 + random() * 2.2, 1.1, 1);
    return grp;
  }

  // 건물 번호를 씨앗으로 쓰므로 다시 열어도 잔해 모양이 같다.
  function shelve(b) {
    clearRubble(b);
    drop(b);
    const { id, offset } = b.tile;
    Object.assign(b, { rubbleMesh: null, craters: [], saved: null, model: null, tile: { id, offset, state: 'gone', replaced: new Set() } });
  }
  function regrow(b) {
    if (!b || b.rubbleMesh || b.state !== 'ruined' || b.tile.state === 'gone') return;
    b.rubbleMesh = rubble(b);
    const { cleared } = b, data = b.rubbleMesh.userData, { scraps, points, cuts } = data;
    if (cleared) {
      for (let i = scraps.length - 1; i >= 0; i--) if (cleared.has(clearedKey(points[i * 5], points[i * 5 + 2]))) groundParts.erase(data, i);
      for (const wall of cuts) {
        const at = wall.geometry.attributes.position;
        for (let i = 0; i < wall.geometry.drawRange.count; i += 6) { const k = i * 3; if (!cleared.has(clearedKey(at.array[k] + b.x, at.array[k + 2] + b.z))) continue; for (let c = 0; c < 6; c++) { at.array[k + c * 3] = at.array[k]; at.array[k + c * 3 + 1] = -1e4; at.array[k + c * 3 + 2] = at.array[k + 2]; } }
      }
    }
    redraw();
  }

  wireCrumble();
  const waiting = new Set(), swapped = new Set();
  let cutAt = -1;
  /** 깨진 단면을 하나 만들 건물. 무너지는 건물이 먼저이고, 서 있으면 체력이 절반 아래일 때만 만든다. 단면은 벽보다 버텍스가 많아 떼어 낼 때마다 만들면 벽이 쓸 칸이 남지 않는다. */
  function nextTear() {
    let soon;
    for (const b of field.separate) {
      if (!b.tears?.length) continue;
      if (b.state !== 'intact') return b;
      if (b.hp < b.maxHp * .5) soon ??= b;
    }
    return soon;
  }
  const chunkLimit = 260; // 가라앉은 파편을 이만큼만 남긴다. 원본은 건물 18채라 제한이 없다.
  function drop(b) {
    if (b.tiers.length) field.wallCracks.leave(b);
    for (const tier of b.tiers) { tier.grp.visible = false; tier.grp.userData.house = null; giveBack(tier.grp); }
    if (b.frame?.owner === b) {
      returnLean(b);
      b.frame.group.visible = false;
      b.frame.owner = null;
      frames.release(b.frame);
      b.frame = null;
    }
    Object.assign(b, { stood: null, tiers: [], tears: null, group: null, pivot: null, coreMesh: null });
    swapped.delete(b);
    const at = field.separate.indexOf(b);
    if (at >= 0) field.separate.splice(at, 1);
  }
  /** 건물을 처음 떼어 낼 때는 자르는 코드가 처음 돌아 다음부터의 네 배가 걸린다. 로딩에서 가까운 한 채를 떼었다가 그대로 되돌린다. */
  function rehearseCut(x, z) {
    const b = field.near(x, z, 80, around).find(b => !b.isDeck && !b.lasting && b.state === 'intact' && !b.group && b.tile.state === 'built' && !modelled(b));
    if (!b) return;
    separate(b);
    while (b.tears.length) b.tears.shift()();
    retireFrame(b.frame);
    cutAt = -1;
  }
  // 아직 떼어 내지 않은 채 무너지는 건물은 떼어 내는 프레임과 무너지는 프레임을 가른다. 차례를 기다리는 자리.
  const felled = [], spare = Array.from({ length: 32 }, () => ({ b: null, hit: new THREE.Vector3(), aimed: false, at: -1 }));
  function topple(b, hit) {
    fall(b);
    field.crash(b, hit);
    field.onCollapse(b);
  }
  function release(index) {
    const entry = felled[index];
    for (let i = index + 1; i < felled.length; i++) felled[i - 1] = felled[i];
    felled.pop();
    spare.push(entry);
    topple(entry.b, entry.aimed ? entry.hit : undefined);
  }
  /** 한 프레임에 한 채를 무너뜨리고, 다음 한 채를 떼어 낸다. */
  function advanceFelled() {
    for (let i = 0; i < felled.length; i++) if (felled[i].b.group && felled[i].at !== field.clock) { release(i); break; }
    if (cutAt === field.clock) return;
    for (let i = 0; i < felled.length; i++) if (!felled[i].b.group) { separate(felled[i].b); felled[i].at = field.clock; break; }
  }
  /** 맞은 프레임의 먼지. 무너짐이 다음 프레임에 시작해도 맞은 것이 바로 보인다. */
  function burst(b, hit) {
    const x = hit?.x ?? b.x, y = hit?.y ?? b.baseY + Math.min(4, b.h / 2), z = hit?.z ?? b.z;
    for (let i = 0; i < 6; i++) field.puff(x, y, z, Math.cos(i * 1.047) * 9, 2 + i % 3 * 2, Math.sin(i * 1.047) * 9, 1.6, 8, 2.2, .55, .55);
  }
  Object.assign(field, {
    separate: [], rubble, setLean, rehearseCut,
    /** 건물 축의 점. 배열 하나를 계속 쓰므로 받은 곳에서 바로 읽는다. */
    turned: (b, u, v) => { const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw); turnedAt[0] = b.x + u * cos + v * sin; turnedAt[1] = b.z - u * sin + v * cos; return turnedAt; },
    // 기관포 몇 발로는 떼어 내지 않는다. 체력의 8% 가 깎일 때 층 묶음으로 바꾼다.
    beforeDamage: (b, dmg) => { if (!b.isDeck && !b.group && b.maxHp - b.hp + dmg > b.maxHp * .08) waiting.add(b); },
    /** 밀기 시작한 건물을 층 묶음으로 떼어 낸다. 따로 서야 떨린다. */
    part: b => { if (!b.group) separate(b); },
    /** 한꺼번에 여러 채가 맞으면 한 프레임에 한 채씩 떼어 낸다. 무너지는 건물은 그 자리에서 떼어 낸다. */
    updateRuins(dt) {
      field.updateCrumble(dt);
      if (cutAt !== field.clock) nextTear()?.tears.shift()();
      advanceFelled();
      warm();
      if (cutAt === field.clock) return;
      for (const b of waiting) {
        const ready = b.state === 'intact' && !b.group && b.tile.state !== 'gone';
        // 따로 만든 모형은 읽는 일과 자르는 일을 다른 프레임에 한다.
        if (ready && b.model === undefined && modelled(b) && modelOf(b)) return;
        waiting.delete(b);
        if (ready) { separate(b); return; }
      }
      const returning = field.wallCracks.nextVisible(protectedBuilding);
      if (returning) separate(returning);
    },
    beforeCollapse: (b, dir, hit) => {
      if (b.lasting) return true;
      if (b.isDeck || b.isHalt) { b.state = 'collapsing'; b.fall(dir, hit); return true; }
      // 모형이 선 자리는 부품을 읽은 뒤에 무너뜨린다. 없으면 그대로 둔다.
      if (!b.group && modelled(b) && !modelOf(b)) return true;
      if (dir?.lengthSq() > 1e-4) b.push = [dir.x, dir.z].map(value => value / Math.hypot(dir.x, dir.z));
      b.state = 'collapsing'; b.hp = 0;
      // 이미 떼어 낸 건물은 그 자리에서 무너진다.
      if (b.group || !spare.length) { separate(b); topple(b, hit); return true; }
      const entry = spare.pop();
      entry.b = b; entry.aimed = Boolean(hit); entry.at = -1;
      if (hit) entry.hit.copy(hit);
      felled.push(entry);
      burst(b, hit);
      if (cutAt !== field.clock) { separate(b); entry.at = field.clock; }
      return true;
    },
    finishRuins() {
      for (const b of swapped) {
        drop(b);
        field.wallCracks.watch(b);
      }
    },
    keepRuins: view.keepTile,
    trim() {
      if (!view.aimed) field.ruinView(camera);
      for (const b of field.separate) if (b.state === 'intact' && b.targetLean > 0 && !b.bare) strip(b);
      for (let i = 0; fracturedChunks.length > chunkLimit && i < fracturedChunks.length; i++) {
        const { mesh, settled } = fracturedChunks[i], { x, z } = mesh.position;
        if (!settled || protectedAt(x, z)) continue;
        if (!view.visibleChunk(mesh)) { fracturedChunks[i].recycle(); fracturedChunks.splice(i--, 1); }
      }
      // drop 은 지금 보는 건물만 목록에서 뺀다. 빠지면 같은 자리를 다시 본다.
      for (let i = 0; i < field.separate.length; i++) {
        const b = field.separate[i];
        if (b.state === 'ruined' && b.rubbleMesh) { if (b.ruinDrawn) drop(b); else b.ruinDrawn = true; } else if (b.state === 'intact' && !swapped.has(b) && !b.pushed && !b.bare && !b.targetLean && (!b.special || b.stood) && !protectedBuilding(b)) unpart(b);
        if (field.separate[i] !== b) i--;
      }
    },
    restoreBuildings() {
      walls.clear();
      field.wallCracks.clear();
      waiting.clear();
      while (felled.length) spare.push(felled.pop());
      for (const chunk of fracturedChunks) chunk.recycle();
      for (const tier of fallingTiers) tier.recycle();
      for (const each of concreteDebris) each.recycle();
      fracturedChunks.length = fallingTiers.length = concreteDebris.length = 0;
      const again = new Set();
      const changed = new Set([...field.separate, ...book.values()]);
      for (const tile of field.tiles.values()) for (const b of tile.houses ?? []) if (b.hp < b.maxHp) changed.add(b);
      for (const b of changed) {
        const standing = field.tiles.get(b.tile.id) === b.tile && b.tile.state !== 'gone';
        clearRubble(b);
        restoreModel(b);
        drop(b);
        world.roofs?.unveil(b.tile, b.id);
        veilSkyline(b.tile.skyline, b.id, false);
        // 무너지며 적은 것만 뺀다. 모형이 선 자리의 표시를 지우면 다음에 맞을 때 보통 건물이 선다.
        if (hooks.fallen.get(b.tile.id)?.delete(b.item.id)) b.tile.replaced.delete(b.item.id);
        b.tile.special = undefined;
        // 합친 메쉬가 그대로 서 있으면 지운 좌표를 되돌리고, 조각이 다시 지어졌으면 한 번 더 짓는다. 벽에 달린 것은 다시 지어야 돌아온다.
        if (standing && (book.has(b.key) || b.special) || !standing && field.tiles.has(b.tile.id)) again.add(b.tile.id);
        for (const { at, start, was } of b.saved ?? []) if (standing && at.array) { at.array.set(was, start * 3); at.addUpdateRange(start * 3, was.length); at.needsUpdate = true; }
        Object.assign(b, { rubbleMesh: null, pushed: 0, fellAt: -99, cleared: null, push: null, craters: [], saved: null, bare: false, special: false, model: undefined, hp: b.maxHp, state: 'intact', damageStage: 0, leanAngle: 0, targetLean: 0, shake: 0, hitCooldown: 0, smokeAcc: 0 });
      }
      book.clear(); swapped.clear();
      field.clearCrumble();
      for (const id of again) world.again(id);
      redraw();
    },
    /** 조각에 새로 들어온 것에서 이미 무너진 건물의 몫을 지운다(무너질 때 만드는 중이던 것). */
    joinRuins(tile, group) {
      enroll(tile, group);
      raise(tile, group);
      for (const id of hooks.fallen.get(tile.id) ?? []) {
        erase(tile, id, () => true);
        const b = book.get(tile.id + '|' + id);
        if (b?.special && b.tile === tile) clearModel(b, field.gap, group);
      }
      for (const b of field.separate) if (b.tile === tile && b.state === 'intact' && !swapped.has(b)) {
        erase(tile, b.id, b.special ? () => true : isShell, b.saved);
        if (b.special) clearModel(b, field.gap, group);
      }
    },
    openBuildings(tile) {
      // 길 위에 뜬 시설(mapped/over-road.js)은 포탄만 막는다. 밑으로 전차와 적이 지나간다.
      const { buildings, covers = [] } = tile.data.structures, overhead = new Set(covers);
      tile.houses = [...buildings, ...covers].map(item => {
        const old = book.get(tile.id + '|' + item.id);
        if (old) { old.tile = tile; place(old); regrow(old); if (old.special) { erase(tile, item.id, () => true); clearModel(old, field.gap); } return old; }
        const b = record(tile, item);
        if (overhead.has(item)) { b.over = true; if (item.posts) keep(b); }
        if (walls.open(b)) {
          if (b.pushed || b.targetLean || b.damageStage) waiting.add(b);
          else field.wallCracks.watch(b);
        }
        place(b);
        return b;
      });
    },
    closeBuildings(tile) {
      for (let i = felled.length - 1; i >= 0; i--) if (felled[i].b.tile === tile) { separate(felled[i].b); release(i); }
      for (const b of tile.houses ?? []) {
        unplace(b);
        waiting.delete(b);
        field.wallCracks.forget(b);
        if (b.state === 'collapsing') field.endFall(b);
        if (b.state === 'ruined') shelve(b);
        else if (b.state === 'intact') {
          if (!b.lasting) walls.leave(b);
          if (b.group) {
            drop(b);
          }
        }
      }
      tile.houses = undefined;
    },
    /** 로딩 때 파편의 자리를 잡는다. */
    reservePieces(charred, lifetime) {
      // 이 지도의 외벽을 비추는 재질과 그 묶음은 전투와 함께 놓는다. 가장 먼저 맡겨 잔해와 조각을 모두 거둔 뒤에 돈다.
      const own = [...shards.values(), trims];
      lifetime.defer(() => { for (const mat of own) { batches.releaseMaterial(mat); mat.dispose(); } });
      // 가장 큰 잔해 128곳을 준비한다. 110개 중 외벽 37, 골조 19, 나머지 콘크리트와 철근 40개다.
      frames = new ReusePool(64, prepareFrame, retireFrame);
      field.buildingCounts = () => frames.counts();
      lifetime.defer(() => {
        for (const frame of frames.items) {
          if (frame.owner) drop(frame.owner);
          frame.group.removeFromParent();
          frame.box.dispose();
        }
        frames.clear();
      });
      for (const frame of frames.items) refBuildings.add(frame.group);
      mountPieces(rubbleGroup, lifetime, mats.bridge);
      field.wallCracks.mount(rubbleGroup, lifetime);
      field.cutCounts = cutCounts;
      field.cutEvictions = cutEvictions;
      field.cutWorkCounts = () => battleWork().counts();
      watchCuts(view.inSight);
      lifetime.defer(() => watchCuts(null));
      field.cutPointCounts = cutPointCounts;
      const sites = 128;
      groundParts = field.groundParts = batches.rubblePool(sites * 150);
      lifetime.defer(() => { groundParts.dispose(); if (field.groundParts === groundParts) field.groundParts = null; });
      for (const geometry of pieceGeos) for (const mat of shards.values()) batches.reserve(geometry, mat, 48, true, false, 37 * sites);
      for (const cast of [true, false]) {
        batches.reserve(debrisGeo, rubbleMat, 512, cast, false, cast ? 55 * sites : 512);
        batches.reserve(debrisGeo, exposedCoreMat, 256, cast, false, cast ? 19 * sites : 256);
        batches.reserve(debrisGeo, bldDmgMat, 256, cast);
        batches.reserve(debrisGeo, winMat, 64, cast);
        batches.reserve(rebarGeo, rebarMat, 512, cast, false, cast ? 40 * sites : 512);
      }
      // 바닥 잔해 전체가 한 묶음에 몰려도 모자라지 않는 수에, 멈춘 다른 파편의 몫을 더했다.
      batches.preparePages(96);
      debris.prepare(charred, lifetime);
    },
    trims: () => trims,
  });
  for (const geometry of pieceGeos) geometry.computeBoundingSphere();
}
