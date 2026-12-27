// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import * as THREE from 'three';
import { assembleBuildingDetails, roofSkylineSteps } from './building-details.js';
import { assembleBuildings } from './buildings.js';
import { makeDetailRange } from './detail-range.js';
import { unsent } from './detail-range/boxes.js';
import { ownership } from './geometry.js';
import { assembleGreenhouses } from './greenhouses.js';
import { makeGroundCover } from './ground-cover.js';
import { assembleGroundFloors } from './ground-floor.js';
import { assembleParking } from './parked-cars.js';
import { fieldPaint } from './namsan-fields.js';
import { Parts, partsMaterial } from './parts.js';
import { shaderKind } from './program-ready.js';
import { drain } from './steps.js';
import { assembleStreetObjects } from './street-objects.js';
import { assembleWalls } from './street-walls.js';
import { trafficSteps } from './traffic.js';

const box = (x, z, wide, deep) => [[x, z], [x + wide, z], [x + wide, z + deep], [x, z + deep], [x, z]];
const shape = (id, ring, rest) => ({ id: 'rehearsal ' + id, ring, holes: [], ...rest });
const house = (id, x, rest) => shape(id, box(x, 10, 16, 12), { point: [x + 8, 16], baseY: 0, heightM: 12, floors: 3, use: '근린생활시설', ...rest });
const road = shape('street', box(-240, -6, 480, 12), { role: 'secondary', widthM: 12, centerlines: [[[-240, 0], [0, 0], [240, 0]]] });
const post = (id, x) => ({ id: 'rehearsal ' + id, point: [x, 8], toRoad: [0, -1] });
const fence = { id: 'rehearsal fence', role: 'fence', point: [40, 8], path: [[40, 8], [46, 8]] };
const wall = { id: 'rehearsal wall', role: 'garden_wall', heightM: 1.8, path: [[50, 30], [58, 30]] };

/** 길 하나, 가게 한 채, 그 앞의 시설물. `lit` 이면 가로등과 신호등이 선다. */
const street = (buildings, lit) => ({
  manifest: { bounds: [-240, -240, 240, 240] }, elevation: {}, surface: { water: [], green: [] }, structures: { buildings }, mobility: { roads: [road], bridges: [], bikePaths: [] },
  street: { wallsApart: true, records: [], crosswalks: [], humps: [], roadSurfaces: [shape('road', box(-240, -6, 480, 14), { role: 'road_surface' })],
    lamps: lit ? [post('lamp', 0)] : [], signals: lit ? [post('signal', 8)] : [], fences: [fence],
    parkingLots: lit ? [shape('lot', box(60, 20, 30, 12), { center: [75, 26], axis: [1, 0], widthM: 12, lengthM: 30 })] : [] },
});
const flat = Object.assign(() => 0, { levels: () => [0] }), nobody = () => false, none = new Set();
/** 간판의 재질은 간판 묶음(letters.js)이 로딩에서 따로 준비한다. */
const blankSigns = { take: name => ({ material: new THREE.MeshBasicMaterial({ name, map: new THREE.Texture({ width: 1, height: 1 }) }), release() {} }) };

/** 어느 조각에나 서는 거리 한 구획: 담장, 가로등과 불빛, 울타리, 세운 차와 달리는 차, 풀, 가게, 옥상 띠, 비닐하우스.
 * 출발지 둘레의 조각도 이것들은 화면이 열린 뒤에 붙인다. 로딩에서 엮지 않으면 막이 걷힌 뒤 1초 안에 열여덟 가지를 엮고, 조각이 닫히면 지워져 다음 동네에서 또 엮는다.
 * 조각이 쓰는 함수로 그대로 짓는다. `mats` 의 재질은 모든 조각이 함께 쓰므로 지우지 않는다. */
export function rehearseBlock(mats, { kept, packed } = {}) {
  const group = new THREE.Group(), own = ownership.id;
  const shop = street([house('shop', 0, { role: 'retail', settings: { facade: {} } })], true);
  assembleGroundFloors(group, shop, flat, none, nobody, blankSigns);
  assembleStreetObjects(group, shop, flat, mats, [], nobody);
  // 울타리는 가로등과 재질을 나눠 쓴다. 울타리만 있는 구획에서는 가로등의 처리가 붙지 않아 셰이더가 다르다.
  assembleStreetObjects(group, street([], false), flat, mats, [], nobody);
  const plain = street([house('plain', 0), house('greenhouse', 30, { role: 'greenhouse' })], true);
  assembleBuildings(group, plain.structures.buildings.slice(0, 1), mats, none);
  assembleBuildingDetails(group, plain, none, nobody);
  // 먼 옥상 상자는 조각의 평지붕에 선다. 대역의 건물은 하나만으로 상자가 선다.
  const skyline = drain(roofSkylineSteps([house('flat', 60, { floors: 6, heightM: 20 })], none));
  if (skyline) group.add(skyline);
  assembleGreenhouses(group, plain.structures.buildings);
  assembleParking(group, plain, flat, mats.laneWhite, nobody);
  assembleWalls(group, [wall], flat, [], { garden: mats.gardenWall, concrete: mats.bridge, sloped: true }, nobody);
  group.add(...makeGroundCover(plain, flat).meshes);
  drain(trafficSteps(group, plain, flat, undefined, undefined, { boxes: unsent }));
  // 명소는 한 재질로 낱개로도, 여럿을 한 번에도 그린다. 롯데월드타워가 있는 조각이 그렇다.
  const civic = partsMaterial('Seoul civic buildings', mats.detail, [0, -1000, 0]), hall = new Parts().box([1, 1, 1], [0, 0, 0], '#ffffff').build();
  hall.userData.whole = true;
  const halls = [new THREE.Mesh(hall, civic), new THREE.InstancedMesh(hall, civic, 1)], field = new THREE.Mesh(new THREE.PlaneGeometry(), fieldPaint(new THREE.Texture()));
  halls[1].name = civic.name;
  for (const mesh of [...halls, field]) mesh.receiveShadow = true;
  for (const mesh of halls) mesh.castShadow = true;
  group.add(...halls, field);
  ownership.id = own;
  // 차의 여러 모형처럼 같은 셰이더를 쓰는 것은 하나만 남긴다. 가림 번호는 조각이 주므로 대역에는 없다.
  const kinds = new Map();
  for (const mesh of group.children) { delete mesh.geometry.userData.owners; const kind = shaderKind(mesh); if (!kinds.has(kind)) kinds.set(kind, mesh); }
  group.clear().add(...kinds.values());
  makeDetailRange(group, { kept: kept && (() => {}), packed, boxes: unsent });
  group.visible = false;
  // 외벽 설정이 없는 도시(경기도 광주시)는 `finishes` 가 비어 있다.
  const shared = new Set(Object.values(mats).flat().flatMap(each => each ? [each, each.map, each.alphaMap] : []));
  return { group, dispose() {
    group.traverse(({ geometry, material }) => { for (const own of [geometry, material, material?.map, material?.alphaMap]) if (own && !shared.has(own)) own.dispose(); });
  } };
}
