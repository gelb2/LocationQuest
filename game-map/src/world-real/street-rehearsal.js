// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import * as THREE from 'three';
import { assembleBridges } from './bridges.js';
import { makeDetailRange } from './detail-range.js';
import { partsMaterial } from './parts.js';
import { calm, printMaterial } from './print-sheet.js';
import { clearGlass } from './scenery.js';
import { assembleFixtures } from './street-fixtures.js';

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
  group.add(new THREE.Mesh(plate(), prints), new THREE.InstancedMesh(plate(), printMaterial(map), 1));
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
  group.visible = false;
  return { group, dispose() { group.traverse(({ geometry, material }) => { geometry?.dispose(); if (material && !shared.has(material)) material.dispose(); }); } };
}
