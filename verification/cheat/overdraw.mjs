// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 건물이 가리는 땅과 벽을 몇 번 덮어 칠하는지 실제 조각의 도형으로 센다. 그래픽 장치도 브라우저도 쓰지 않는다. 벽, 지붕, 기초와 땅만 센다.
// 실행: node verification/cheat/overdraw.mjs [위도 경도]
import { readFile } from 'node:fs/promises';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';

globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, key) => key === 'measureText' ? text => ({ width: text.length }) : key === 'getImageData' ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {} }) }) };
globalThis.location ??= new URL('http://127.0.0.1/');
const load = path => import(new URL('../../game-map/src/' + path, import.meta.url));
const { loadTile, loadTileIndex, tileScene } = await load('mapped/load-tiles.js'), { readJson } = await load('mapped/load-scene.js'), { epsg5186 } = await load('mapped/tile-index.js');
const { tileShapes } = await load('world-real/tile-shapes.js'), { tileGrounds } = await load('world-real/tile-grounds.js'), { chooseSpans } = await load('world-real/part-spans.js'), { openPicking } = await load('cheat/gate/picking.js');

const base = new URL('../../game-map/public/cities/seoul/', import.meta.url).href, options = { fetcher: async url => new Response(await readFile(new URL(url))) };
const [latitude, longitude] = process.argv.length > 3 ? process.argv.slice(2).map(Number) : [37.5663, 126.991];
const index = await loadTileIndex(base, options), { grid: { west, north, size } } = index, [east, up] = epsg5186(longitude, latitude), at = [east - west, north - up], middle = at.map(value => Math.floor(value / size));
// 휴대폰의 그림 크기(1440×664)로 구간을 고르고, 화소는 절반 크기로 센다.
const height = 664, wide = 720, high = 332, reach = 800, tiles = [];
for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
  const id = `${middle[0] + dx}_${middle[1] + dz}`;
  if (!index.tiles[id]) continue;
  const { bytes } = await loadTile(base, index, id, options), data = tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([name, value]) => [name, readJson(value)])));
  const { ground, groundSpans, shells } = tileShapes(data, [], false, undefined, true);
  tiles.push({ data, x: data.manifest.anchor[0] - at[0], z: data.manifest.anchor[1] - at[1], ground: { arrays: ground, spans: groundSpans }, houses: shells.filter(({ key }) => /^(?:facade|roof|tile|foundation)\b/.test(key)) });
}
const here = tiles.find(({ x, z }) => Math.abs(x) <= size / 2 && Math.abs(z) <= size / 2), floor = tileGrounds(here.data).terrainAt(-here.x, -here.z);

/** 삼각형 하나를 화소로 나눠 `put(화소, 깊이)` 를 부른다. 눈앞에서 잘리는 것은 뺀다. */
function raster(a, b, c, put) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (area <= 0) return;
  const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - .5)), x1 = Math.min(wide - 1, Math.floor(Math.max(a[0], b[0], c[0]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - .5)), y1 = Math.min(high - 1, Math.floor(Math.max(a[1], b[1], c[1]) - .5));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + .5, py = y + .5, u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w = 1 - u - v;
    if (u >= 0 && v >= 0 && w >= 0) put(y * wide + x, u * a[2] + v * b[2] + w * c[2]);
  }
}
const picking = openPicking(), starts = new Int32Array(1 << 20), counts = new Int32Array(1 << 20), eye = new Vector3(), place = new Matrix4(), full = new Matrix4();
/** 조각의 메시 하나를 그린다. `mode` 는 구간을 고르는 법, `put` 은 화소마다 부르는 것이다. 보낸 트리스를 돌려준다. */
function draw({ arrays: { position, index: corners }, spans }, { x, z }, camera, mode, put, bias = 0) {
  place.makeTranslation(x, 0, z);
  const near = ([x0, z0, x1, z1]) => Math.hypot(Math.max(x0, 0, -x1), Math.max(z0, 0, -z1)) <= reach;
  let drawn = chooseSpans(spans, place, camera, height, starts, counts, near), from = starts, many = counts, sent = 0;
  if (mode) { eye.copy(camera.position).sub({ x, y: 0, z }); drawn = picking[mode](spans, starts, counts, drawn, 1, eye, height / 2 * camera.projectionMatrix.elements[5]); ({ starts: from, counts: many } = picking.out); }
  const m = full.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, spot = v => {
    const px = position[v * 3] + x, py = position[v * 3 + 1], pz = position[v * 3 + 2] + z, w = m[3] * px + m[7] * py + m[11] * pz + m[15];
    if (w < camera.near || Math.hypot(px, pz) > reach) return;
    return [((m[0] * px + m[4] * py + m[8] * pz + m[12]) / w + 1) / 2 * wide, ((m[1] * px + m[5] * py + m[9] * pz + m[13]) / w + 1) / 2 * high, (m[2] * px + m[6] * py + m[10] * pz + m[14]) / w + bias];
  };
  for (let i = 0; i < drawn; i++) for (let k = from[i]; k < from[i] + many[i]; k += 3) {
    sent++;
    const a = spot(corners[k]), b = a && spot(corners[k + 1]), c = b && spot(corners[k + 2]);
    if (c) raster(a, b, c, put);
  }
  return sent;
}

const pixels = wide * high, share = n => (n / pixels).toFixed(2), rows = [];
for (const [name, distance, tilt] of [['기본 시점(34m, 각 0.36)', 34, .36], ['낮고 멀리(185m, 각 0.12)', 185, .12], ['높고 멀리(185m, 각 0.8)', 185, .8]]) for (const turn of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
  const camera = new PerspectiveCamera(44, wide / high, .5, 9500);
  camera.position.set(Math.sin(turn) * Math.cos(tilt) * distance, floor + 2 + Math.sin(tilt) * distance, Math.cos(turn) * Math.cos(tilt) * distance);
  camera.lookAt(0, floor + 2, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const depth = new Float32Array(pixels), away = tile => Math.hypot(Math.max(0, Math.abs(tile.x - camera.position.x) - size / 2), Math.max(0, Math.abs(tile.z - camera.position.z) - size / 2)), byAway = [...tiles].sort((a, b) => away(a) - away(b)), row = { name, turn };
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
