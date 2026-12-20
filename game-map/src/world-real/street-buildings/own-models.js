// 건물 기록 자리에 전용 모형을 세우는 광주의 세 건물. 전투를 켠 지도는 모형의 삼각형마다 건물 번호를 적어, 그 건물이 무너질 때 모형을 지우고 갈라지게 한다.
import { ownership } from '../geometry.js';
import { hospitalMaterials, hospitalMeshes, hospitalPlan } from './chamjoeun-hospital.js';
import { gaTowerMaterials } from './ga-tower-materials.js';
import { gaTowerMeshes, gaTowerPlan } from './ga-tower.js';
import { terminalMaterials } from './terminal-materials.js';
import { terminalMeshes } from './terminal-mesh.js';
import { terminalPlan } from './terminal-plan.js';

const owned = (plan, draw) => (...args) => {
  ownership.id = plan.item.id;
  try { return draw(...args); } finally { ownership.id = undefined; }
};

/** 이 조각에 선 전용 모형: 이름, 설계, 그리는 함수. 그리는 함수는 빛이 바뀔 때 고칠 재질을 돌려준다. */
export function ownModels({ structures: { buildings }, mobility }, { terminal = terminalPlan(buildings), hospital = hospitalPlan(buildings), gaTower = gaTowerPlan(buildings) } = {}) {
  return [
    hospital && { name: '참조은병원', plan: hospital, draw: owned(hospital, (group, mats) => { hospitalMeshes(group, hospital, hospitalMaterials(mats.street)); }) },
    gaTower && { name: 'GA타워', plan: gaTower, draw: owned(gaTower, (group, mats) => { gaTowerMeshes(group, gaTower, gaTowerMaterials(mats.street)); }) },
    terminal && { name: '광주종합터미널', plan: terminal, draw: owned(terminal, (group, mats) => {
      const apron = mobility.roads.find(road => road.role === 'terminal_paving'), apronZ = apron?.ring.map(([, z]) => z);
      const exterior = terminalMaterials({ concrete: mats.street.map, detail: mats.detail });
      terminalMeshes(group, terminal, exterior, apronZ && [Math.min(...apronZ), Math.max(...apronZ)]);
      return { light: on => { exterior.shop.emissiveIntensity = on ? .4 : 0; } };
    }) },
  ].filter(Boolean);
}
