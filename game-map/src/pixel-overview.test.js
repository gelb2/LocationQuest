// 정본: [2D 이동 중의 지도](../../design/RENDERING-STRATEGY-CANON.md#2d-이동-중의-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileFetch } from './file-fetch.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { tileFrame } from './mapped/tile-index.js';
import { cityReader } from './pixel-real/city-tiles.js';
import { overview } from './pixel-real/overview.js';
import { streetLines, traceStreets } from './pixel-real/preview-streets.js';
import { drawCached } from './pixel-real/tiles.js';

const index = { regions: { home: [200000, 540000] }, grid: { size: 960, west: 210240, north: 551040 }, tiles: {} };
const land = () => ({ cities: [{ id: 'seoul', base: 's' }], index, frame: tileFrame(index, 'home'), region: 'home', ownerOf: () => 'seoul' });
const tick = () => new Promise(resolve => setImmediate(resolve));
function context() {
  const calls = [];
  return { calls, canvas: { width: 320, height: 200 }, save() {}, restore() {}, beginPath() {}, stroke() {}, rect() {}, clip() {},
    drawImage(...args) { calls.push(args); }, moveTo(...args) { calls.push(args); }, lineTo(...args) { calls.push(args); } };
}

test('먼 곳으로 옮기면 목적지 원경과 길이 같은 원점과 높이에서 만난다', async () => {
  let closed = 0;
  const image = { close() { closed++; } }, ctx = context();
  const preview = overview(land(), () => {}, async () => ({ image, west: 210240, north: 551040, span: 38400 }), async () => [[20, 10, 40, 20]]);
  await tick();
  preview.paint(ctx, { left: 5120, top: -5551, metres: 2, level: 100 }, false);
  assert.deepEqual(ctx.calls, [[image, 0, 0, 19200, 19200], [10, 5], [20, 10]]);
  preview.stop();
  assert.equal(closed, 1);
});

test('늦게 합친 도시는 한 번만 요청하고, 지도를 닫은 뒤 끝난 해독도 해제한다', async () => {
  let asked = 0, closed = 0, changes = 0;
  const city = land(), signals = [];
  const preview = overview(city, () => changes++, async (base, signal) => {
    signals.push(signal);
    asked++;
    return { image: { close() { closed++; } } };
  }, async () => { throw new Error('길을 열 수 없음'); });
  await tick();
  assert.equal(changes, 1);
  city.cities.push({ id: 'gwangju', base: 'g' });
  preview.join();
  preview.join();
  preview.stop();
  await tick();
  assert.ok(signals.every(signal => signal.aborted));
  assert.deepEqual([asked, closed, changes], [2, 2, 1]);
});

test('같은 자리와 빛의 지형만 확대한다. 더 가까운 배율을 위에 놓는다', () => {
  const make = (metres, col, dusk = false) => ({ metres, col, row: 0, dusk, canvas: metres });
  const ctx = context();
  drawCached(ctx, [make(1.2, -2), make(.8, -2), make(2.4, -1), make(1.2, 5), make(1.6, -1, true)], { left: -560, top: 10, metres: .8 }, false);
  assert.deepEqual(ctx.calls.map(row => row.map(n => Number(n.toFixed(6)))), [[2.4, -16, -10, 576, 576], [1.2, -16, -10, 288, 288]]);
});

const street = { source: 'osm', role: 'residential', widthM: 6, centerlines: [[[-200, 10], [500, 10]], [[10, 120], [10, 130]]] };

test('작은 길은 원본 중심선만 쓰고 서로 떨어진 두 선을 잇지 않는다', () => {
  const skip = [{ source: 'route' }, { role: 'footway' }, { role: 'primary_link' }, { widthM: 16 }, { block: true }, { tunnel: true }, { bridge: true }, { layer: -1 }];
  const lines = streetLines([street, ...skip.map(change => ({ ...street, ...change }))]);
  const ctx = context();
  traceStreets(ctx, lines, 0, 0, 1);
  assert.deepEqual(ctx.calls, [[-200, 10], [500, 10], [10, 120], [10, 130]]);
  assert.equal(streetLines(Array(1000).fill(street)).byteLength <= 32768, true);
});

test('조각 가운데에서 잰 작은 길이 큰길과 같은 화소에서 만나고 큰길에 테두리가 보인다', async () => {
  const rows = [], ctx = context();
  ctx.stroke = () => rows.push([ctx.strokeStyle, ctx.lineWidth]);
  const preview = overview(land(), () => {}, async () => { throw Error('원경 없음'); }, async () => [[480, 480, 500, 490]]);
  const lines = streetLines([{ ...street, centerlines: [[[0, 0], [20, 10]]] }]);
  await tick();
  // 조각 0_0의 중심은 (10720, -10560). 중심보다 서쪽 20m, 북쪽 10m에서 그린다.
  preview.paint(ctx, { left: 5350, top: -5316, metres: 2, level: 100 }, false, new Map([['0_0', lines]]));
  assert.deepEqual(ctx.calls, [[10, 5], [20, 10], [10, 5], [20, 10]]);
  assert.deepEqual(rows, [['#615c51', 1], ['#554e47', 4], ['#dbcdb3', 2]]);
  preview.stop();
});

test('남산과 광주 터미널의 실제 조각에서 상세 그림을 만들기 전에 작은 길을 받는다', async () => {
  for (const [path, region, lon, lat] of [['cities/seoul/', 'namsan', 126.9882957, 37.5512691], ['', 'gyeongan', 127.2612924, 37.409909]]) {
    const base = new URL('../public/' + path, import.meta.url).href;
    const index = await loadTileIndex(base, { fetcher: fileFetch }), frame = tileFrame(index, region);
    const id = frame.at(...frame.point(lon, lat));
    let sent;
    const read = cityReader({ base, index, frame, seoul: Boolean(path), fetcher: fileFetch, streets(tile, roads) {
      assert.equal(tile, id);
      sent = streetLines(roads);
    } });
    const found = await read(id);
    assert.ok(sent.length > 0 && sent.byteLength <= 32768, id);
    assert.deepEqual(sent, streetLines(found.data.mobility.roads));
  }
});
