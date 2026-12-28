// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
// 같은 전국 격자를 쓰는 도시들의 조각 목록을 지도 하나로 잇는다. DOM을 부르지 않는다.

/** 두 도시가 함께 가진 자리에서 조각을 내는 차례. 건물 설정과 다리 기록이 서울 조각에만 있어 서울이 앞이다. 어느 도시에서 열어도 같다. */
const order = ['seoul', 'gwangju'];
const rank = id => order.includes(id) ? order.indexOf(id) : order.length;
const sameGrid = (a, b) => ['projection', 'size', 'west', 'north'].every(key => a[key] === b[key]);

/** `parts` 는 도시마다의 `{ id, base, index }` 이고 지도를 연 도시가 맨 앞이다. 격자가 다른 도시는 잇지 않는다.
 * 돌려주는 `index` 는 자리마다 조각 하나를 싣고, `ownerOf(조각)` 은 그 조각의 자료를 가진 도시다. 도시마다의 목록은 고치지 않는다.
 * `holdersOf(조각)` 은 그 자리의 자료를 가진 도시 모두이고 앞이 주인이다. 겹친 자리는 두 자료를 합쳐 그린다(tile-merge.js). */
export function joinCities(parts) {
  const { schemaVersion, grid } = parts[0].index, joined = parts.filter(({ index }) => sameGrid(index.grid, grid)), holders = new Map(), tiles = {}, regions = {};
  for (const { id: city, index } of [...joined].sort((a, b) => rank(a.id) - rank(b.id))) for (const [id, entry] of Object.entries(index.tiles)) {
    if (holders.has(id)) { holders.get(id).push(city); continue; }
    holders.set(id, [city]);
    tiles[id] = entry;
  }
  for (const { index } of joined) for (const [id, spot] of Object.entries(index.regions)) regions[id] ??= spot;
  return { index: { schemaVersion, grid, tiles, regions }, ownerOf: id => holders.get(id)?.[0], holdersOf: id => holders.get(id) ?? [] };
}
