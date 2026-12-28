// 정본: [무너진 조각의 묶음](../../../design/RENDERING-STRATEGY-CANON.md#무너진-조각의-묶음)
import { stagesOf } from '../world-real/stage-paint.js';
import { groups } from './cut-batch.js';

/** 조각이 받을 수 있는 재질과 그 도형의 이름. 여기 없는 재질의 조각은 낱개로 그린다. `trims` 는 깨진 단면의 재질, `tiles` 는 전투를 열 때 서 있는 지도의 조각이다. */
export function piecePaints({ mats, partsWall }, trims, tiles) {
  const walls = new Set(mats.facades), models = new Map([['detail', new Set([partsWall])], ['detail with alpha', new Set()]]);
  const know = ({ geometry, material, isInstancedMesh }) => {
    const color = geometry?.attributes.color, known = models.get(color?.itemSize === 4 ? 'detail with alpha' : 'detail');
    if (color && geometry.userData.whole && !isInstancedMesh && !material.transparent && stagesOf(material)?.kind === 'landmark') known.add(material);
  };
  for (const { group } of tiles) group?.traverse(know);
  return [
    [walls, groups.ruin, ['wall']],
    [[...walls].filter(({ userData }) => userData.cards), groups.ruin, ['detail']],
    [new Set([...mats.roofs, ...mats.roofTiles, trims, mats.hallTimber]), groups.ruin, ['painted']],
    [[mats.foundation, mats.hallRoof], groups.ruin, ['plain']],
    [[mats.fallenDeck, mats.fallenSpan, mats.fallenFootway, mats.fallenMetal, mats.spanMetal, mats.stone], groups.deck, ['plain']],
    [[mats.laneWhite, mats.laneYellow, mats.laneBlue], groups.lane, ['plain']],
    ...[...models].map(([name, materials]) => [materials, groups.parts, [name]]),
  ];
}
