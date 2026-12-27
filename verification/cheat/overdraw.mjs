// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 건물이 가리는 땅과 벽을 몇 번 덮어 칠하는지 센다. 벽, 지붕, 기초와 땅만 센다.
// 실행: node verification/cheat/overdraw.mjs [위도 경도]
import { away, cameraAt, draw, here, high, tiles, turns, views, wide } from './overdraw-scene.mjs';

const pixels = wide * high, share = n => (n / pixels).toFixed(2), rows = [];
for (const [name, distance, tilt] of views) for (const turn of turns) {
  const camera = cameraAt(distance, tilt, turn), depth = new Float32Array(pixels), byAway = [...tiles].sort((a, b) => away(a, camera) - away(b, camera)), row = { name };
  /** 색을 칠한 화소를 센다. 앞의 것과 깊이가 같으면 다시 칠한다. */
  const paint = tally => (pixel, z) => { if (z <= depth[pixel]) { depth[pixel] = z; tally.n++; } }, both = (order, first) => {
    const houses = { n: 0 }, ground = { n: 0 };
    let sent = 0;
    depth.fill(1);
    if (first) for (const tile of tiles) for (const house of tile.houses) sent += draw(house, tile, camera, 'widest', (pixel, z) => { if (z < depth[pixel]) depth[pixel] = z; }, 1e-6);
    const lay = list => { for (const tile of list) draw(tile.ground, tile, camera, undefined, paint(ground)); }, build = (list, mode) => { for (const tile of list) for (const house of tile.houses) draw(house, tile, camera, mode, paint(houses)); };
    if (order === 'near') { build(byAway, 'nearest'); lay(tiles); } else { const early = order === 'one' ? [here] : tiles; lay(early); build(tiles); lay(tiles.filter(tile => !early.includes(tile))); }
    return { houses: houses.n, ground: ground.n, sent };
  };
  // 땅과 벽의 앞뒤는 재질을 만든 차례(번호)로 정해진다. 땅의 재질은 조각마다 하나라, 모두 벽보다 먼저인 때와 처음 연 조각만 먼저인 때를 함께 센다.
  Object.assign(row, { now: both('all'), one: both('one'), first: both('all', true), near: both('near') });
  rows.push(row);
}
console.log('| 시점 | 땅: 모두 벽보다 먼저 / 처음 연 조각만 먼저 → solid.first → solid.near | 건물: 같은 차례 | 깊이에 먼저 적는 트리스 |\n| --- | --- | --- | ---: |');
for (const name of new Set(rows.map(row => row.name))) {
  const list = rows.filter(row => row.name === name), mean = (which, key) => share(list.reduce((sum, row) => sum + row[which][key], 0) / list.length), three = key => ['now', 'one', 'first', 'near'].map(which => mean(which, key)).join(' → ').replace(' → ', ' / ');
  console.log(`| ${name} | ${three('ground')} | ${three('houses')} | ${Math.round(list.reduce((sum, row) => sum + row.first.sent, 0) / list.length).toLocaleString('ko')} |`);
}
