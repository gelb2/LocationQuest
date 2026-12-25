// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import * as THREE from 'three';
import { makeBeacon } from './beacon.js';
import { assembleBridges } from './bridges.js';
import { assembleBuildingDetails } from './building-details.js';
import { makeDetailRange } from './detail-range.js';
import { makeGroundCover } from './ground-cover.js';
import { assembleGroundFloors } from './ground-floor.js';
import { makeObjectReflections } from './object-reflections.js';
import { assembleParking } from './parked-cars.js';
import { partsMaterial } from './parts.js';
import { calm, printMaterial } from './print-sheet.js';
import { makeRouteLine } from './route-line.js';
import { clearGlass } from './scenery.js';
import { makeShoreHighlights } from './shore.js';
import { drain } from './steps.js';
import { assembleFixtures } from './street-fixtures.js';
import { assembleStreetObjects } from './street-objects.js';
import { railBedSteps, railSteps } from './street-rails.js';
import { recordSteps } from './street-records.js';
import { siteSteps } from './street-sites.js';
import { assembleWalls } from './street-walls.js';
import { trafficSteps } from './traffic.js';
import { mappedWaterSteps } from './water.js';

/** 조각 하나의 정류장·안내판·간판 글씨가 나눠 쓰는 재질. */
export const streetMaterials = (prints, detail) => ({
  prints, unlit: calm(prints.clone()), cut: Object.assign(calm(prints.clone()), { name: 'Wall letters', alphaTest: .5 }),
  clear: clearGlass(), solid: partsMaterial('Bus stops', detail, [1.8, 2.44, -1.28]),
});

const poles = [[0, 0], [24, 0]].map(point => ({ id: 'rehearsal ' + point, point, toRoad: [0, 1], role: 'utility_pole' }));
const others = ['hydrant', 'traffic_sign'].map(role => ({ id: 'rehearsal ' + role, point: [0, 0], toRoad: [0, 1], role }));

/** 하강이 끝난 뒤에 짓는 거리 소품의 재질을 하나씩 담은 무리. 장면에 숨겨 두고 로딩에서 한 번 그린다. 지도를 닫을 때까지 지우지 않아야 같은 셰이더를 다시 엮지 않는다. */
export function rehearseStreet(detail, shapes, { kept, packed } = {}) {
  const group = new THREE.Group(), picture = document.createElement('canvas');
  picture.width = picture.height = 4;
  const map = new THREE.CanvasTexture(picture);
  map.colorSpace = THREE.SRGBColorSpace;
  const { prints, cut, clear, solid } = streetMaterials(printMaterial(map), detail), used = { 'Bus stops': solid, 'Shelter glass': clear, 'Bus stop names': prints, 'Wall letters': cut };
  assembleFixtures(group, { street: { signals: [...poles, ...others] }, structures: { buildings: [] } }, () => 0, () => false);
  for (const [name, make] of shapes) {
    const mesh = new THREE.InstancedMesh(make(), used[name], 1);
    mesh.castShadow = name === 'Bus stops';
    group.add(mesh);
  }
  const plate = shapes.find(([name]) => name === 'Bus stop names')[1];
  // 여럿을 세운 모형과 재질을 나눠 쓰는 명소의 몸통은 낱개로 그린다(롯데월드타워).
  const body = new THREE.Mesh(shapes.find(([name]) => name === 'Bus stops')[1](), solid);
  body.castShadow = true;
  group.add(new THREE.Mesh(plate(), prints), new THREE.InstancedMesh(plate(), printMaterial(map), 1), body);
  // 명소에 쓴 재질은 전차를 가릴 때 옅어지는 처리가 붙고, 정류장에만 쓴 재질은 붙지 않는다. 이름판은 둘 다 그린다.
  for (const { geometry, material } of group.children) if (material !== prints && material !== clear) geometry.userData.whole = true;
  for (const mesh of group.children) if (mesh.isMesh) { mesh.name = mesh.material.name; mesh.receiveShadow = true; }
  makeDetailRange(group, { kept: kept && (() => {}), packed });
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); material?.map?.dispose(); material?.dispose(); }); } };
}

const span = { id: 'rehearsal bridge', ring: [[0, 0], [24, 0], [24, 10], [0, 10], [0, 0]], holes: [], widthM: 10, deckY: 4, crossesWater: true, source: 'bridges' };
const stream = { ring: [[6, -20], [18, -20], [18, 30], [6, 30], [6, -20]], holes: [] };

/** 강을 건너는 다리 하나. 난간, 상판, 난간 밑의 접촉 음영은 다리가 있는 조각이 설 때 처음 쓰인다. 출발지에 다리가 없으면 전투 중에 셰이더를 엮는다. 쓰는 때와 지우는 때는 `rehearseStreet` 와 같다. */
export function rehearseBridge(mats) {
  const group = new THREE.Group(), shared = new Set(Object.values(mats));
  assembleBridges(group, [span], [stream], mats);
  // 무너진 난간의 조각은 여럿을 한 번에 그리는 도형이 아니라 낱개다.
  const piece = new THREE.Mesh(new THREE.BoxGeometry(), mats.darkMetal);
  piece.castShadow = piece.receiveShadow = true;
  group.add(piece);
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); if (material && !shared.has(material)) material.dispose(); }); } };
}

const lot = (id, phase) => ({ id: 'rehearsal ' + id, role: 'site', ring: [[0, 0], [30, 0], [30, 30], [0, 30], [0, 0]], holes: [], attrs: { phase, state: '공사' } });

const tunnel = [{ id: 'rehearsal tunnel', role: 'tunnel_area', attrs: { NAME: '', HEIG: 6.8 }, ring: [[100, 0], [100, 9], [300, 9], [300, 0], [100, 0]], point: [200, 5] },
  { id: 'rehearsal soundproof tunnel', role: 'tunnel_area', attrs: { NAME: '방음터널', HEIG: 5 }, ring: [[0, 0], [20, 0], [26, 90], [6, 92], [0, 0]], point: [12, 40] }];
const approaches = [[40, 100], [300, 360]].map(([from, to]) => ({ id: 'rehearsal road ' + from, role: 'road_surface', ring: [[from, -10], [from, 40], [to, 40], [to, -10], [from, -10]], holes: [] }));
const hill = x => 30 + Math.max(0, 60 - Math.abs(x - 200) * .6);

/** 공사장 하나, 헐린 터 하나, 산을 지나는 터널과 방음터널 하나씩. 맨흙, 잔해, 터널 입구의 돌과 유리는 이런 자리가 있는 조각이 설 때 처음 쓰인다. 맨흙(`land`)과 잔해의 재질은 모든 조각이 나눠 쓰므로 지우지 않는다. */
export function rehearseSites({ land, concrete, detail }) {
  const group = new THREE.Group(), data = (records, roadSurfaces = []) => ({ street: { records, roadSurfaces, fences: [] }, mobility: { roads: [] }, structures: { buildings: [] } }), ground = () => 0;
  drain(siteSteps(group, data([lot('works', 'construction'), lot('cleared', 'cleared')]), { ground, land, detail }));
  drain(recordSteps(group, data(tunnel, approaches), { ground: hill, concrete, land, detail }));
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); if (material && material !== land && material.name !== 'Site debris') material.dispose(); }); } };
}

const pool = (id, role, x) => ({ id: 'rehearsal ' + id, role, ring: [[x, 0], [x + 20, 0], [x + 20, 20], [x, 20], [x, 0]], holes: [], point: [x + 10, 10] });
const rail = (id, x) => ({ id: 'rehearsal rail ' + id, role: 'rail_line', attrs: { DIVI: 'RRD004' }, path: [[x, 0], [x, 90]] });
const waterside = {
  manifest: { originWgs84: [0, 0], bounds: [-200, -200, 200, 200] }, elevation: { waterY: 0, cols: 2, rows: 2, pitch: 400, origin: [-200, -200], heights: [2, 2, 2, 2] },
  surface: { water: [pool('river', 'river', 0), pool('brook', 'stream', 40)] }, mobility: { bridges: [], roads: [] },
  street: { fences: [{ id: 'rehearsal bank', role: 'revetment', path: [[0, 0], [6, 0]] }], records: [rail('left', 100), rail('right', 101.5)], roadSurfaces: [] },
  structures: { buildings: [{ id: 'rehearsal house', ring: [[60, 60], [90, 60], [90, 90], [60, 90], [60, 60]], holes: [], baseY: 0, heightM: 30 }] },
};

/** 강과 시내, 물가의 거품과 돌, 창과 난간의 반짝임, 전깃줄이 있는 선로 한 줄. 출발지에 강이나 선로가 없으면 동네를 옮길 때 처음 쓰인다.
 * 물과 거품, 반짝임은 직접 쓴 셰이더다. three.js는 그 원문을 쓰는 마지막 재질이 지워지면 원문의 번호를 버리고, 다음 조각에서 새 번호로 또 엮는다. 이 대역이 원문을 지도를 닫을 때까지 갖고 있는다.
 * `mirror` 는 모든 조각이 함께 쓰는 강 거울이다. */
export function rehearseWaterside({ mirror, riverbed, detail, kept, packed }) {
  const group = new THREE.Group(), ground = () => 2;
  const water = drain(mappedWaterSteps(waterside, { reflection: false, mirror, bedColor: riverbed, materialLayers: detail, tiled: true }));
  group.add(...water.meshes, makeShoreHighlights(waterside).mesh, makeObjectReflections(waterside, 1).mesh);
  assembleWalls(group, waterside.street.fences, ground, [], {});
  drain(railSteps(group, drain(railBedSteps(group, waterside, { ground, detail, half: 120 }))));
  makeDetailRange(group, { kept: kept && (() => {}), packed });
  group.visible = false;
  // 물결 그림은 모든 조각이 함께 쓴다. 물이 한 번도 서지 않은 지도에서는 이 대역만 GPU에 올리므로 함께 놓는다.
  const ripples = water.meshes[0].material.uniforms.detailNormals.value;
  return { group, dispose() { water.dispose(); ripples.dispose(); group.traverse(({ geometry, material }) => { geometry?.dispose(); material?.dispose(); }); } };
}

const block = {
  manifest: { bounds: [-300, -300, 300, 300] }, elevation: {}, surface: { green: [], water: [] },
  mobility: { roads: [{ id: 'rehearsal street', role: 'secondary', ring: [[-300, -5], [300, -5], [300, 5], [-300, 5], [-300, -5]], holes: [], centerlines: [[[-300, 0], [300, 0]]] }], bikePaths: [], bridges: [] },
  street: {
    fences: [{ id: 'rehearsal wall', role: 'garden_wall', path: [[0, 20], [6, 20]] }, { id: 'rehearsal fence', role: 'fence', path: [[0, 30], [6, 30]] }], records: [], roadSurfaces: [], crosswalks: [], humps: [],
    lamps: [{ id: 'rehearsal lamp', point: [10, 8], toRoad: [0, -1] }], signals: [{ id: 'rehearsal signal', point: [20, 8], toRoad: [0, -1] }],
    parkingLots: [{ id: 'rehearsal parking', ring: [[-40, 40], [-20, 40], [-20, 60], [-40, 60], [-40, 40]], holes: [], axis: [1, 0], center: [-30, 50], lengthM: 20, widthM: 20 }],
  },
  structures: { buildings: [{ id: 'rehearsal shop', role: 'retail', point: [75, 22], ring: [[60, 10], [90, 10], [90, 34], [60, 34], [60, 10]], holes: [], baseY: 0, heightM: 12, settings: { facade: {} } }] },
};

/** 달리는 차와 세워 둔 차, 가로등과 신호등과 그 불빛, 울타리, 담장, 풀, 가게의 유리와 테두리, 건물의 테두리. 거리에 가까이 가면 짓는 것들이라 투입하거나 탐색으로 나올 때 처음 쓰인다. `mats` 는 모든 조각이 나눠 쓰므로 지우지 않는다. */
export function rehearseBlock({ mats, kept, packed }) {
  const group = new THREE.Group(), ground = Object.assign(() => 0, { levels: () => [0] }), open = () => false, shared = new Set(Object.values(mats));
  drain(trafficSteps(group, block, ground));
  assembleWalls(group, block.street.fences, ground, [], { garden: mats.gardenWall, concrete: mats.bridge }, open);
  assembleStreetObjects(group, { ...block, street: { ...block.street, wallsApart: true } }, ground, mats, [], open);
  assembleParking(group, block, ground, mats.laneWhite, open, null);
  assembleBuildingDetails(group, block, new Set(), open);
  assembleGroundFloors(group, block, ground, new Set(), open);
  makeDetailRange(group, { kept: kept && (() => {}), packed });
  group.add(makeGroundCover(block, ground).mesh);
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); if (!material || shared.has(material)) return; if (material.name !== 'Street walls') { material.map?.dispose(); material.alphaMap?.dispose(); } material.dispose(); }); } };
}

/** 걷는 길의 선과 고른 장소의 표지. 전투 주소로 연 지도는 로딩이 끝난 뒤에 만들어, 탐색으로 나올 때 처음 엮었다. */
export function rehearseMarks() {
  const group = new THREE.Group(), marks = [makeRouteLine(group, { levels: () => [0] }), makeBeacon(group, () => 0)];
  group.visible = false;
  return { group, dispose() { for (const mark of marks) mark.dispose(); } };
}
