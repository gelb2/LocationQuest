// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 지도가 한 조각을 통째로 합쳐 둔 메쉬에서 건물 한 채의 구간을 찾고, 지우고, 되돌린다.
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
    owners.forEach(([id, start, count], i) => { if (!count) return; if (!owned.has(id)) owned.set(id, []); owned.get(id).push({ mesh, at, start, count, home: geometry.userData.spans?.homes?.[i] }); });
  });
}
/** 조각의 합친 메쉬에서 주인이 `id` 인 구간을 지운다. 지운 좌표는 되돌릴 때 쓴다. */
export function erase(tile, id, wanted, saved) {
  for (const { mesh, at, start, count } of tile.owned?.get(id) ?? []) {
    if (!at.array || !wanted(mesh) || saved?.some(part => part.at === at && part.start === start)) continue;
    saved?.push({ at, start, was: at.array.slice(start * 3, (start + count) * 3) });
    at.array.fill(0, start * 3, (start + count) * 3);
    at.addUpdateRange(start * 3, count * 3);
    at.needsUpdate = true;
  }
}
/** 지웠던 좌표를 제자리에 적는다. 조각이 닫혀 배열을 돌려준 것은 건너뛴다. */
export function putBack(saved) {
  for (const { at, start, was } of saved ?? []) if (at.array) { at.array.set(was, start * 3); at.addUpdateRange(start * 3, was.length); at.needsUpdate = true; }
}
