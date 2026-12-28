// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 광주의 종합터미널, 참조은병원, GA타워. 자리와 도형은 3D의 함수(world-real/street-buildings/)에서 온다.
// 3D의 재질 함수는 페이지의 캔버스에 간판 글자를 그려 작업 스레드에서 부를 수 없다. 여기에는 그 재질의 색만 있고, pixel-landmarks.test.js 가 3D 재질과 대조한다.
import * as THREE from 'three';
import { hospitalMeshes, hospitalPlan } from '../world-real/street-buildings/chamjoeun-hospital.js';
import { gaTowerMeshes, gaTowerPlan } from '../world-real/street-buildings/ga-tower.js';
import { terminalMeshes } from '../world-real/street-buildings/terminal-mesh.js';
import { terminalPlan } from '../world-real/street-buildings/terminal-plan.js';

/** 재질마다의 색. 간판은 바탕색이다. 색이 없는 것은 여러 가게의 글자를 모은 그림이라 놓지 않는다. */
export const streetColors = {
  hospital: { stone: '#b9bfbf', tower: '#c2b59f', roof: '#727d80', frame: '#355a5d', glass: '#5e989b', darkGlass: '#30575e', fins: '#8ba7ab', name: '#c6d2d3', cross: '#be4159' },
  gaTower: { stone: '#c2c8c9', plinth: '#4f5355', roofSurface: '#777b74', frames: '#2e3940', glass: '#80adbf', reflectiveGlass: '#648fa5', ribbedMetal: '#8e9091', shopName: undefined, tenantBoards: undefined },
  terminal: { slab: '#b3b2ab', roof: '#63717b', liner: '#8d989e', glass: '#5588a5', shop: '#364e55', frame: '#2b424f', louver: '#756857', white: '#bebeb4', pane: '#ffffff', joint: '#77766f', board: '#25333a', yellow: '#e0a91d',
    southSign: '#e9ad22', northSign: '#465d6b', plazaSign: '#d4d5cf', paleBanner: '#dedbd1', shopSigns: undefined },
};
const painted = new Map();
/** 색만 있는 재질. 한 번 만들어 모든 조각이 함께 쓴다. 3D처럼 터미널의 가게 유리만 저녁에 빛난다. */
function materialsOf(name) {
  if (!painted.has(name)) painted.set(name, Object.fromEntries(Object.entries(streetColors[name]).map(([key, color]) => [key, Object.assign(new THREE.MeshBasicMaterial({ color }), { visible: Boolean(color), userData: { lit: name === 'terminal' && key === 'shop' } })])));
  return painted.get(name);
}

/** 조각에 선 세 건물의 번호와 그리는 함수. 외곽의 판이 모형을 만든 때와 다르면 3D처럼 나오지 않는다. */
export function streetModels({ structures: { buildings }, mobility }) {
  const hospital = hospitalPlan(buildings), tower = gaTowerPlan(buildings), terminal = terminalPlan(buildings), apron = mobility.roads.find(road => road.role === 'terminal_paving')?.ring.map(([, z]) => z);
  return [
    hospital && { id: hospital.item.id, draw: group => hospitalMeshes(group, hospital, materialsOf('hospital')) },
    tower && { id: tower.item.id, draw: group => gaTowerMeshes(group, tower, materialsOf('gaTower')) },
    terminal && { id: terminal.item.id, draw: group => terminalMeshes(group, terminal, materialsOf('terminal'), apron && [Math.min(...apron), Math.max(...apron)]) },
  ].filter(Boolean);
}
