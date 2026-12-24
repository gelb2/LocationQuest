// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
// 따로 지은 세 건물(터미널, 병원, 가동)과 그 유리에 비치는 거리.
import * as THREE from 'three';
import { hospitalMaterials, hospitalMeshes } from '../street-buildings/chamjoeun-hospital.js';
import { gaTowerMaterials } from '../street-buildings/ga-tower-materials.js';
import { gaTowerMeshes } from '../street-buildings/ga-tower.js';
import { streetReflection, updateStreetReflections } from '../street-buildings/street-reflection.js';
import { terminalMaterials } from '../street-buildings/terminal-materials.js';
import { terminalMeshes } from '../street-buildings/terminal-mesh.js';

export function modelledBlocks({ world, surroundingBuildings, mats, resources, land: { terminal, hospital, gaTower, apronSpan } }) {
  if (hospital) {
    const exterior = hospitalMaterials(mats.street);
    resources.useMaterials(Object.values(exterior));
    hospitalMeshes(surroundingBuildings, hospital, exterior);
  }
  const towerBlock = new THREE.Group();
  const towerExterior = gaTower ? gaTowerMaterials(mats.street) : undefined;
  if (gaTower) {
    resources.useMaterials(Object.values(towerExterior));
    gaTowerMeshes(towerBlock, gaTower, towerExterior);
    world.add(towerBlock);
  }
  const terminalBlock = new THREE.Group();
  const exterior = terminal ? terminalMaterials({ concrete: mats.street.map, detail: mats.detail }) : undefined;
  if (terminal) {
    resources.useMaterials(Object.values(exterior));
    terminalMeshes(terminalBlock, terminal, exterior, apronSpan);
    world.add(terminalBlock);
  }
  const reflections = [];
  let probed;
  return {
    /** 유리에 비칠 거리를 찍을 자리를 정한다. */
    reflect(renderer, skyMesh, lifetime) {
      if (terminal) {
        const { west } = terminal.sides;
        reflections.push(streetReflection(renderer, [surroundingBuildings, towerBlock], skyMesh, {
          point: west.at(west.length * .62, terminal.floor + 10, .8),
          groundY: terminal.floor - .6,
          glazing: [exterior.glass],
        }));
      }
      if (gaTower) {
        const { east } = gaTower.sides;
        reflections.push(streetReflection(renderer, [surroundingBuildings, terminalBlock], skyMesh, {
          point: east.at(east.length * .52, gaTower.floor + 12, .8),
          groundY: gaTower.floor - .4,
          glazing: [towerExterior.glass, towerExterior.reflectiveGlass],
        }));
      }
      lifetime.defer(() => reflections.forEach(probe => probe.dispose()));
    },
    /** The pictures of the street in the glass are taken again for another sky, not for every minute of the clock. */
    lightGlass(profile) {
      const skyKey = profile.key ?? profile;
      if (skyKey !== probed) for (const probe of reflections) probe.light(profile, profile.lamps);
      probed = skyKey;
    },
    lightShop(glow) { if (exterior) exterior.shop.emissiveIntensity = glow * .4; },
    update: camera => updateStreetReflections(reflections, camera),
    // The three modelled buildings are taller than the height their record carries.
    tops: new Map([
      terminal && [terminal.item.id, terminal.floor + terminal.eave + 2], hospital && [hospital.item.id, hospital.upperRoof], gaTower && [gaTower.item.id, gaTower.roof],
    ].filter(Boolean)),
    views: { ...terminal?.views, hospital: hospital?.view, ...gaTower?.views },
  };
}
