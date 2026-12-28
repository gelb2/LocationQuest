// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import * as THREE from 'three';
import { assembleBridges } from './bridges.js';
import { makeDetailRange } from './detail-range.js';
import { unsent } from './detail-range/boxes.js';
import { makeObjectReflections } from './object-reflections.js';
import { partsMaterial } from './parts.js';
import { calm, printMaterial } from './print-sheet.js';
import { clearGlass, farPrint } from './scenery.js';
import { makeShoreHighlights } from './shore.js';
import { drain } from './steps.js';
import { assembleFixtures } from './street-fixtures.js';
import { railBedSteps, railSteps } from './street-rails.js';
import { recordSteps } from './street-records.js';
import { siteSteps } from './street-sites.js';
import { towerStandIn } from './street-buildings/namsan-tower.js';
import { assembleWalls } from './street-walls.js';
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
  const { prints, cut, clear, solid } = streetMaterials(printMaterial(map), detail), far = farPrint(cut), used = { 'Bus stops': solid, 'Shelter glass': clear, 'Bus stop names': prints, 'Wall letters': cut, 'Impostor parkPiece': far };
  assembleFixtures(group, { street: { signals: [...poles, ...others] }, structures: { buildings: [] } }, () => 0, () => false);
  for (const [name, make] of shapes) {
    const mesh = new THREE.InstancedMesh(make(), used[name], 1);
    mesh.castShadow = name === 'Bus stops';
    group.add(mesh);
  }
  const plate = shapes.find(([name]) => name === 'Bus stop names')[1];
  group.add(new THREE.Mesh(plate(), prints), new THREE.InstancedMesh(plate(), printMaterial(map), 1));
  // 명소에 쓴 재질은 전차를 가릴 때 옅어지는 처리가 붙고, 정류장에만 쓴 재질은 붙지 않는다. 이름판은 둘 다 그린다. 먼 글자판에는 붙지 않는다. 오려 내지 않는 먼 글자판은 정류장 이름판과 셰이더가 같아 따로 두지 않는다.
  for (const { geometry, material } of group.children) if (material !== prints && material !== clear && material !== far) geometry.userData.whole = true;
  // 먼 글자판은 메시의 이름이 재질과 다르다(scenery.js 의 lettered). 이름으로 골라 점묘를 붙인다.
  for (const mesh of group.children) if (mesh.isMesh) { mesh.name = mesh.material === far ? 'Impostor parkPiece names' : mesh.material.name; mesh.receiveShadow = true; }
  makeDetailRange(group, { kept: kept && (() => {}), packed, boxes: unsent });
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); material?.map?.dispose(); material?.dispose(); }); } };
}

const span = { id: 'rehearsal bridge', ring: [[0, 0], [24, 0], [24, 10], [0, 10], [0, 0]], holes: [], widthM: 10, deckY: 4, crossesWater: true, source: 'bridges' };
const stream = { ring: [[6, -20], [18, -20], [18, 30], [6, 30], [6, -20]], holes: [] };

/** 강을 건너는 다리 하나와 징검돌 하나. 난간, 상판, 난간 밑의 접촉 음영은 다리가 있는 조각이 설 때 처음 쓰인다. 출발지에 다리가 없으면 전투 중에 셰이더를 엮는다. 쓰는 때와 지우는 때는 `rehearseStreet` 와 같다. */
export function rehearseBridge(mats, { kept, packed } = {}) {
  const group = new THREE.Group(), shared = new Set(Object.values(mats));
  assembleBridges(group, [span], [stream], mats);
  // 무너진 난간의 조각은 여럿을 한 번에 그리는 도형이 아니라 낱개다.
  const piece = new THREE.Mesh(new THREE.BoxGeometry(), mats.fallenMetal), stone = new THREE.InstancedMesh(new THREE.BoxGeometry(), mats.stone, 1);
  stone.name = 'Stepping stones';
  for (const mesh of [piece, stone]) mesh.castShadow = mesh.receiveShadow = true;
  group.add(piece, stone);
  // 난간과 징검돌은 거리마다 고르는 묶음이라 점묘가 든 셰이더로 그린다(detail-range).
  makeDetailRange(group, { kept: kept && (() => {}), packed, boxes: unsent });
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); if (material && !shared.has(material)) material.dispose(); }); } };
}

const lot = (id, phase) => ({ id: 'rehearsal ' + id, role: 'site', ring: [[0, 0], [30, 0], [30, 30], [0, 30], [0, 0]], holes: [], attrs: { phase, state: '공사' } });

const tunnel = [{ id: 'rehearsal tunnel', role: 'tunnel_area', attrs: { NAME: '', HEIG: 6.8 }, ring: [[100, 0], [100, 9], [300, 9], [300, 0], [100, 0]], point: [200, 5] },
  { id: 'rehearsal soundproof tunnel', role: 'tunnel_area', attrs: { NAME: '방음터널', HEIG: 5 }, ring: [[0, 0], [20, 0], [26, 90], [6, 92], [0, 0]], point: [12, 40] }];
const approaches = [[40, 100], [300, 360]].map(([from, to]) => ({ id: 'rehearsal road ' + from, role: 'road_surface', ring: [[from, -10], [from, 40], [to, 40], [to, -10], [from, -10]], holes: [] }));
const hill = x => 30 + Math.max(0, 60 - Math.abs(x - 200) * .6);

/** 공사장 하나, 헐린 터 하나, 산을 지나는 터널과 방음터널 하나씩. 맨흙, 잔해, 터널 입구의 돌과 유리는 이런 자리가 있는 조각이 설 때 처음 쓰인다. 맨흙(`land`)과 잔해의 재질은 모든 조각이 나눠 쓰므로 지우지 않는다. */
export function rehearseSites({ land, concrete, detail, kept, packed }) {
  const group = new THREE.Group(), data = (records, roadSurfaces = []) => ({ street: { records, roadSurfaces, fences: [] }, mobility: { roads: [] }, structures: { buildings: [] } }), ground = () => 0;
  drain(siteSteps(group, data([lot('works', 'construction'), lot('cleared', 'cleared')]), { ground, land, detail }));
  drain(recordSteps(group, data(tunnel, approaches), { ground: hill, concrete, land, detail }));
  makeDetailRange(group, { kept: kept && (() => {}), packed, boxes: unsent });
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); if (material && material !== land && material.name !== 'Site debris') material.dispose(); }); } };
}

/** 셰이더를 따로 쓰는 명소. N서울타워가 있는 조각은 전차가 가까이 가거나 시선을 돌릴 때 처음 선다. */
export function rehearseLandmarks(detail) {
  const group = new THREE.Group(), tower = towerStandIn(detail);
  // 명소의 모형에는 전차를 가릴 때 옅어지는 처리가 붙는다.
  tower.geometry.userData.whole = true;
  group.add(tower);
  group.visible = false;
  return { group, dispose() { tower.geometry.dispose(); tower.material.dispose(); } };
}

/** 그림자용 셰이더의 모든 조합. three.js는 투명하게 오려 내지 않는 물체 모두에 그림자용 재질 하나를 나눠 쓴다. 셰이더는 한 번에 여럿 그리는지, 색이 저마다인지가 바뀔 때만 다시 고르고, 그때 온 물체의 그림 유무와 면을 따른다.
 * 어느 조합이 나올지는 그리는 차례가 정하므로 물체를 하나씩 준비해서는 다 채우지 못한다. 본 화면에도 그림자용 재질을 써서 셰이더가 더 생기지 않게 한다. */
export function rehearseShadows() {
  const group = new THREE.Group(), shape = new THREE.BoxGeometry(), map = new THREE.DataTexture(new Uint8Array(4), 1, 1), paints = [];
  map.needsUpdate = true;
  for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) for (const picture of [null, map]) paints.push(new THREE.MeshDepthMaterial({ side, map: picture }));
  for (const material of paints) {
    material.shadowSide = material.side;
    const each = new THREE.Mesh(shape, material), many = new THREE.InstancedMesh(shape, material, 1), tinted = new THREE.InstancedMesh(shape, material, 1);
    tinted.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
    for (const mesh of [each, many, tinted]) mesh.castShadow = true;
    group.add(each, many, tinted);
  }
  group.visible = false;
  return { group, dispose() { shape.dispose(); map.dispose(); for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose(); for (const material of paints) material.dispose(); } };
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
  makeDetailRange(group, { kept: kept && (() => {}), packed, boxes: unsent });
  group.visible = false;
  // 물결 그림은 모든 조각이 함께 쓴다. 물이 한 번도 서지 않은 지도에서는 이 대역만 GPU에 올리므로 함께 놓는다.
  const ripples = water.meshes[0].material.uniforms.detailNormals.value;
  return { group, dispose() { water.dispose(); ripples.dispose(); group.traverse(({ geometry, material }) => { geometry?.dispose(); material?.dispose(); }); } };
}
