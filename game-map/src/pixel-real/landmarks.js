// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 3D 지도가 세우는 명소, 성문, 탑, 터널 입구의 모형을 2D 그림으로 옮긴다. 자리와 치수는 3D의 함수에서만 온다.
// 3D 모듈을 부르는 파일은 이것 하나이고 작업 스레드만 부른다. 페이지 묶음에는 들어가지 않는다.
import * as THREE from 'three';
import { partsHash } from '../mapped/building-settings.js';
import { roadHeight } from '../mapped/road-height.js';
import { shotsIn } from '../mapped/shots.js';
import { recordsOf } from '../mapped/street-records-of.js';
import { namsanTowerFrom, prepareNamsanBuildings } from '../world-real/buildings.js';
import { assembleHanok, hanokPlans, hanokPrints } from '../world-real/hanok.js';
import { jongnoInTile } from '../world-real/jongno/here.js';
import { assembleSeoul, assembleSeoulBuildings, civicLandmarks, kinds, seoulPlans, standsIn } from '../world-real/seoul-landmarks.js';
import { drain } from '../world-real/steps.js';
import { namsanTowerMeshes, namsanTowerPlan, towerSite } from '../world-real/street-buildings/namsan-tower.js';
import { recordSteps } from '../world-real/street-records.js';
import { tileGrounds } from '../world-real/tile-grounds.js';
import { glows, solidPicture } from './solid-picture.js';

// 색은 도형의 꼭짓점에 있고 재질은 3D 함수에 넘기는 자리만 채운다. 글자판은 캔버스가 있어야 그려서 2D에는 놓지 않는다.
const paint = new THREE.MeshStandardMaterial({ name: 'Flat landmarks' }), letters = new THREE.MeshBasicMaterial({ name: 'Flat letters' });
const concrete = new THREE.MeshStandardMaterial({ color: '#a9aba6' }), earth = new THREE.MeshStandardMaterial({ name: 'Bare earth' }), turf = [.37, .49, .27];
const sheet = { add: () => [0, 0, 1, 1], quads: () => new THREE.BufferGeometry() };
const screen = value => value <= .0031308 ? value * 12.92 : 1.055 * Math.min(1, value) ** (1 / 2.4) - .055;
/** 켜진 창과 꺼진 창을 가르는 값(world-real/parts.js 의 unlitGlass)과, 탑의 몸통이 밤 조명을 받는 값. */
const shining = .17, flooded = .3;

const spot = new THREE.Vector3(), copy = new THREE.Matrix4();
/** 메시 하나의 세모를 그림에 놓는다. 여러 단계로 만든 모형은 가장 가까운 단계만 쓴다. */
function lay(picture, mesh, [dx, dz]) {
  const { material, userData } = mesh;
  if (material === letters || userData.range?.[0] > 0) return;
  const geometry = userData.make?.() ?? mesh.geometry, { index, attributes: { position, color, finish, shaftLight } } = geometry;
  if (!position) return;
  const own = material.color.toArray(), corner = at => index ? index.getX(at) : at, count = (index ?? position).count, tint = new THREE.Color();
  for (let each = 0; each < (mesh.isInstancedMesh ? mesh.count : 1); each++) {
    if (mesh.isInstancedMesh) mesh.getMatrixAt(each, copy); else copy.identity();
    copy.premultiply(mesh.matrixWorld);
    if (mesh.instanceColor) mesh.getColorAt(each, tint); else tint.set(1, 1, 1);
    const shade = tint.toArray().map((value, at) => value * own[at]);
    const points = Array.from({ length: position.count }, (_, at) => { spot.fromBufferAttribute(position, at).applyMatrix4(copy); return [spot.x + dx, spot.y, spot.z + dz]; });
    for (let at = 0; at < count; at += 3) {
      const [a, b, c] = [corner(at), corner(at + 1), corner(at + 2)], mean = read => (read(a) + read(b) + read(c)) / 3;
      const rgb = mesh.name === 'Tunnel earth' ? turf : color ? [i => color.getX(i), i => color.getY(i), i => color.getZ(i)].map((read, part) => screen(mean(read) * shade[part])) : shade.map(screen);
      const glow = finish && Math.abs(finish.getZ(a)) > shining ? glows.window : shaftLight && mean(i => shaftLight.getX(i)) > flooded ? glows.flood : glows.none;
      picture.triangle(points[a], points[b], points[c], rgb, glow);
    }
  }
}

/** 조각에 선 서울의 명소. 모형이 대신하는 건물의 번호를 돌려준다. */
function seoulModels(group, data, ground) {
  const { manifest, structures: { buildings } } = data;
  if (!manifest.namsanTower && !jongnoInTile(manifest) && !shotsIn(manifest).some(({ kind }) => kinds.includes(kind))) return [];
  // 2D는 전용 모형 묶음(parts:<해시>)을 받지 않는다. 3D가 그 묶음을 받지 못했을 때 세우는 모형을 세운다.
  for (const item of buildings) if (partsHash(item.settings)) item.modelMissing = true;
  const plans = seoulPlans(data, ground), replaced = standsIn(plans, buildings);
  assembleSeoulBuildings(group, civicLandmarks(plans), manifest, ground, paint);
  // 외곽이 있는 명소는 위에서 섰다. 여기에 함께 넘기면 동대문 광장의 사람과 나무까지 선다.
  assembleSeoul(group, plans.filter(({ shells }) => !shells), ground, { solid: paint, sheet, unlit: letters });
  return replaced;
}

/** 성문, 누문, 사당, 누각. */
function hanokModels(group, data, ground) {
  if (!data.structures.buildings.some(({ roof }) => roof === 'hanok')) return [];
  const plans = hanokPlans(data, ground);
  assembleHanok(group, plans, ground, { sheet, prints: letters, solid: paint, boards: hanokPrints(sheet, plans) });
  return plans.map(({ id }) => id).filter(Boolean);
}

/** 터널 입구와 복개도로. 입구의 자리는 땅을 팔 때 자료에 붙은 것을 그대로 쓴다. 계단과 비탈의 기록은 아직 놓지 않는다. */
function tunnelModels(group, data, { terrainAt, uncut, roadAt }) {
  const { street } = data, records = recordsOf(data).filter(({ role }) => role === 'tunnel_area' || role === 'tunnel_line');
  if (!records.length) return [];
  data.street = { ...street, records };
  try { drain(recordSteps(group, data, { ground: terrainAt, bare: uncut, travel: roadHeight(data, roadAt), concrete, land: earth, detail: null })); } finally { data.street = street; }
  return [];
}

export const landmarks = {
  /** 남산 둘레의 외곽과 높이 교정. 3D처럼 건물 설정보다 먼저 건다. */
  prepare(data, grid) {
    data.manifest.namsanTower = namsanTowerFrom(data.manifest, grid, towerSite);
    prepareNamsanBuildings(data);
  },
  /** 3D와 같은 땅. `lift` 는 다리와 터널 앞에서 땅이 오르내린 높이이고 `boxes` 는 그 자리다. */
  ground(data) {
    const made = tileGrounds(data), { plain, terrainAt, approach } = made;
    return { ...made, lift: (x, z) => terrainAt(x, z) - plain(x, z), boxes: [...approach.boxes, ...approach.streetPatches] };
  },
  /** 조각의 모형을 그림으로 옮겨 `world` 에 세운다. 모형 하나를 만들지 못하면 그 자리는 자료의 건물로 남는다. */
  stand(world, data, { grid, shift, seoul, land }) {
    const picture = solidPicture(), ids = new Set(), shown = [], ground = land.terrainAt;
    function put(make) {
      const group = new THREE.Group();
      try {
        const replaced = make(group);
        group.updateMatrixWorld(true);
        group.traverse(mesh => { if (mesh.isMesh) lay(picture, mesh, shift); });
        for (const id of replaced) ids.add(id);
      } catch (error) { console.error(error); }
    }
    const tower = seoul && namsanTowerPlan(data, grid);
    if (tower) put(group => {
      namsanTowerMeshes(group, tower, ground, null);
      shown.push('타워');
      return [tower.item?.id, tower.relay?.id].filter(Boolean);
    });
    if (seoul) put(group => seoulModels(group, data, ground));
    put(group => hanokModels(group, data, ground));
    put(group => tunnelModels(group, data, land));
    world.stand(picture.pages(), { ids, kinds: shown });
  },
};
