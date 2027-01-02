// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { index, sceneOf } from '../tools/battle-starts.mjs';
import { deckLine } from '../tools/deck-line.mjs';
import { deckLines } from './battle/deck-line.js';
import { areaIndex } from './mapped/area-index.js';
import { along, measure } from './mapped/bridge-axis.js';
import { besideDeck, bigDeck, bridgeRails, deckRails, drivingLines, openRails } from './mapped/bridge-details.js';
import { withBridges } from './mapped/bridge-grade.js';
import { deckLanes } from './mapped/deck-roads.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { tileOf } from './mapped/tile-index.js';
import { supportSteps } from './world-real/bridge-supports.js';
import { assembleBridges, longestFace } from './world-real/bridges.js';
import { besideTower, carriageway, hanBridge } from './world-real/han-bridges.js';

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const settled = read('./world-real/bridges.json'), roads = read('./world-real/deck-roads.json'), han = new Set(read('./battle/han.json'));
const open = id => withBridges(sceneOf(id), { ...settled[id], roads: roads[id] });
const long = points => points.slice(1).reduce((sum, b, i) => sum + Math.hypot(b[0] - points[i][0], b[1] - points[i][1]), 0);
const key = 'bridges/ngii-bridge_area/A0070000-14', record = hanBridge(key), data = open('-22_0'), deck = data.mobility.bridges.find(({ id }) => id === key);
const spot = along(record), place = measure(record);
const mats = Object.fromEntries(['deck', 'bridge', 'span', 'spanPaint', 'footway', 'darkMetal'].map(name => [name, new THREE.MeshBasicMaterial()]));
const group = new THREE.Group();
assembleBridges(group, [deck], data.surface.water, mats, data.elevation.waterY, undefined, drivingLines(data.mobility.roads, data.viaducts?.strips));

/** 난간이 상판 둘레에서 차지하는 몫. */
const railShare = (bridge, { mobility, surface, viaducts }) => {
  const lines = drivingLines(mobility.roads, viaducts?.strips);
  return openRails(bridge, deckRails(bridge, surface.water, besideDeck(bridge, mobility.bridges, lines)), lines).reduce((sum, { start, end }) => sum + long([start, end]), 0) / long(bridge.ring);
};

test('월드컵대교의 난간은 다리 전체에 선다', () => {
  // 그려진 윗난간(두께 .11m)의 길이를 더한다.
  const matrix = new THREE.Matrix4(), size = new THREE.Vector3();
  let drawn = 0;
  for (const mesh of group.children.filter(({ name }) => name === 'Bridge rails')) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    size.setFromMatrixScale(matrix);
    if (Math.abs(size.y - .11) < .001) drawn += size.x;
  }
  assert.ok(drawn / long(deck.ring) > .95, String(drawn / long(deck.ring)));
  assert.equal(deck.deckY, 19.9);
});

test('한강을 건너는 큰 다리는 난간이 둘레의 7할 넘게 서고, 새 난간이 같은 높이의 차선을 막지 않는다', () => {
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), crosses = (a, b, c, d) => side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;
  let count = 0;
  for (const id of ['-24_-2', '-24_-1', '-21_0', '-21_1', '-18_1', '-15_5', '-13_5', '-10_3', '-9_1', '-2_2', '4_-2']) {
    const tile = open(id), { bridges, roads: ways } = tile.mobility, lines = drivingLines(ways, tile.viaducts?.strips);
    for (const bridge of bridges.filter(item => bigDeck(item) && han.has(String(item.sourceId ?? item.id)))) {
      count++;
      assert.ok(railShare(bridge, tile) > .7, `${id} ${bridge.name} ${railShare(bridge, tile)}`);
      const lanes = bridges.filter(({ deckY }) => Math.abs(deckY - bridge.deckY) <= 1).flatMap(other => deckLanes(other).map(({ path }) => path));
      const blocked = runs => lanes.reduce((sum, path) => sum + path.slice(1).filter((b, i) => runs.some(({ start, end }) => crosses(path[i], b, start, end))).length, 0);
      const before = blocked(openRails(bridge, bridgeRails(bridge, tile.surface.water), lines)), after = blocked(openRails(bridge, deckRails(bridge, tile.surface.water, besideDeck(bridge, bridges, lines)), lines));
      assert.ok(after <= before, `${id} ${bridge.name} ${before} → ${after}`);
    }
  }
  assert.ok(count >= 12, String(count));
});

test('이어지는 모서리에서 난간과 보도가 끊기지 않는다', () => {
  const runs = deckRails(deck, data.surface.water, () => false), ends = runs.flatMap(({ start, end }) => [start, end]).filter(point => Math.abs(place(point)[0]) < 200);
  assert.ok(ends.length > 8);
  // 모서리마다 앞 줄의 끝과 다음 줄의 처음이 같은 점이다.
  for (const [x, z] of ends) assert.equal(ends.filter(([u, v]) => Math.hypot(u - x, v - z) < .01).length, 2, place([x, z]).join());
});

test('월드컵대교의 주탑은 상판 위 77.4m까지 남쪽으로 기울어 서고 케이블 22개가 가운데에 닿는다', () => {
  const sides = group.children.filter(mesh => mesh.material === mats.span && !mesh.isInstancedMesh);
  assert.equal(sides.length, 1, '옆면, 연석, 주탑, 케이블은 한 묶음이다');
  const { array } = sides[0].geometry.attributes.position, low = [], top = [];
  let highest = -Infinity;
  for (let i = 0; i < array.length; i += 3) {
    highest = Math.max(highest, array[i + 1]);
    const [s, off] = place([array[i], array[i + 2]]), up = array[i + 1] - deck.deckY;
    if (up > 77) top.push(s);
    if (Math.abs(up) < .3 && Math.abs(off) < .3) low.push(s);
  }
  assert.ok(Math.abs(highest - deck.deckY - 77.4) < .01, String(highest));
  const middle = list => (Math.min(...list) + Math.max(...list)) / 2, [, back, front] = record.tower.rows[0];
  // 공표한 기울기는 78도다.
  const lean = Math.atan2(77.4, (back + front) / 2 - middle(top)) * 180 / Math.PI;
  assert.ok(Math.abs(lean - 78) < 1, String(lean));
  const anchors = [...Array.from({ length: 11 }, (_, i) => 64 + 14 * i), ...Array.from({ length: 11 }, (_, i) => -44 - 5.5 * i)];
  for (const s of anchors) assert.ok(low.some(at => Math.abs(at - s) < .5), `케이블 ${s}`);
  for (let i = 0; i < array.length; i += 9) for (const [p, q] of [[0, 3], [3, 6], [6, 0]]) assert.ok(Math.max(Math.hypot(array[i + p] - array[i + q], array[i + p + 2] - array[i + q + 2]), Math.abs(array[i + p + 1] - array[i + q + 1])) <= longestFace + .01);
});

test('주탑과 케이블의 면은 바깥을 본다', async () => {
  const { GeometryBatch } = await import('./world-real/geometry.js'), { towerAndCables } = await import('./world-real/han-bridges.js');
  const batch = new GeometryBatch();
  towerAndCables(batch, { ...record, cables: { ...record.cables, count: 0 } }, 0, -10);
  const p = batch.positions.view, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = new THREE.Vector3(), [low, high] = record.tower.rows;
  for (let i = 0; i < p.length; i += 9) {
    a.fromArray(p, i); b.fromArray(p, i + 3); c.fromArray(p, i + 6);
    const middle = a.clone().add(b).add(c).divideScalar(3), t = Math.max(0, middle.y / high[0]), [x, z] = spot((low[1] + low[2]) / 2 * (1 - t) + (high[1] + high[2]) / 2 * t, record.tower.off);
    out.set(middle.x - x, middle.y > 77 ? 1 : 0, middle.z - z);
    assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).dot(out) > 0, String(i / 9));
  }
});

test('멀리서도 보도와 중앙분리대가 상판에 덮이지 않는다', () => {
  const text = readFileSync(new URL('./world-real/materials.js', import.meta.url), 'utf8');
  for (const [name, maker] of [['deck', 'asphalt'], ['footway', 'footway']]) {
    assert.match(text, new RegExp(`^    ${name}: ${maker}\\('bridge'\\)`, 'm'), `${name}: 다리의 재질이다`);
    assert.match(text, new RegExp(`^  const ${maker} = kind => .*\\.\\.\\.deckPull`, 'm'), `${name}: 깊이를 같은 만큼 당긴다`);
  }
});

test('월드컵대교의 차선은 두 방향을 따로 세 차로씩 긋고, 중앙분리대를 비우고, 끊기지 않는다', () => {
  const lanes = deckLanes(deck), at = (s, sign) => lanes.filter(({ path }) => path.slice(1).some((b, i) => {
    const [[p, u], [q, v]] = [place(path[i]), place(b)], t = (s - p) / (q - p);
    return t >= 0 && t <= 1 && (u + (v - u) * t) * sign > 0;
  }));
  for (let s = -500; s <= 640; s += 10) for (const sign of s === -210 ? [-1] : [-1, 1]) {
    const [lane, more] = at(s, sign);
    assert.ok(lane && !more && lane.oneway, `${s} ${sign}`);
    // 한 방향 차도의 차로 수(roads.js).
    assert.equal(Math.floor((lane.widthM - .4) / 3), sign > 0 && s < -210 ? 2 : 3, `${s} ${sign}`);
  }
  const kerb = group.children.find(mesh => mesh.material === mats.footway).geometry.attributes.position.array, strip = [];
  for (let i = 0; i < kerb.length; i += 3) { const [s, off] = place([kerb[i], kerb[i + 2]]); if (s > -100 && s < 400 && Math.abs(off) < 8) strip.push(off); }
  assert.ok(Math.abs(Math.min(...strip) + 2.3) < .1 && Math.abs(Math.max(...strip) - 2.3) < .1);
});

test('월드컵대교의 교각은 측량한 자리에 서고, 주경간 225m에는 없고, 나머지에도 빈 구간이 없다', () => {
  const supports = new THREE.Group();
  for (const _ of supportSteps(supports, { ...data, mobility: { ...data.mobility, bridges: [deck] } }, () => 6, [], mats));
  const { piers } = supports.userData, stations = piers.map(({ at }) => place(at[0])[0]).sort((a, b) => a - b);
  for (const s of [-288, -208, 9.3, 234, 332, 647]) assert.ok(stations.some(at => Math.abs(at - s) < 1), String(s));
  assert.ok(!stations.some(s => s > 11 && s < 233), '주경간');
  assert.ok(!stations.some(s => s > -207 && s < 8), '남쪽 측경간');
  for (const { at } of piers) for (const point of at) assert.ok(containsPoint(deck, point));
  const outside = [-600, ...stations.filter(s => s > 332 || s < -334), 950];
  for (let i = 1; i < outside.length; i++) if (!(outside[i - 1] < 0 && outside[i] > 0)) assert.ok(outside[i] - outside[i - 1] < 90, `${outside[i - 1]} ~ ${outside[i]}`);
});

test('전차와 적은 월드컵대교의 주탑과 케이블을 피해 한쪽 차도로 지난다', () => {
  // 주탑과 케이블은 가운데 선에서 1.7m 안에 있고 전차의 폭은 9m다.
  const clear = line => {
    let least = Infinity;
    for (let i = 1; i < line.length; i++) for (let k = 0; k <= 40; k++) {
      const point = [0, 1].map(axis => line[i - 1][axis] + (line[i][axis] - line[i - 1][axis]) * k / 40), [s, off] = place(point);
      if (s < -110 || s > 210) continue;
      assert.ok(containsPoint(deck, point), point.join());
      least = Math.min(least, Math.abs(off));
    }
    return least;
  };
  const middle = deckLine(deck), line = besideTower(key, middle);
  assert.ok(clear(middle) < .1, '상판의 가운데 선은 주탑을 뚫는다');
  assert.ok(clear(line) > 7, String(clear(line)));
  assert.deepEqual(besideTower(key, middle.toReversed()), line.toReversed());
  assert.deepEqual([line[0], line.at(-1)], [middle[0], middle.at(-1)], '두 끝은 그대로 이어진다');
  assert.equal(besideTower('bridges/1:0', middle), middle);
  const wet = areaIndex(data.surface.water), decks = areaIndex(data.mobility.bridges), blocked = (x, z) => wet(x, z) && !decks(x, z);
  const [chase] = deckLines([{ ...deck, lane: carriageway(key) }], [], blocked);
  assert.ok(clear(chase.centerlines[0]) > 7, String(clear(chase.centerlines[0])));
});

test('월드컵대교 조각의 다리 그림은 고치기 전보다 많은 묶음을 쓰지 않는다', () => {
  // 2026-12-26에 잰 고치기 전의 수: 난간과 연석 26, 기둥과 머리보 10, 나머지 5.
  const whole = new THREE.Group();
  assembleBridges(whole, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, undefined, drivingLines(data.mobility.roads, data.viaducts?.strips));
  for (const _ of supportSteps(whole, data, () => 6, [], mats));
  assert.ok(whole.children.length <= 41, String(whole.children.length));
});

test('먼 한강의 월드컵대교에도 같은 자리에 같은 주탑이 선다', async t => {
  const { loadFarHan } = await import('./world-real/far-han.js'), { size, west, north } = index.grid;
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(new URL(`../public/cities/seoul/${url}`, import.meta.url))));
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  t.after(() => { delete globalThis.createImageBitmap; });
  // 원점을 조각의 한가운데에 두면 먼 한강의 좌표가 조각 안의 좌표와 같다.
  const [col, row] = tileOf(record.tile), far = await loadFarHan('', [west + (col + .5) * size, north - (row + .5) * size], index.grid, mats, '');
  const top = mesh => { const { array } = mesh.geometry.attributes.position, list = []; for (let i = 0; i < array.length; i += 3) list.push([array[i], array[i + 1], array[i + 2]]); return list.sort((a, b) => b[1] - a[1]).slice(0, 4).map(point => point.map(value => Math.round(value * 100) / 100).join()).sort(); };
  const meshes = []; far.group.traverse(mesh => { if (mesh.isMesh && mesh.geometry.attributes.position) meshes.push(mesh); });
  const near = group.children.find(mesh => mesh.material === mats.span && !mesh.isInstancedMesh);
  assert.ok(meshes.some(mesh => top(mesh).join(' ') === top(near).join(' ')), top(near).join(' '));
  // 높이 물러난 자유모드에서는 지은 구역의 바깥 변 안쪽으로 먼 물을 한 화소 더 깐다. 전투와 땅에서는 깔지 않는다.
  const { fragmentShader, uniforms } = meshes.find(({ name }) => name === 'Far Han River').material;
  assert.match(fragmentShader, /return hanHigh > 0\. && farBuilt\(at\) && distance\(at, hanAim\) <= hanOuter\s+&& !\(farBuilt/);
  assert.match(fragmentShader, /onePixel = fwidth\(point\.xz\)[\s\S]*!hanShown\(point\.xz\) && !hanEdge\(point\.xz, onePixel\)\) discard/);
  for (const [height, share] of [[undefined, 0], [300, 0], [961, 1]]) {
    far.update({ x: 0, z: 0 }, 0, 1, true, 0, height);
    assert.equal(uniforms.hanHigh.value, share, `${height}`);
  }
});
