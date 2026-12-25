// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
// 땅도 상판처럼 한 층이다. 유닛은 발 높이에서 닿는 가장 높은 층을 밟는다: 땅에 묻힌 상판으로 떨어지지 않고, 상판 밑이나 터널 안에서 땅 위로 튀어 오르지 않는다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';

// 소리와 전차만 격리한다. 칸 나누기, 그림 짓기, 절단 칸, 낙하, 밟는 면은 실제 코드다.
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map(Object.entries({
  'audio/index.js': 'export const audio = { playBuildingCollapse() {} };',
  'field/hook.js': 'export const field = {};',
  'src/late.js': 'export const late = { camShake: 0 };',
  'tank/hull.js': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 } };',
  'world/buildings.js': 'export const rubbleMat = {}; export function spawnBuildingDebris() {} export function spawnFloorDust() {}',
  'enemies/assets.js': 'export const crushedWrecks = [], enemies = [];',
}).map(([end, source]) => [end, url(source)]));
const fixture = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.includes('/src/battle/')) for (const [end, stub] of stubs) if (('/' + id).endsWith('/' + end) || end === 'src/late.js' && id.endsWith('/late.js')) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireDecks } = await import('./battle/decks.js');
const { wireGround } = await import('./battle/ground.js');
const { fordDepthAt } = await import('./battle/ford.js');
fixture.deregister();
const { field } = await import(stubs.get('field/hook.js'));

const material = new MeshBasicMaterial(), mats = new Proxy({}, { get: () => material });
/** 길이 160m, 폭 10m, 높이 12m 고가. 땅은 서쪽 2m에서 오르기 시작해 x=80에서 상판과 만나고, 동쪽에서는 상판을 10m까지 덮는다. */
const hill = x => Math.max(2, Math.min(22, 12 + (x - 80) * .25));
function battle(roadAt = hill, water = [], waterY = 0) {
  for (const key of Object.keys(field)) delete field[key];
  Object.assign(field, { clock: 1, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, closeRoads() {}, clearStreet() {}, beforeDamage() {} });
  wireGround({ frame: { size: 512, half: 256, at: () => '1_1' }, ground: () => 0 });
  wireDecks(null, { mats });
  const p = Array.from({ length: 11 }, (_, i) => [i * 1600, -500, i * 1600, 500, 1200, 0]);
  const data = { manifest: { bounds: [0, 0, 0, 0], originWgs84: [127, 37] }, mobility: { bridges: [], roads: [], bikePaths: [] }, surface: { water }, street: { roadSurfaces: [] }, elevation: { waterY }, viaducts: { strips: [{ id: 7, name: '시험고가', kind: 'viaduct', lanes: 2, oneway: 0, from: 0, ends: [1, 1], p }], piers: [] } };
  const tile = { id: '1_1', offset: [0, 0], data, group: new Group(), owned: new Map(), roadAt, state: 'built' };
  field.tiles.set(tile.id, tile);
  field.openDecks(tile);
  return () => field.closeDecks(tile);
}
/** 전차(+0)와 적·호위전차(+.5)가 묻는 식으로 반 걸음씩 옮기며 높이를 잇는다. */
function walk(from, to, y, lift) {
  const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) * 2), heights = [];
  for (let i = 0; i <= steps; i++) heights.push(y = field.height(from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps, y + lift));
  return heights;
}
const jump = heights => Math.max(...heights.slice(1).map((y, i) => Math.abs(y - heights[i])));

test('땅이 상판을 덮은 자리에서는 땅을 밟아 떨어지지 않고, 상판이 드러나면 상판을 밟는다', t => {
  // 월드컵대교 북단은 땅 25.8m 밑에 상판 19.9m가 묻혀 있어, 고치기 전에는 땅 위의 전차가 4m 떨어졌다.
  t.after(battle());
  for (const lift of [0, .5]) {
    const west = walk([200, 0], [20, 0], 22, lift), east = walk([20, 0], [200, 0], 12, lift);
    for (const heights of [west, east]) assert.ok(jump(heights) < .3, String(jump(heights)));
    assert.equal(west.at(-1), 12, '드러난 상판 위를 달린다');
    assert.equal(east.at(-1), 22);
  }
  assert.equal(field.deckAt(120, 0, 30), undefined, '묻힌 상판 위의 유닛은 땅에 있다');
  assert.ok(field.deckAt(30, 0, 12), '드러난 상판은 그대로 상판이다');
});

test('상판 밑을 달리는 유닛은 땅에 그대로 있고 상판이나 언덕 위로 튀어 오르지 않는다', t => {
  t.after(battle());
  for (const lift of [0, .5]) {
    const under = walk([20, -40], [20, 40], 2, lift);
    assert.ok(under.every(y => y === 2), String(Math.max(...under)));
  }
  assert.equal(field.height(20, 0, 2.5), 2);
  assert.equal(field.height(20, 0, 12), 12);
});

test('고가를 타고 터널로 들어간 유닛은 산 위로 튀어 오르지 않고, 산 위의 유닛은 터널의 고가로 떨어지지 않는다', t => {
  // 내부순환로는 고가가 산 밑 17m로 들어간다.
  t.after(battle(x => x < 90 ? 2 : 29));
  for (const lift of [0, .5]) {
    for (const way of [[20, 150], [150, 20]]) assert.ok(walk([way[0], 0], [way[1], 0], 12, lift).every(y => y === 12));
    assert.ok(walk([95, 0], [200, 0], 29, lift).every(y => y === 29));
    assert.ok(walk([200, 0], [95, 0], 29, lift).every(y => y === 29));
  }
});

test('상판 높이로 판 도랑의 벽을 따라 달려도 벽을 타고 오르내리지 않고, 언덕 위의 유닛은 언덕에 남는다', t => {
  // 광잔교 동쪽: 길이 도랑의 벽을 따라가 땅이 1m마다 2~7m씩 오르내린다. 어떤 빠르기로 가도 상판에 남아야 한다.
  t.after(battle(x => x < 40 ? 12 : 12 + 3.5 + 3.5 * Math.sin(x * 1.7)));
  for (const lift of [0, .5]) for (const pace of [.02, .2, .5]) {
    let y = 12;
    for (let x = 20; x < 100; x += pace) { y += (field.height(x, 0, y + lift) - y) * .15; assert.ok(y < 12.6, `${pace} ${x} ${y}`); }
  }
  t.after(battle(x => x < 40 ? 12 : 24));
  for (const lift of [0, .5]) assert.equal(field.height(41, 0, 24 + lift), 24);
});

test('개울 위 상판을 덮은 흙에서는 높이만 땅을 따르고 물에 들지 않는다', t => {
  // 성산동의 고가(1026970700)에서 땅이 상판을 덮은 자리를 개울로 보아 전차가 8초씩 잠겼다.
  const ring = [[60, -8], [180, -8], [180, 8], [60, 8], [60, -8]];
  t.after(battle(hill, [{ role: 'surface', ring, holes: [], wide: true }], 24));
  const y = field.land(120, 0);
  assert.ok(field.waterBody(120, 0) && field.waterY(120, 0) > y && y > 20, '수면이 바닥보다, 바닥이 상판보다 높다');
  assert.equal(field.height(120, 0, y), y);
  assert.equal(fordDepthAt(field, 120, 0, y), -1);
});

test('땅이 끊긴 상판으로 적어 둔 다리는 묻힌 자리에서도 상판을 밟는다', t => {
  t.after(battle());
  const { bridge } = field.deckAt(30, 0, 12);
  bridge.dug = true;
  assert.equal(field.height(120, 0, 22), 12);
});

test('겹친 두 층에서 아래 상판만 묻히면 위 상판의 유닛은 위에 있다', t => {
  t.after(battle(() => 15));
  const deck = field.deckAt(40, 0, 12), upper = { ...deck, topAt: () => 24 };
  field.cellOf(40, 0).push(upper);
  t.after(() => { const cell = field.cellOf(40, 0); cell.splice(cell.indexOf(upper), 1); });
  assert.equal(field.height(40, 0, 24), 24);
  assert.equal(field.height(40, 0, 15.5), 15);
});

test('상판을 얇게 덮은 땅은 상판의 높이로 꺼지지 않고, 그 자리는 여전히 상판이다', t => {
  t.after(battle(() => 12.3));
  assert.equal(Math.round(field.height(40, 0, 12.3) * 10) / 10, 12.3);
  assert.ok(field.deckAt(40, 0, 12.3));
});
