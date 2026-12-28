// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 3D 지도가 세우는 명소, 전용 모형, 한옥, 성벽, 계단, 비탈, 터널 입구를 2D 그림으로 옮긴다. 자리와 치수는 3D의 함수에서만 온다.
// 명소와 전용 모형은 그리기 작업자에서만 만든다. 페이지 묶음에는 들어가지 않는다.
import * as THREE from 'three';
import { partsHash } from '../mapped/building-settings.js';
import { recordedWorks } from '../mapped/record-cover.js';
import { roadHeight } from '../mapped/road-height.js';
import { shotsIn } from '../mapped/shots.js';
import { coversRoad, recordsOf } from '../mapped/street-records-of.js';
import { namsanTowerFrom, prepareNamsanBuildings } from '../world-real/buildings.js';
import { assembleHanok, drawVillageSteps, hanokPlans, hanokPrints, townRequest, townSteps, villagePlan } from '../world-real/hanok.js';
import { jongnoInTile } from '../world-real/jongno/here.js';
import { farRoofs } from '../world-real/part-spans.js';
import { assembleSeoul, civicLandmarks, kinds, seoulBuildingSteps, seoulPlans, seoulPrints, standsIn } from '../world-real/seoul-landmarks.js';
import { namsanTowerPlan, namsanTowerSteps, towerSite } from '../world-real/street-buildings/namsan-tower.js';
import { recordSteps } from '../world-real/street-records.js';
import { groundsUnderCoverSteps } from '../world-real/road-covers.js';
import { boardSheet } from './board-sheet.js';
import { crossings } from './crossings.js';
import { dropPart, wallMeans, wallPatterns } from './part-models.js';
import { glows, solidPicture } from './solid-picture.js';
import { streetModels } from './street-models.js';
import { linearToSrgb } from './wall-print.js';

// 색은 도형의 꼭짓점에 있고 재질은 3D 함수에 넘기는 자리만 채운다. 기와와 성돌은 3D 재질(world-real/materials.js)의 바탕색이다.
const paint = new THREE.MeshStandardMaterial({ name: 'Flat landmarks' }), letters = new THREE.MeshBasicMaterial({ name: 'Flat letters' });
const clear = new THREE.MeshBasicMaterial({ color: '#82a5b4' });
const concrete = new THREE.MeshStandardMaterial({ color: '#a9aba6' }), earth = new THREE.MeshStandardMaterial({ name: 'Bare earth' }), turf = [.37, .49, .27];
const town = { hallRoof: new THREE.MeshBasicMaterial({ color: '#555552' }), hallTimber: paint, fortress: new THREE.MeshBasicMaterial({ color: '#9c948a' }) };
/** 켜진 창과 꺼진 창을 가르는 값(world-real/parts.js 의 unlitGlass)과, 탑의 몸통이 밤 조명을 받는 값. */
const shining = .17, flooded = .3;
/** 세모를 이만큼 옮길 때마다 쉰다. 작업 스레드가 그 사이에 다른 그림을 그리고 취소를 듣는다. */
const stride = 4096;

const spot = new THREE.Vector3(), copy = new THREE.Matrix4();
/** 메시 하나를 그림에 놓는다. 여러 단계로 만든 모형은 가장 가까운 단계만 쓴다. 여기서 지은 도형은 끝나거나 취소하면 놓는다. */
function* lay(picture, mesh, shift) {
  const { material, userData } = mesh;
  if (!material.visible || mesh.name === farRoofs || userData.range?.[0] > 0) return;
  const made = userData.make?.();
  try { yield* layFaces(picture, mesh, made ?? mesh.geometry, shift); } finally { made?.dispose(); }
}
/** 도형의 세모를 메시의 자리마다 그림에 놓는다. 유효한 `slot` 과 `uv` 가 있는 벽 세모는 2D 벽 무늬를 입힌다. */
export function* layFaces(picture, mesh, geometry, [dx, dz], patterns = wallPatterns) {
  const { material } = mesh, { index, attributes: { position, color, finish, shaftLight, slot, uv } } = geometry;
  if (!position) return;
  const own = material.color.toArray(), count = (index ?? position).count, tint = new THREE.Color();
  const rgb = [0, 0, 0];
  const wallPaint = slot && uv && patterns && mesh.name !== 'Tunnel earth'
    ? { texels: undefined, size: 0, ua: 0, va: 0, ub: 0, vb: 0, uc: 0, vc: 0, ra: 1, ga: 1, ba: 1, rb: 1, gb: 1, bb: 1, rc: 1, gc: 1, bc: 1 }
    : undefined;
  for (let each = 0; each < (mesh.isInstancedMesh ? mesh.count : 1); each++) {
    // 쉬는 동안 다른 조각이 같은 자리를 쓴다. 행렬은 점을 다 옮길 때까지만 읽는다.
    if (mesh.isInstancedMesh) mesh.getMatrixAt(each, copy); else copy.identity();
    copy.premultiply(mesh.matrixWorld);
    if (mesh.instanceColor) mesh.getColorAt(each, tint); else tint.set(1, 1, 1);
    const shade0 = tint.r * own[0], shade1 = tint.g * own[1], shade2 = tint.b * own[2];
    const points = Array.from({ length: position.count }, (_, at) => { spot.fromBufferAttribute(position, at).applyMatrix4(copy); return [spot.x + dx, spot.y, spot.z + dz]; });
    for (let at = 0; at < count; at += 3) {
      if (at && at % (stride * 3) === 0) yield;
      const a = index ? index.getX(at) : at;
      const b = index ? index.getX(at + 1) : at + 1;
      const c = index ? index.getX(at + 2) : at + 2;
      const rawSlot = slot ? slot.getX(a) : -1;
      const slotIndex = Number.isFinite(rawSlot) ? Math.round(rawSlot) : -1;
      const base = slotIndex >= 0 ? wallMeans[slotIndex] : undefined;
      const lit = material.userData.lit || finish && Math.abs(finish.getZ(a)) > shining;
      const glow = lit ? glows.window : shaftLight && (shaftLight.getX(a) + shaftLight.getX(b) + shaftLight.getX(c)) / 3 > flooded ? glows.flood : glows.none;
      let faceRgb;
      if (mesh.name === 'Tunnel earth') {
        faceRgb = turf;
      } else if (color) {
        rgb[0] = linearToSrgb((color.getX(a) + color.getX(b) + color.getX(c)) / 3 * shade0 * (base ? base[0] : 1));
        rgb[1] = linearToSrgb((color.getY(a) + color.getY(b) + color.getY(c)) / 3 * shade1 * (base ? base[1] : 1));
        rgb[2] = linearToSrgb((color.getZ(a) + color.getZ(b) + color.getZ(c)) / 3 * shade2 * (base ? base[2] : 1));
        faceRgb = rgb;
      } else {
        rgb[0] = linearToSrgb(shade0 * (base ? base[0] : 1));
        rgb[1] = linearToSrgb(shade1 * (base ? base[1] : 1));
        rgb[2] = linearToSrgb(shade2 * (base ? base[2] : 1));
        faceRgb = rgb;
      }
      let surface;
      if (wallPaint && !lit) {
        const texels = patterns.layer(slotIndex);
        if (texels) {
          const ua = uv.getX(a), va = uv.getY(a), ub = uv.getX(b), vb = uv.getY(b), uc = uv.getX(c), vc = uv.getY(c);
          if (Number.isFinite(ua) && Number.isFinite(va) && Number.isFinite(ub) && Number.isFinite(vb) && Number.isFinite(uc) && Number.isFinite(vc)) {
            wallPaint.texels = texels;
            wallPaint.size = patterns.size;
            wallPaint.ua = ua; wallPaint.va = va;
            wallPaint.ub = ub; wallPaint.vb = vb;
            wallPaint.uc = uc; wallPaint.vc = vc;
            if (color) {
              wallPaint.ra = color.getX(a) * shade0; wallPaint.ga = color.getY(a) * shade1; wallPaint.ba = color.getZ(a) * shade2;
              wallPaint.rb = color.getX(b) * shade0; wallPaint.gb = color.getY(b) * shade1; wallPaint.bb = color.getZ(b) * shade2;
              wallPaint.rc = color.getX(c) * shade0; wallPaint.gc = color.getY(c) * shade1; wallPaint.bc = color.getZ(c) * shade2;
            } else {
              wallPaint.ra = wallPaint.rb = wallPaint.rc = shade0;
              wallPaint.ga = wallPaint.gb = wallPaint.gc = shade1;
              wallPaint.ba = wallPaint.bb = wallPaint.bc = shade2;
            }
            surface = wallPaint;
          }
        }
      }
      picture.triangle(points[a], points[b], points[c], faceRgb, glow, surface);
    }
    yield;
  }
}

/** 자리를 찾지 못한 명소는 비워 둔다. 조각의 나머지는 그대로 선다. */
function tried(work) {
  try { return work(); } catch (error) { console.error(error); return undefined; }
}

/** 조각에 서울의 명소가 있으면 그 자리들과 모형이 대신하는 건물의 번호. 자료의 높이를 고치므로 조각마다 한 번만 부른다. */
function seoulHere(data, ground) {
  const { manifest, structures: { buildings } } = data;
  if (!manifest.namsanTower && !jongnoInTile(manifest) && !shotsIn(manifest).some(({ kind }) => kinds.includes(kind))) return undefined;
  const plans = seoulPlans(data, ground);
  return { plans, replaced: standsIn(plans, buildings) };
}
function* seoulModels(group, { plans, replaced }, manifest, ground) {
  const sheet = boardSheet();
  yield* seoulBuildingSteps(group, civicLandmarks(plans), manifest, ground, paint);
  assembleSeoul(group, plans, ground, { solid: paint, sheet, unlit: letters, seoulBoards: seoulPrints(sheet, plans) });
  return replaced;
}

/** 설정이 이름한 전용 모형 한 채. 도형은 조각의 좌표이고 높이는 건물 바닥에서 잰다. */
function partModel(group, item, made) {
  for (const [part, name] of [['parts', 'Parts model '], ['wall', 'Parts wall ']]) if (made[part]) {
    const mesh = new THREE.Mesh(made[part], paint);
    mesh.name = name + item.sourceId;
    mesh.position.y = item.baseY;
    group.add(mesh);
  }
  return [item.id];
}

/** 성문, 누문, 사당, 누각. */
function gateModels(group, plans, ground) {
  const sheet = boardSheet();
  assembleHanok(group, plans, ground, { sheet, prints: letters, solid: paint, boards: hanokPrints(sheet, plans) });
  return plans.map(({ id }) => id).filter(Boolean);
}
/** 한옥 마을, 나머지 한옥과 성벽. `gone` 은 다른 모형이 맡은 건물이다. */
function* townModels(group, data, halls, ground, gone) {
  const village = villagePlan(data), request = townRequest(data, ground, halls, village, gone);
  if (village) yield* drawVillageSteps(group, village, null);
  yield* townSteps(group, data, ground, town, request);
  return data.structures.buildings.filter(({ id, roof }) => roof === 'hanok' && !request.own.has(id)).map(({ id }) => id).concat(village?.id ?? []);
}

/** 계단, 비탈, 터널 입구, 복개도로. 입구의 자리는 땅을 팔 때 자료에 붙은 것을 그대로 쓴다. 복개도로의 윤곽인 건물은 모형이 대신한다. */
function* recordModels(group, data, { terrainAt, uncut, roadAt }) {
  const { street } = data, covers = recordsOf(data).filter(coversRoad);
  yield* recordSteps(group, data, { ground: terrainAt, bare: uncut, travel: roadHeight(data, roadAt), concrete, land: earth, detail: null });
  return covers.length ? [...recordedWorks({ ...data, street: { ...street, records: covers } })] : [];
}

export const landmarks = {
  /** 남산 둘레의 외곽과 높이 교정. 3D처럼 건물 설정보다 먼저 건다. */
  prepare(data, grid) {
    data.manifest.namsanTower = namsanTowerFrom(data.manifest, grid, towerSite);
    prepareNamsanBuildings(data);
  },
  /** 3D와 같은 땅. `lift` 는 다리와 터널 앞에서 땅이 오르내린 높이이고 `boxes` 는 그 자리다. */
  *ground(data, seoul) {
    // 역과 요금소를 그 자리에 띄우고 땅속 상가는 빼야 지상 도로가 이어진다.
    const made = yield* groundsUnderCoverSteps({}, data, seoul);
    const { plain, terrainAt, approach } = made;
    return { ...made, lift: (x, z) => terrainAt(x, z) - plain(x, z), boxes: [...approach.boxes, ...approach.streetPatches] };
  },
  /** 조각의 모형을 그림으로 옮겨 `world` 에 세우는 일을 나눠 한다. 모형 하나를 만들지 못하면 그 자리는 자료의 건물로 남는다.
   * `parts(건물들)` 은 전용 모형을 받는 약속이다(part-models.js). 내놓은 약속은 부른 쪽이 기다렸다가 결과를 돌려준다. */
  *stand(world, data, { grid, shift, seoul, land, parts }) {
    const ids = new Set(), shown = [], pages = [], trees = [], ground = land.terrainAt, { buildings } = data.structures, [dx, dz] = shift;
    /** 모형마다 그림을 따로 옮긴다. 다 옮긴 그림은 칠한 화소만 남으므로 옮기는 중인 큰 배열은 한 채 몫을 넘지 않는다. */
    function* put(make) {
      const group = new THREE.Group(), picture = solidPicture(), meshes = [];
      try {
        const work = make(group), replaced = work.next ? yield* work : work;
        group.updateMatrixWorld(true);
        group.traverse(mesh => { if (mesh.isMesh) meshes.push(mesh); });
        for (const mesh of meshes) yield* lay(picture, mesh, shift);
        for (const page of picture.pages()) pages.push(page);
        for (const id of replaced) ids.add(id);
        return true;
      } catch (error) { console.error(error); return false; } finally {
        // 다 옮겼거나 실패했거나 취소했다. 여러 메시가 함께 쓰는 도형도 한 번만 놓는다.
        const shapes = new Set();
        group.traverse(({ geometry }) => { if (geometry) shapes.add(geometry); });
        group.clear();
        for (const geometry of shapes) geometry.dispose();
      }
    }

    const wanted = seoul ? buildings.filter(item => partsHash(item.settings)) : [], files = wanted.length && parts ? yield parts(wanted) : undefined;
    try {
      // 받지 못한 건물에는 3D처럼 예비 모형이나 자료의 건물이 선다. 명소의 자리는 이 표시를 읽은 뒤에 정한다.
      for (const item of wanted) if (!files?.models.has(item.id)) item.modelMissing = true;
      const tower = seoul && namsanTowerPlan(data, grid), here = seoul && tried(() => seoulHere(land.recorded(), ground));
      if (tower && (yield* put(function* (group) {
        yield* namsanTowerSteps(group, tower, ground, null);
        return [tower.item?.id, tower.relay?.id].filter(Boolean);
      }))) shown.push('타워');
      if (here) yield* put(group => seoulModels(group, here, data.manifest, ground));
      // 명소가 맡은 건물에는 전용 모형을 겹쳐 세우지 않는다.
      for (const item of wanted) if (files?.models.has(item.id) && !ids.has(item.id)) {
        let made;
        try {
          const stood = yield* put(group => { made = files.models.get(item.id)(); return partModel(group, item, made); });
          if (stood) made.trees?.forEach(({ x, y, z, height, variant }, at) => trees.push({ id: item.id + ' ' + at, point: [x + dx, z + dz], y: y + item.baseY, tall: height, pine: !variant }));
        } finally { if (made) dropPart(made); }
      }
    } finally { files?.close(); }

    for (const { id, draw } of streetModels(data)) yield* put(group => { draw(group); return [id]; });
    let fort = false;
    if (buildings.some(({ roof }) => roof === 'hanok')) {
      const halls = tried(() => hanokPlans(data, ground)) ?? [];
      yield* put(group => gateModels(group, halls, ground));
      fort = yield* put(group => townModels(group, data, halls, ground, ids));
    }
    yield* put(group => recordModels(group, data, land));
    shown.push(...(yield* crossings(put, data, land, { solid: paint, prints: letters, clear })));
    world.stand(pages, { ids, kinds: shown, fort, trees });
  },
};
