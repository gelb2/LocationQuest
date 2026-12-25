// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 조각의 나무. 기록된 나무와 평면도가 고른 숲에서 다른 것과 겹치는 나무를 뺀 뒤 심는다.
import { areaIndex } from '../mapped/area-index.js';
import { clearDecks, deckUndersides } from '../mapped/bridge-details.js';
import { plantBeds } from './namsan-gardens.js';
import { shadeTrees } from './pocket-parks.js';
import { shadeRows } from './relief.js';
import { crownIndex, makeTrees, treeRows } from './vegetation.js';

/** `woods()` 는 평면도가 고른 숲이고 `blocked(row)` 는 나무가 설 수 없는 자리다. `plazas` 안에는 심지 않는다. `summitGround` 는 남산 정상 둘레에서만 쓰는 땅이다.
 * `cut` 은 터널 어귀의 깎은 땅, `deckOver(x, z)` 는 그 위를 지나는 고가의 높이다. 심은 나무를 돌려준다. */
export function* tileWoodSteps(group, tile, { woods, plazas, pockets, blocked, summitGround, cut, deckOver, relief, renderer, kit }) {
  const { data, terrainAt } = tile;
  // The tower plaza replaces its recorded building; no tree of the woods grows through it.
  const inPlaza = plazas.length ? (within => row => within(row.x, row.z))(areaIndex(plazas)) : () => false;
  const rows = treeRows(data.vegetation.trees, woods(), terrainAt, summitGround).filter(row => !blocked(row) && !inPlaza(row));
  for (const row of treeRows([], shadeTrees(data, pockets), terrainAt)) rows.push({ ...row, height: row.height * .62, spread: row.spread * .72 });
  // The roof gardens and plaza trees of a parts model (partsModel's `trees`, in model coordinates: the building's base is added).
  for (const { item, made } of tile.partModels) for (const tree of made.trees ?? []) rows.push({ ...tree, y: tree.y + item.baseY });
  // The trees of the hill do not stand in the cutting under the earth of a tunnel mouth.
  if (cut) for (let at = rows.length; at--;) if (cut(rows[at].x, rows[at].z)) rows.splice(at, 1);
  // No crown grows through a viaduct or a bridge.
  clearDecks(rows, deckOver, deckUndersides(data.mobility.bridges));
  shadeRows(rows, relief);
  yield;
  if (data.manifest.namsanTower) plantBeds(group, data, terrainAt, tile.lifetime);
  const planting = makeTrees(group, renderer, rows, kit);
  tile.lifetime.push(planting.dispose);
  tile.leafAt = crownIndex(rows);
  tile.trunks = rows.map(({ x, z }) => ({ x, z }));
  tile.planting = planting;
  return planting;
}
