// 지도에 이미 서 있는 조각에서 손으로 고친 것을 지킨다: 손으로 만든 모형이 선 건물, 측량으로 고친 높이와 윤곽, 한옥 지붕.
import { tileScene } from '../../../src/mapped/load-tiles.js';
import { groundSampler } from '../../../src/mapped/spatial.js';
import { recordedWorks } from '../../../src/mapped/record-cover.js';
import { prepareNamsanBuildings } from '../../../src/world-real/buildings.js';
import { hospitalPlan } from '../../../src/world-real/street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan } from '../../../src/world-real/street-buildings/ga-tower.js';
import { namsanTowerPlan, towerSite } from '../../../src/world-real/street-buildings/namsan-tower.js';
import { seoulPlans, standsIn } from '../../../src/world-real/seoul-landmarks.js';
import { hanokPlans } from '../../../src/world-real/hanok.js';

/** { own: 지도 코드의 모형이 대신 서는 건물키, fixed: 측량 교정이 높이·층수·윤곽·지붕을 바꾸는 건물키, hanok: 한옥으로 서 있는 건물키 } */
export function handMade(index, id, layers) {
  const own = new Set(), fixed = new Set(), hanok = new Set();
  // 남산타워에서 여는 지도는 모형이 더 선다. 두 경우를 모두 본다.
  for (const summit of [false, true]) {
    const data = tileScene(index, id, structuredClone(layers)), [east, south] = data.manifest.anchor, ground = groundSampler(data.elevation), all = data.structures.buildings;
    const key = new Map(all.map(item => [item.id, item.sourceId]));
    if (summit) {
      const before = new Map(all.map(item => [item.id, JSON.stringify([item.ring, item.heightM, item.floors, item.roof, item.role])]));
      data.manifest.namsanTower = [towerSite[0] - index.grid.west - east, index.grid.north - towerSite[1] - south];
      prepareNamsanBuildings(data);
      for (const item of all) if (item.vworldTop || item.vworldOutline || before.get(item.id) !== JSON.stringify([item.ring, item.heightM, item.floors, item.roof, item.role])) fixed.add(item.sourceId);
    }
    const tower = namsanTowerPlan(data, index.grid);
    for (const plan of [hospitalPlan(all), gaTowerPlan(all), tower?.item && tower]) if (plan) own.add(plan.item.sourceId);
    if (tower?.relay) own.add(tower.relay.sourceId);
    for (const name of [...standsIn(seoulPlans(data, ground), all), ...hanokPlans(data, ground).map(plan => plan.id), ...recordedWorks(data)]) if (key.has(name)) own.add(key.get(name));
    for (const item of all) if (item.roof === 'hanok') hanok.add(item.sourceId);
  }
  return { own, fixed, hanok };
}

/** 설정 하나를 서 있는 건물에 맞춘다. keep: 1은 지도가 그 건물에 손대지 않는다는 표시다(mapped/building-settings.js). */
export function keepStanding(key, settings, { own, fixed, hanok }) {
  if (own.has(key) || hanok.has(key)) return { v: 1, keep: 1 };
  const { shape, ...roof } = settings.roof ?? {};
  // 지붕 자료 없이 한옥으로 어림한 집은 한옥으로 바꾸지 않고 기와색 박공으로 세운다.
  const out = { ...settings, ...(settings.roof ? { roof: shape === 'hanok' ? { ...roof, shape: 'gable' } : settings.roof } : {}) };
  if (!fixed.has(key)) return out;
  // 측량으로 고친 건물은 높이·층수·윤곽·지붕을 그대로 두고 외벽과 1층만 받는다.
  const { facts, roof: _, ...rest } = out;
  return rest;
}
