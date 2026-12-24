// 정본: [절단 칸과 작업 자리](../../game-mode/README.md#지도-전투)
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
fixture.deregister();
const { bindPiece, cutCounts, mountPieces, piece, releaseCuts, stockPieces } = await import('./battle/cut.js');
const { field } = await import(stubs.get('field/hook.js'));

const material = new MeshBasicMaterial(), mats = new Proxy({}, { get: () => material }), step = 1 / 60;
stockPieces();
mountPieces(new Group(), { defer() {} }, material);
function battle() {
  for (const key of Object.keys(field)) delete field[key];
  Object.assign(field, { clock: 1, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, closeRoads() {}, clearStreet() {}, beforeDamage() {} });
  wireGround({ frame: { size: 512, half: 256, at: () => '' }, ground: () => 0 });
  wireDecks(null, { mats });
}
const rectangle = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
function tileOf({ bridges = [], strips = [], water = [] }, offset = [0, 0]) {
  const data = { manifest: { bounds: [0, 0, 0, 0], originWgs84: [127, 37] }, mobility: { bridges, roads: [], bikePaths: [] }, surface: { water }, street: { roadSurfaces: [] }, elevation: { waterY: 0 }, viaducts: { strips, piers: [] } };
  return { id: '1_1', offset, data, group: new Group(), owned: new Map() };
}
/** 길이 160m, 폭 10m, 높이 12m 고가. 단면은 16m마다다. */
const viaduct = { id: 7, name: '시험고가', kind: 'viaduct', lanes: 2, oneway: 0, from: 0, ends: [1, 1], p: Array.from({ length: 11 }, (_, i) => [i * 1600, -500, i * 1600, 500, 1200, 0]) };
const drawn = half => half.grp?.userData.cuts.length ?? 0;
const settle = () => { for (let i = 0; i < 600; i++) field.updateDecks(step); };
const hit = b => { b.state = 'collapsing'; b.fall(); };

/** 모든 종류의 빈 칸과 내줄 수 있는 칸을 멀쩡한 건물의 벽이 차지한다. */
function crowd() {
  const wall = new Group();
  wall.userData.house = { state: 'intact' };
  const shapes = { wall: { rim: 3 }, painted: { color: 3 }, plain: {}, detail: { finish: 3 } };
  for (let i = 0; i < 2; i++) for (const { kind, room, size } of cutCounts()) for (let k = i ? size - 1 : cutCounts().find(bin => bin.kind === kind && bin.room === room).active; k < size; k++) {
    const count = room, extra = Object.fromEntries(Object.entries(shapes[kind]).map(([name, width]) => [name, new Float32Array(count * width)]));
    bindPiece(piece({ count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2), ...extra }, material), wall);
  }
  return wall;
}
const all = () => cutCounts().reduce((sum, bin) => sum + bin.active, 0);

test('칸이 모자라 떨어진 조각의 그림을 내주면 밟는 면도 함께 빠지고, 남은 상판은 그림과 면이 모두 남는다', () => {
  battle();
  const tile = tileOf({ strips: [viaduct] });
  field.openDecks(tile);
  const { spans } = tile.decks[0], b = spans[2];
  hit(b);
  settle();
  const halves = b.halves;
  assert.equal(field.slabs.length, 2);
  assert.ok(halves.every(half => field.height(...half.center) > .1), '떨어진 조각을 밟는다');
  const wall = crowd();
  for (const half of halves) {
    assert.equal(drawn(half) > 0, field.slabs.includes(half.slab), '그림이 있는 조각만 밟는다');
    if (!half.grp) assert.equal(field.height(...half.center), 0);
  }
  assert.ok(halves.some(half => !half.grp), '모자란 만큼 떨어진 조각을 내준다');
  for (const { rest } of tile.decks) for (const section of rest) assert.ok(drawn(section) > 0);
  for (const other of spans) if (other !== b) assert.ok(field.deckAt(other.x, other.z, 12) !== undefined, '남은 상판 위를 달린다');
  releaseCuts(wall.userData);
  field.closeDecks(tile);
  assert.equal(field.slabs.length, 0);
  assert.equal(all(), 0);
});

test('떨어지는 도중에 그림을 내준 조각도 바닥에 닿은 뒤 밟는 면을 만들지 않고 칸은 끊긴 채로 끝난다', () => {
  battle();
  const tile = tileOf({ strips: [viaduct] });
  field.openDecks(tile);
  const b = tile.decks[0].spans[2];
  hit(b);
  const wall = crowd();
  settle();
  assert.equal(b.state, 'ruined');
  assert.equal(field.slabs.length, b.halves.filter(half => half.grp).length);
  releaseCuts(wall.userData);
  field.closeDecks(tile);
});

test('떠나 있는 동안 그림을 내준 지상 다리는 돌아오면 다시 서고, 끊긴 칸은 끊긴 채다', () => {
  battle();
  const deck = { id: 'deck', sourceId: '1', ring: rectangle(0, -6, 100, 6), holes: [], point: [50, 0], widthM: 12, deckY: 10, crossesWater: true, role: 'official_deck_outline' };
  const make = () => tileOf({ bridges: [deck], water: [{ ring: rectangle(10, -40, 90, 40), holes: [], role: 'surface' }] }, [2000, 0]);
  const tile = make();
  field.openDecks(tile);
  const { spans } = tile.decks[0];
  hit(spans[1]);
  settle();
  const had = spans.map(b => b.halves.map(drawn));
  assert.ok(had.flat().every(Boolean), JSON.stringify(had));
  let wall = crowd();
  assert.deepEqual([0, 2].map(i => spans[i].halves.map(drawn)), [had[0], had[2]], '열린 조각의 멀쩡한 칸은 빠지지 않는다');
  releaseCuts(wall.userData);
  field.closeDecks(tile);
  wall = crowd();
  assert.ok(spans[0].halves.some(half => !half.grp), '닫힌 조각의 칸은 다른 건물에 내준다');
  releaseCuts(wall.userData);
  field.openDecks(make());
  assert.deepEqual(spans.map(b => b.halves.map(drawn)), had);
  assert.deepEqual(spans.map(b => b.state), ['intact', 'ruined', 'intact']);
  assert.equal(field.slabs.length, 2);
});
