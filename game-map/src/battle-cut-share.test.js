// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 삼각형이 많은 전용 모형을 여러 프레임에 나눠 자를 때, 다 자르기 전에는 원래 모습이 서 있고 결과는 한 번에 자른 것과 같은지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { battle, seedRandom } from '../../verification/cut-alloc/fixture.mjs';
import { soup } from './battle/cut.js';
import { battleWork } from './battle/work.js';

seedRandom();
const site = await battle(), { field } = site, falls = [];
Object.assign(field, { puff() {}, grain() {}, crack() {}, onCollapse: b => falls.push(b) });
const item = { id: 'gis_buildings/1:0', baseY: 0, heightM: 48, floors: 14, year: 2002, use: '업무시설', source: 'gis_buildings', roof: 'flat', holes: [], point: [0, 0], ring: [[-15, -12], [15, -12], [15, 12], [-15, 12], [-15, -12]] };
const wall = new T.MeshStandardMaterial({ name: 'model' });
const model = Array.from({ length: 4 }, (_, k) => ({ material: wall, from: soup({ geometry: new T.BoxGeometry(30 - k, 48, 24 - k, 22, 22, 22).translate(0, 24, 0) }) }));
const vertices = model.reduce((sum, { from }) => sum + from.count, 0);
/** 전용 모형이 선 건물 하나. 조각의 합친 메쉬에 그 건물의 구간이 있다. */
function stand(id = '0_0') {
  field.tiles.clear();
  const tile = { id, offset: [0, 0], state: 'built', replaced: new Set(), terrainAt: () => 0, group: new T.Group(), data: { structures: { buildings: [item] } } };
  const merged = new T.Mesh(new T.BoxGeometry(30, 48, 24), wall), { geometry } = merged;
  geometry.userData.owners = [[item.id, 0, geometry.attributes.position.count]];
  tile.group.add(merged);
  field.tiles.set(id, tile);
  field.openBuildings(tile);
  field.joinRuins(tile, tile.group);
  const [b] = tile.houses;
  Object.assign(b, { special: true, model });
  return { tile, b, corners: () => geometry.attributes.position.array.filter(v => v).length };
}
const bound = b => (b.frame?.levels ?? []).reduce((sum, grp) => sum + grp.userData.cuts.reduce((n, mesh) => n + mesh.geometry.drawRange.count, 0), 0);
const borrowed = () => site.cut.cutCounts().reduce((sum, bin) => sum + bin.active, 0);
const hurt = b => { field.beforeDamage(b, b.maxHp * .1); b.hp -= b.maxHp * .1; };

test('전용 모형은 한 프레임에 조금씩 자르고, 다 자를 때까지 원래 모습이 서 있다', () => {
  const { b, corners } = stand(), whole = corners();
  assert.ok(vertices > 50000, String(vertices));
  field.part(b);
  const once = site.shapes();
  field.restoreBuildings();
  assert.equal(borrowed(), 0);
  Object.assign(b, { special: true, model });
  hurt(b);
  let frames = 0, had = 0, most = 0;
  while (!b.group && frames < 60) {
    site.step(1);
    frames++;
    most = Math.max(most, bound(b) - had);
    had = bound(b);
    if (!b.group) { assert.equal(corners(), whole, '자르는 동안 합친 메쉬가 지워졌다'); assert.equal(site.shapes().used, 0, '자르는 동안 조각이 보인다'); assert.equal(b.pivot, null); }
  }
  assert.ok(frames > 2 && frames <= 6, `${frames}프레임`);
  assert.ok(most < vertices * .55, `한 프레임에 ${most}`);
  assert.equal(corners(), 0);
  const shared = site.shapes();
  assert.deepEqual([shared.used, shared.hash], [once.used, once.hash]);
  field.restoreBuildings();
});

test('느린 기기에서도 자르는 일이 여섯 프레임에 고르게 나뉜다', t => {
  // 삼각형을 훑을 때마다 시계가 간다. 한 번 훑는 데 맥에서는 0.1ms, 느린 기기에서는 4ms 가 걸린 것으로 본다.
  const box = soup({ geometry: new T.BoxGeometry(30, 48, 24, 18, 18, 18).translate(0, 24, 0) }), shares = [];
  let clock = 0, scans = 0, pace = 0;
  t.mock.method(performance, 'now', () => clock);
  const parts = Array.from({ length: 14 }, () => ({ material: wall, from: Object.defineProperty({ ...box }, 'first', { get() { scans++; clock += pace; return 0; } }) }));
  for (pace of [.1, 4]) {
    const { b } = stand(), work = [];
    b.model = parts;
    hurt(b);
    for (let was = 0; !b.group && work.length < 60;) { scans = 0; site.step(1); const laid = bound(b); work.push(scans * box.count + (laid - was) * 2); was = laid; }
    const mean = work.reduce((sum, value) => sum + value, 0) / work.length;
    assert.ok(work.length <= 6, `${pace}ms: ${work.length}프레임`);
    assert.ok(Math.max(...work) < mean * 1.3, `${pace}ms: 한 프레임의 일 ${work.join(' ')}`);
    shares.push(work);
    field.restoreBuildings();
  }
  assert.deepEqual(shares[1], shares[0], '기기의 빠르기에 따라 나눈 몫이 다르다');
});

test('큰 부품을 자르는 사이에 다른 파괴 계산이 자리를 찾으면 모으던 조각만 내려놓고 이어서 자른다', () => {
  const large = [{ material: wall, from: soup({ geometry: new T.BoxGeometry(30, 48, 24, 48, 48, 48).translate(0, 24, 0) }) }], sums = [];
  let kept = 0;
  for (const way of ['한 번에', '끼어들어']) {
    const { b } = stand();
    b.model = large;
    if (way === '한 번에') field.part(b);
    else {
      hurt(b);
      for (let i = 0; !b.group && i < 60; i++) {
        site.step(1);
        const was = bound(b), standing = !b.group, work = battleWork();
        assert.ok(work.mark() === 0 && work.free === work.counts().vertices);
        assert.equal(!b.group, standing, '끼어든 계산 때문에 남은 것을 한 프레임에 다 잘랐다');
        if (bound(b) > was) kept++;
      }
    }
    sums.push(bound(b));
    field.restoreBuildings();
    assert.equal(borrowed(), 0, way);
  }
  assert.ok(kept > 0, '모으던 조각이 없었다');
  assert.equal(sums[1], sums[0]);
});

test('작업 자리에 모은 명소 모형도 나눠 자르고, 그 사이 다른 파괴 계산이 자리를 찾으면 먼저 마친다', () => {
  const box = new T.BoxGeometry(30, 48, 24, 30, 30, 30).translate(0, 24, 0), mesh = Object.assign(new T.Mesh(box, wall), { userData: { stands: [item.id], placed: new T.Matrix4() } });
  for (const name of ['color', 'finish']) box.setAttribute(name, new T.BufferAttribute(new Float32Array(box.attributes.position.count * 3).fill(.5), 3));
  const ids = Uint32Array.from(box.index.array), landmark = [{ mesh, material: wall, faces: new Uint32Array(0), was: new Uint32Array(0), ids, top: 48 }];
  const shapes = [];
  for (const way of ['한 번에', '나눠서', '끼어들어']) {
    const { b } = stand();
    b.model = landmark;
    if (way === '한 번에') field.part(b);
    else {
      hurt(b);
      site.step(1);
      assert.ok(!b.group && bound(b) === 0, `${way}: 첫 프레임에는 모형을 읽기만 한다`);
      if (way === '끼어들어') { const work = battleWork(); assert.ok(b.group, '자르던 건물이 남아 있다'); assert.equal(work.mark(), 0); assert.equal(work.free, work.counts().vertices); }
      for (let i = 0; !b.group && i < 60; i++) site.step(1);
    }
    shapes.push(Object.values(site.shapes()).join());
    field.restoreBuildings();
    assert.equal(battleWork().mark(), 0, way);
    assert.equal(borrowed(), 0, way);
  }
  assert.deepEqual(shapes, [shapes[0], shapes[0], shapes[0]]);
});

test('자르는 중에 무너지면 다 자른 다음 프레임에 무너지기 시작한다', () => {
  const { b } = stand();
  falls.length = 0;
  field.beforeCollapse(b, new T.Vector3(1, 0, 0), new T.Vector3(b.x, 2, b.z));
  let frames = 0;
  while (!falls.length && frames < 60) { const parted = Boolean(b.group); site.step(1); frames++; if (falls.length) assert.ok(parted, '떼어 낸 프레임에 무너졌다'); }
  assert.deepEqual(falls, [b]);
  assert.ok(frames <= 6, `${frames}프레임`);
  field.restoreBuildings();
});

test('맞아서 무너질 때 모형을 처음 읽은 프레임에는 자르지 않는다', () => {
  const { tile, b } = stand();
  tile.group.children[0].geometry.userData.whole = true;
  tile.replaced.add(item.id);
  field.joinRuins(tile, tile.group);
  Object.assign(b, { special: false, model: undefined });
  falls.length = 0;
  field.beforeCollapse(b, new T.Vector3(1, 0, 0), new T.Vector3(b.x, 2, b.z));
  assert.ok(b.model?.length, '모형을 읽지 않았다');
  field.updateRuins(0);
  assert.ok(!b.group && bound(b) === 0, '읽은 프레임에 자르기까지 했다');
  let frames = 0;
  while (!falls.length && frames < 60) { site.step(1); frames++; }
  assert.deepEqual(falls, [b]);
  assert.ok(frames <= 7, `${frames}프레임`);
  field.restoreBuildings();
  assert.equal(borrowed(), 0);
});

test('자르는 중에 밀면 그 자리에서 끝까지 자르고, 도시를 복구하거나 조각을 닫으면 빌린 칸을 모두 돌려준다', () => {
  for (const way of ['밀기', '복구', '닫기']) {
    const { tile, b, corners } = stand(), whole = corners();
    hurt(b);
    site.step(1);
    assert.ok(!b.group && bound(b), way);
    if (way === '밀기') { field.part(b); assert.ok(b.group); assert.equal(corners(), 0); field.restoreBuildings(); }
    else if (way === '복구') field.restoreBuildings();
    else field.closeBuildings(tile);
    assert.equal(borrowed(), 0, way);
    assert.equal(field.buildingCounts().active, 0, way);
    if (way !== '닫기') assert.equal(corners(), whole, way);
    site.step(20);
    assert.equal(borrowed(), 0, way);
  }
});
