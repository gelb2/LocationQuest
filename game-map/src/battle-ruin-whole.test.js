// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 한 건물의 것은 함께 나타나고 함께 사라진다. 칸이 가장 적은 터치 기기 값으로 실제 서울 건물을 한꺼번에 무너뜨린다.
import assert from 'node:assert/strict';
import test from 'node:test';

// 칸의 수는 모듈을 읽을 때 정한다.
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { maxTouchPoints: 5, platform: 'iPad', userAgent: 'iPad' } });
Object.assign(globalThis, { matchMedia: () => ({ matches: true }), screen: { width: 820, height: 1180 } });
const { battle, realBuildings, seedRandom } = await import('../../verification/cut-alloc/fixture.mjs');
seedRandom();
const site = await battle(), { field, cut, T } = site;
const { hooks } = await import('./battle/hooks.js');
const { ownership } = await import('./world-real/geometry.js');
const { assembleBuildings } = await import('./world-real/buildings.js');
const { ruinLayer, siteMost } = await import('./battle/ruin-lay.js');

const count = { crash: 0, collapse: 0, ended: [] };
const { crash, endFall } = field;
field.crash = (b, hit) => { count.crash++; crash(b, hit); };
field.endFall = b => { count.ended.push(b); endFall(b); };
field.onCollapse = () => { count.collapse++; };
const wipe = () => {
  field.restoreBuildings();
  for (const tile of [...field.tiles.values()]) { field.closeBuildings(tile); field.tiles.delete(tile.id); }
  Object.assign(count, { crash: 0, collapse: 0, ended: [] });
};
const hit = b => field.beforeCollapse(b, new T.Vector3(1, 0, 0), new T.Vector3(b.x, b.baseY + 2, b.z));
/** 층마다 화면에 걸린 조각의 수. 깨진 단면은 나중에 붙으므로 세지 않는다. */
const hung = b => b.tiers.map(({ grp }) => grp.visible ? grp.userData.cuts.filter(mesh => !mesh.userData.torn).length : -1);

test('터치 기기의 절단 칸 값으로 돈다', () => {
  assert.deepEqual(cut.stock.filter(([kind]) => kind === 'wall'), [['wall', 300, 42], ['wall', 900, 6], ['wall', 4200, 8]]);
});

const tall = () => [...realBuildings('10_20')].sort((a, b) => b.heightM - a.heightM);
for (const [name, items, early] of [
  ['낮은 12채', () => realBuildings('10_10').slice(0, 12), false],
  ['높은 6채', () => tall().slice(0, 6), false],
  ['20채', () => tall().slice(0, 20), true],
  ['32채', () => tall().slice(0, 32), true],
]) test(`${name}를 한꺼번에 무너뜨려도 서 있는 층에서 조각이 빠지지 않는다`, t => {
  t.after(wipe);
  const row = site.open(name, items()).houses.filter(b => !b.lasting);
  for (const b of row) hit(b);
  const first = new Map(), bare = new Set();
  for (let frame = 0; frame < 2400; frame++) {
    site.step(1);
    for (const b of row) {
      if (!b.group) continue;
      const now = hung(b);
      if (!first.has(b)) first.set(b, now);
      // 층 전체가 숨은 것(-1)은 다 눌려 앉은 것이다.
      if (now.some((n, i) => n >= 0 && (n === 0 || n < first.get(b)[i]))) bare.add(b.id);
    }
    if (row.every(b => b.state === 'ruined')) break;
  }
  assert.deepEqual([...bare], [], '벽 없이 뜬 건물');
  assert.ok(row.every(b => b.state === 'ruined'), '무너지지 않은 건물이 있다');
  assert.ok(row.every(b => b.rubbleMesh || field.ruinsWaiting()), '잔해가 없다');
  assert.equal(count.collapse, row.length, '기록은 건물마다 한 번이다');
  if (!early) assert.equal(count.ended.length, 0, '일찍 잔해로 바꿨다');
});

/** 지도가 세운 합친 벽. */
function merged(tile, items) {
  const group = new T.Group();
  ownership.on = true;
  assembleBuildings(group, items, site.mats);
  ownership.on = false;
  ownership.id = undefined;
  // 지도가 외벽에 적는 표시. 전투는 이것으로 층 묶음이 대신하는 벽을 가린다.
  group.traverse(mesh => { if (mesh.geometry) mesh.userData.part = 'facade'; });
  field.joinRuins(tile, group);
  return group;
}
const standing = (group, id) => {
  let many = 0;
  group.traverse(({ geometry }) => {
    for (const [owner, start, size] of geometry?.userData.owners ?? []) if (owner === id) for (let i = start * 3; i < (start + size) * 3; i++) if (geometry.attributes.position.array[i]) many++;
  });
  return many;
};

test('무너질 차례에 통째로 치운 건물은 다시 무너뜨리지 않고 한 번만 적는다', t => {
  t.after(wipe);
  const tile = site.open('차례', realBuildings('10_10').slice(0, 3)), [b] = tile.houses;
  hit(b);
  assert.ok(b.group && b.state === 'collapsing');
  const grp = b.tiers[0].grp;
  grp.userData.lose(0, false);
  grp.userData.lose(4, true);
  assert.ok(b.group, '숨긴 조각과 단면은 건물을 치우지 않는다');
  grp.userData.lose(4, false);
  assert.equal(b.group, null);
  assert.equal(b.state, 'ruined');
  const rubble = b.rubbleMesh;
  assert.ok(rubble);
  site.step(200);
  assert.equal(count.crash, 0);
  assert.equal(count.collapse, 1);
  assert.equal(b.rubbleMesh, rubble);
  assert.ok(hooks.fallen.get('차례').has(b.id));
});

test('떼어 낸 뒤에 들어온 외벽도 무너질 때 지운다', t => {
  t.after(wipe);
  const items = realBuildings('10_10').slice(0, 3), tile = site.open('늦은벽', items), [b] = tile.houses;
  hit(b);
  const late = merged(tile, items);
  assert.ok(standing(late, b.id) > 0, '들어온 외벽이 있어야 재현이다');
  site.step(4);
  assert.equal(count.crash, 1);
  assert.equal(standing(late, b.id), 0);
  assert.ok(standing(late, tile.houses[1].id) > 0);
});

test('잔해가 놓인 건물의 목록은 짓고 치우는 것을 따른다', async t => {
  t.after(wipe);
  const { ruinRubble } = await import('./battle/ruin-rubble.js');
  const plain = new T.MeshStandardMaterial(), rubble = ruinRubble(site.mats, { shards: [], shardOf: () => plain }, () => true);
  rubble.reserve();
  const houses = site.open('목록', realBuildings('10_10').slice(0, 4)).houses, ids = () => rubble.laid.list.map(b => b.id).sort();
  for (const b of houses) b.rubbleMesh = rubble.build(b);
  assert.deepEqual(ids(), houses.map(b => b.id).sort());
  let { turn } = rubble.laid;
  rubble.clear(houses[1]); houses[1].rubbleMesh = null;
  assert.deepEqual(ids(), houses.filter(b => b !== houses[1]).map(b => b.id).sort());
  assert.ok(rubble.laid.turn > turn);
  // 다시 놓아도 한 번만 든다.
  turn = rubble.laid.turn;
  houses[1].rubbleMesh = rubble.build(houses[1]);
  rubble.build(houses[0]);
  assert.deepEqual(ids(), houses.map(b => b.id).sort());
  assert.ok(rubble.laid.turn > turn);
  for (const b of houses) { rubble.clear(b); b.rubbleMesh = null; }
  assert.deepEqual(ids(), []);
});

test('잔해 자리는 화면에 안 드는 먼 것부터, 벽과 뼈대를 함께 거둔다', t => {
  const { groundParts, floorDust } = field;
  t.after(() => { Object.assign(field, { groundParts, floorDust }); field.tiles.clear(); });
  const seen = new Set(), cleared = [], dust = [];
  let free = 0;
  const tile = { id: 'a', state: 'built' };
  const house = (id, x) => ({ id, x, z: 0, w: 10, d: 10, baseY: 0, state: 'ruined', fellAt: -99, tile, rubbleMesh: { userData: { scraps: Array(siteMost).fill(true), cuts: [] } } });
  const near = house('가까운', 20), far = house('먼', 300), watched = house('보이는', 500);
  seen.add(watched);
  field.tiles.clear();
  field.tiles.set('a', Object.assign(tile, { houses: [near, far, watched] }));
  field.groundParts = { spare: () => free };
  field.floorDust = (...at) => dust.push(at);
  const layer = ruinLayer({ laid: { list: [near, far, watched], turn: 0 }, bank: undefined, wallSize: () => 0, build: () => 'rubble', clear: b => { cleared.push(b.id); free = siteMost; } }, () => {}, b => seen.has(b));
  layer.fell(house('막', 0));
  assert.deepEqual(cleared, ['먼']);
  assert.equal(far.rubbleMesh, null);
  assert.equal(dust.length, 0, '안 보이는 것은 먼지 없이 거둔다');
  // 보이지 않는 건물을 위해서는 보이는 잔해를 거두지 않는다.
  cleared.length = free = 0;
  near.rubbleMesh = null;
  far.rubbleMesh = null;
  layer.lay(0, 0);
  layer.open(far);
  layer.lay(0, 0);
  assert.deepEqual(cleared, []);
  // 막 무너진 건물은 남은 것이 보이는 것뿐이면 먼지를 내고 거둔다.
  layer.fell(house('또', 0));
  assert.deepEqual(cleared, ['보이는']);
  assert.equal(dust.length, 1);
});
