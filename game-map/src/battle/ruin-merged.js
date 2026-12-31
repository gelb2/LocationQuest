// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 지도가 한 조각을 통째로 합쳐 둔 메쉬에서 건물 한 채의 구간을 찾고, 지우고, 되돌린다.
import { blank, onPage, readable } from '../gpu-arrays.js';
import { addBox, emptyBox } from './shadow-patch.js';

const shells = new Set(['facade', 'roof', 'tile', 'foundation']);
/** 층 묶음이 대신하는 벽·지붕·기초. 나머지(간판, 벽에 달린 것)는 무너질 때 지운다. */
export const isShell = mesh => shells.has(mesh.userData.part) || mesh.name === 'Building trims' || mesh.name === 'Building foundations';

/** 조각에 들어온 메쉬의 구간을 주인별로 모아 둔다. 맞을 때마다 조각 전체를 뒤지지 않는다. */
export function enroll(tile, group) {
  const owned = tile.owned ??= new Map(), seen = new Set();
  group.traverse(mesh => {
    const { geometry } = mesh, owners = geometry?.userData.owners, at = geometry?.attributes.position;
    if (!owners || !at || seen.has(at)) return;
    seen.add(at);
    const { homes, ownerBoxes = geometry.userData.ownerBoxes } = geometry.userData.spans ?? {};
    owners.forEach(([id, start, count], i) => { if (!count) return; if (!owned.has(id)) owned.set(id, []); owned.get(id).push({ mesh, at, start, count, home: homes?.[i], boxes: ownerBoxes, turn: i }); });
  });
}
/** 주인 `id` 의 그림자를 드리우는 구간을 모두 담는 월드 상자를 `out` 에 더한다. 세울 때 잰 주인마다의 상자(world-real/geometry.js, part-spans.js)를 쓰고, 없으면 꼭짓점을 읽는다. */
export function spanBox(out, tile, id) {
  for (const { mesh, at, start, count, boxes, turn } of tile.owned?.get(id) ?? []) {
    if (!mesh.castShadow) continue;
    const { 12: x, 13: y, 14: z } = mesh.matrixWorld.elements, k = turn * 6;
    if (boxes) { addBox(out, boxes[k] + x, boxes[k + 1] + y, boxes[k + 2] + z, boxes[k + 3] + x, boxes[k + 4] + y, boxes[k + 5] + z); continue; }
    // 놓은 배열은 되읽지 않는다. 되읽으면 페이지가 GPU를 기다린다. 지운 꼭짓점은 (0, 0, 0)이다.
    const array = onPage(at);
    for (let i = start * 3; array && i < (start + count) * 3; i += 3) if (array[i] || array[i + 1] || array[i + 2]) addBox(out, array[i] + x, array[i + 1] + y, array[i + 2] + z, array[i] + x, array[i + 1] + y, array[i + 2] + z);
  }
  return out;
}
const house = new Float64Array(6);
/** 건물 한 채가 그림자를 드리우는 상자. 주인마다의 상자가 없는 전용 모형은 처마와 지붕 장식의 몫 4m를 더한다. 돌려준 상자는 다음에 부를 때까지만 쓴다. */
export function houseBox({ tile, id, box: [w, n, e, s], baseY, h, special }) {
  const more = special || tile.replaced?.has(id) ? 4 : 1;
  spanBox(emptyBox(house), tile, id);
  return addBox(house, w - more, baseY - 1, n - more, e + more, baseY + h + more, s + more);
}

/** 조각의 합친 메쉬에서 주인이 `id` 인 구간을 지운다. `saved` 를 주면 되돌리는 함수를 거기에 모은다. */
export function erase(tile, id, wanted, saved) {
  for (const { mesh, at, start, count } of tile.owned?.get(id) ?? []) {
    if (!readable(at) || !wanted(mesh) || saved?.some(part => part.at === at && part.start === start)) continue;
    const back = blank(at, start * 3, count * 3, Boolean(saved));
    saved?.push({ at, start, back });
  }
}
/** 지웠던 좌표를 제자리에 적는다. 조각이 닫혀 배열을 돌려준 것은 건너뛴다. */
export function putBack(saved) {
  for (const { back } of saved ?? []) back();
}
