// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 떼어 낼 건물 한 채의 부품을 작업 자리에 모은다. 명소는 자기 모형을, 보통 건물은 지도가 그 건물을 지을 때 쓴 함수가 만든 벽·지붕을 읽는다.
import { assembleBuildingDetails, rooftopLists } from '../world-real/building-details.js';
import { assembleBuildings, assembleFoundations } from '../world-real/buildings.js';
import { pilotisItems, pilotisSteps } from '../world-real/factory/pilotis.js';
import { drain } from '../world-real/steps.js';
import { cutCollector, soup } from './cut.js';
import { withCutPoints as quiet } from './cut-points.js';
import { cutModel } from './models.js';

/** `roofs` 는 지도의 옥상 물건이다. 층 묶음이 옥상 물건을 갖고 서므로 지도의 것은 감춘다. */
export function buildingParts(mats, trims, roofs) {
  // 한 채를 떼어 내는 동안만 쓰고 다음 채가 다시 쓴다.
  const partStock = Array.from({ length: 64 }, () => ({ from: undefined, material: undefined })), partList = [], shift = [0, 0, 0];
  return (b, own, work) => {
    const { item, tile } = b;
    shift[0] = tile.offset[0] - b.x; shift[1] = -b.baseY; shift[2] = tile.offset[1] - b.z;
    const made = cutCollector(trims), raised = pilotisItems([item]);
    if (!own) quiet(() => {
      assembleBuildings(made, raised, mats);
      drain(pilotisSteps(made, raised, mats.roofTile, { ground: tile.terrainAt }));
      assembleFoundations(made, raised, tile.terrainAt, mats.foundation);
      assembleBuildingDetails(made, { structures: { buildings: raised } }, new Set(), () => false);
    });
    const rooftop = !own && roofs && rooftopLists(raised[0]);
    if (rooftop) roofs.veil(tile, tile.offset, b.id, rooftop);
    // 인스턴스로 선 명소는 자기 모형을, 보통 건물은 지도의 함수가 만든 벽을 작업 자리에 읽는다.
    if (own && !own[0].mesh) return own;
    partList.length = 0;
    for (let i = 0; own && i < own.length; i++) {
      const part = partStock[partList.length];
      part.from = cutModel(own[i], shift, work);
      part.material = own[i].material;
      partList.push(part);
    }
    for (let i = 0; !own && i < made.children.length; i++) {
      const mesh = made.children[i];
      if (!mesh.isMesh) continue;
      const part = partStock[partList.length];
      part.from = soup(mesh, shift, undefined, work);
      part.material = mesh.name === 'Building trims' ? trims : mesh.material;
      partList.push(part);
    }
    return partList;
  };
}
