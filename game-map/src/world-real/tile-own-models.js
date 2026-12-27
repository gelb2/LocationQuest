// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 조각에 따로 모형을 만든 건물: 한옥 마을, 바위, 터미널·병원 같은 건물, 남산타워.
import { indoors } from '../lighting.js';
import { meshFromShell } from './shell-geometry.js';
import { namsanTowerSteps } from './street-buildings/namsan-tower.js';
import { ownModels } from './street-buildings/own-models.js';

function* townSteps(group, tile, { oldTown, village, town, shapes, mats, profile, planDrawn }) {
  if (village) {
    const material = yield* oldTown.drawVillageSteps(group, village, mats.detail);
    tile.light.push(() => { material.userData.dusk.value = indoors(profile()); });
    yield;
  }
  yield* planDrawn();
  const found = shapes();
  if (found?.town) {
    for (const shell of found.town) {
      const material = shell.key === 'hallTimber' ? oldTown.timberMaterial() : mats[shell.key];
      group.add(meshFromShell(shell, material));
      yield;
    }
    found.town = undefined;
  } else {
    // Without a worker keep yielding between roofs, as on a single-threaded device.
    yield* oldTown.townSteps(group, tile.data, tile.terrainAt, mats, town);
  }
}

/** `plans` 는 조각에서 찾은 건물의 자리이고 없는 것은 비어 있다. `oldTown` 은 한옥 모형 묶음, `village`·`town` 은 그 묶음이 정한 마을과 한옥이다. `shapes()` 는 작업자가 만든 배열이다.
 * `rocksHere()` 는 바위의 자리를 찾아 둔다. `landmark(object)` 는 전투에서 부서질 명소를 알리고, 전투가 없으면 주지 않는다. */
export function* tileOwnModelSteps(group, tile, { terminal, hospital, gaTower, namsanTower }, { oldTown, village, town, shapes, mats, civic, profile, planDrawn, rocksHere, landmark }) {
  if (oldTown) yield* townSteps(group, tile, { oldTown, village, town, shapes, mats, profile, planDrawn });
  rocksHere();
  yield;
  for (const { draw } of ownModels(tile.data, { terminal, hospital, gaTower })) {
    const made = draw(group, mats);
    if (made) tile.light.push(() => made.light(profile().glow));
    yield;
  }
  if (namsanTower) {
    const { material } = yield* namsanTowerSteps(group, namsanTower, tile.terrainAt, mats.detail);
    // The drum's windows and the mast's lamp show from dusk; the tower is floodlit at night.
    tile.light.push(() => { material.userData.dusk.value = indoors(profile(), .45); });
  }
  yield;
  // 사진으로 만든 모형은 무너질 때 그 모양 그대로 갈라지도록 배열을 모두 들고 있는다.
  if (landmark) landmark(group);
  tile.tops = new Map([terminal && [terminal.item.id, terminal.floor + terminal.eave + 2], hospital && [hospital.item.id, hospital.upperRoof], gaTower && [gaTower.item.id, gaTower.roof]].filter(Boolean));
  for (const { shells } of civic) {
    for (const { id, baseY, heightM } of shells) tile.tops.set(id, baseY + heightM);
  }
  tile.streetViews = { ...terminal?.views, hospital: hospital?.view, ...gaTower?.views };
}
