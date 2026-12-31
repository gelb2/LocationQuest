// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 광주의 종합터미널, 참조은병원, GA타워. 자리와 도형, 간판 그리기 함수는 3D 모듈(world-real/street-buildings/)에서 온다.
// 캔버스가 있는 환경(작업 스레드 포함)에서는 간판을 OffscreenCanvas로 그려 꼭짓점 색으로 옮기고, 없으면 기존 바탕색과 도형을 유지한다.
import * as THREE from 'three';
import { hospitalMeshes, hospitalPlan } from '../world-real/street-buildings/chamjoeun-hospital.js';
import { gaTowerMeshes, gaTowerPlan } from '../world-real/street-buildings/ga-tower.js';
import { streetSigns } from '../world-real/street-buildings/street-letters.js';
import { terminalMeshes } from '../world-real/street-buildings/terminal-mesh.js';
import { terminalPlan } from '../world-real/street-buildings/terminal-plan.js';
import { paintStreetLetters } from './street-letters.js';

/** 재질마다의 색. 간판 바탕색은 3D 간판 정의(streetSigns)에서 읽고, 캔버스를 쓸 수 없을 때의 예비색으로 쓴다. */
export const streetColors = {
  hospital: { stone: '#b9bfbf', tower: '#c2b59f', roof: '#727d80', frame: '#355a5d', glass: '#5e989b', darkGlass: '#30575e', fins: '#8ba7ab',
    name: streetSigns.hospital.name.background, cross: streetSigns.hospital.cross.background },
  gaTower: { stone: '#c2c8c9', plinth: '#4f5355', roofSurface: '#777b74', frames: '#2e3940', glass: '#80adbf', reflectiveGlass: '#648fa5', ribbedMetal: '#8e9091',
    shopName: streetSigns.gaTower.shopName.background, tenantBoards: streetSigns.gaTower.tenantBoards.background },
  terminal: { slab: '#b3b2ab', roof: '#63717b', liner: '#8d989e', glass: '#5588a5', shop: '#364e55', frame: '#2b424f', louver: '#756857', white: '#bebeb4', pane: '#ffffff', joint: '#77766f', board: '#25333a', yellow: '#e0a91d',
    southSign: streetSigns.terminal.southSign.background, northSign: streetSigns.terminal.northSign.background, plazaSign: streetSigns.terminal.plazaSign.background, paleBanner: streetSigns.terminal.paleBanner.background, shopSigns: streetSigns.terminal.shopSigns.background },
};
const painted = new Map();
/** 색만 있는 재질. 한 번 만들어 모든 조각이 함께 쓴다. 3D처럼 터미널의 가게 유리만 저녁에 빛난다. */
function materialsOf(name) {
  if (!painted.has(name)) painted.set(name, Object.fromEntries(Object.entries(streetColors[name]).map(([key, color]) => [key, Object.assign(new THREE.MeshBasicMaterial({ color }), { visible: Boolean(color), userData: { lit: name === 'terminal' && key === 'shop', part: key } })])));
  return painted.get(name);
}

/** 조각에 선 세 건물의 번호와 그리는 함수. 외곽의 판이 모형을 만든 때와 다르면 3D처럼 나오지 않는다. */
export function streetModels({ structures: { buildings }, mobility }, Canvas = globalThis.OffscreenCanvas) {
  const hospital = hospitalPlan(buildings), tower = gaTowerPlan(buildings), terminal = terminalPlan(buildings), apron = mobility.roads.find(road => road.role === 'terminal_paving')?.ring.map(([, z]) => z);
  const paint = (name, build) => group => { build(group, materialsOf(name)); paintStreetLetters(group, name, Canvas); };
  return [
    hospital && { id: hospital.item.id, draw: paint('hospital', (group, materials) => hospitalMeshes(group, hospital, materials)) },
    tower && { id: tower.item.id, draw: paint('gaTower', (group, materials) => gaTowerMeshes(group, tower, materials)) },
    terminal && { id: terminal.item.id, draw: paint('terminal', (group, materials) => terminalMeshes(group, terminal, materials, apron && [Math.min(...apron), Math.max(...apron)])) },
  ].filter(Boolean);
}
