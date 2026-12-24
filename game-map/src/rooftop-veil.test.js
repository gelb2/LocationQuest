import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, OrthographicCamera, Vector3 } from 'three';
import { makeRoofProps, roofCapacity, roofLists } from './world-real/roof-props.js';
import { assembleBuildingDetails, buildingDetailSteps, roofSkylineSteps, rooftopLists } from './world-real/building-details.js';
import { gable } from './world-real/residential-roofs.js';
import { drain } from './world-real/steps.js';
import { ownership } from './world-real/geometry.js';

const base = { source: 'gis_buildings', use: '단독주택', floors: 2, baseY: 8.3, heightM: 6.2, roof: 'flat', holes: [] };
const home = (x, name) => {
  for (let i = 0; ; i++) {
    const item = { ...base, id: `gis_buildings/1117000${name}${i}`, point: [x + 6, 4], ring: [[x, 0], [x + 12, 0], [x + 12, 8], [x, 8], [x, 0]] };
    if (!gable(item)) return item;
  }
};
const items = [home(0, 'a'), home(12, 'b')];

const tileLists = () => {
  const lists = roofLists();
  drain(buildingDetailSteps(new Group(), { structures: { buildings: items } }, new Set(), () => false, lists));
  for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
  return lists;
};
const count = lists => lists && Object.values(lists).reduce((sum, list) => sum + list.length / 7, 0);
const total = props => Object.values(props.counts()).reduce((a, b) => a + b, 0);

test('무너진 건물의 옥상 물건만 감추고 되돌리면 그대로 돌아온다', () => {
  const props = makeRoofProps(), camera = new OrthographicCamera(), centre = new Vector3(), tile = {}, offset = [1234.567, -987.654];
  try {
    const placed = tileLists();
    props.add(tile, offset, placed);
    const before = Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, [...list]]));
    centre.set(offset[0], 0, offset[1]);
    const all = () => { props.update(camera, centre); return total(props); };
    const whole = all(), own = count(rooftopLists(items[0])), meshes = [...props.group.children];
    assert.ok(own >= 5);
    props.veil(tile, offset, items[0].id, rooftopLists(items[0]));
    assert.equal(all(), whole - own);
    props.veil(tile, offset, items[0].id, rooftopLists(items[0]));
    assert.equal(all(), whole - own);
    props.unveil(tile, items[0].id);
    props.unveil(tile, items[0].id);
    assert.equal(all(), whole);
    assert.deepEqual(Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, [...list]])), before);
    assert.deepEqual(props.group.children, meshes);
  } finally { props.dispose(); }
});

test('조각의 옥상 물건이 늦게 놓여도 감춘 건물의 것은 나오지 않는다', () => {
  const props = makeRoofProps(), camera = new OrthographicCamera(), tile = {};
  try {
    props.veil(tile, [0, 0], items[1].id, rooftopLists(items[1]));
    const lists = tileLists(), whole = count(lists), own = count(rooftopLists(items[1]));
    props.add(tile, [0, 0], lists);
    props.update(camera, new Vector3());
    assert.equal(total(props), whole - own);
  } finally { props.dispose(); }
});

test('떼어 낸 저층 주택은 인스턴스와 같은 자리에 난간과 옥상 물건을 갖고 선다', () => {
  const made = new Group(), item = items[0];
  assembleBuildingDetails(made, { structures: { buildings: [item] } }, new Set(), () => true);
  const points = made.children[0].geometry.attributes.position, roofY = item.baseY + item.heightM, lists = rooftopLists(item);
  for (const [kind, list] of Object.entries(lists)) for (let at = 0; at < list.length; at += 7) {
    let near = false;
    for (let i = 0; i < points.count && !near; i++) near = points.getY(i) >= roofY - .01 && Math.hypot(points.getX(i) - list[at], points.getZ(i) - list[at + 2]) <= (kind === 'parapet' ? list[at + 4] / 2 + .2 : 2.2);
    assert.ok(near, kind);
  }
});

const block = { ...base, id: 'gis_buildings/4100000001', use: '업무시설', floors: 8, heightM: 27, point: [20, 12], shops: [], ring: [[0, 0], [40, 0], [40, 24], [0, 24], [0, 0]] };
const towerBlock = { ...block, id: 'gis_buildings/4100000002', role: 'apartments' };

const built = (item, roofs, cover) => {
  const made = new Group(), lists = roofs ? roofLists() : undefined;
  drain(buildingDetailSteps(made, { structures: { buildings: [item] } }, new Set(), () => true, lists, cover));
  return { lists, points: made.children[0]?.geometry.attributes.position };
};

test('평지붕 건물의 승강기탑·계단실·물탱크·실외기는 인스턴스로 놓고 합친 도형에서 뺀다', () => {
  for (const item of [block, towerBlock]) {
    const merged = built(item), split = built(item, true), own = rooftopLists(item);
    const instances = count(split.lists), used = Object.entries(split.lists).filter(([, list]) => list.length).map(([kind]) => kind);
    assert.ok(instances >= 2 && used.every(kind => ['stair', 'cistern', 'unit', 'tower', 'fan'].includes(kind)));
    assert.equal(used.includes('tower'), item === towerBlock);
    for (const [kind, list] of Object.entries(own)) assert.deepEqual([...list], [...new Float32Array(split.lists[kind])]);
    // 꼭짓점 하나가 20B, 인스턴스 하나가 목록 28B 와 자리 78B 다.
    const saved = (merged.points.count - split.points.count) * 20;
    assert.ok(saved > instances * 106 * 3, `${saved} ${instances}`);
    for (const list of Object.values(own)) for (let at = 0; at < list.length; at += 7) {
      let near = false;
      for (let i = 0; i < merged.points.count && !near; i++) near = merged.points.getY(i) >= item.baseY + item.heightM - .11 && Math.hypot(merged.points.getX(i) - list[at], merged.points.getZ(i) - list[at + 2]) <= 4.6;
      assert.ok(near);
    }
  }
});

test('가림 번호는 색 번호 위에 얹혀 인스턴스로 가고, 처음 잡은 묶음을 바꾸지 않는다', () => {
  const props = makeRoofProps(), camera = new OrthographicCamera(), tile = {};
  try {
    const { lists } = built(block, true, () => 321);
    for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
    const meshes = [...props.group.children], whole = count(lists);
    props.add(tile, [0, 0], lists);
    props.update(camera, new Vector3());
    assert.equal(total(props), whole);
    for (const mesh of meshes) {
      assert.equal(mesh.instanceMatrix.count, roofCapacity[mesh.name.split(' ').at(-1)]);
      for (let i = 0; i < mesh.count; i++) assert.equal(mesh.geometry.attributes.coverOwner.getX(i), 321);
    }
    assert.deepEqual(props.group.children, meshes);
    props.veil(tile, [0, 0], block.id, rooftopLists(block));
    props.update(camera, new Vector3());
    assert.equal(total(props), 0);
  } finally { props.dispose(); }
});

test('좁거나 높은 평지붕도 비지 않고, 흡출기는 한 동에 두 개까지다', () => {
  const narrow = { ...block, floors: 2, heightM: 7, point: [3, 2], ring: [[0, 0], [6, 0], [6, 4], [0, 4], [0, 0]] };
  const tall = { ...block, floors: 20, heightM: 64 };
  assert.ok(rooftopLists(narrow).unit.length);
  assert.ok(rooftopLists(tall).tower.length);
  for (let i = 0; i < 40; i++) assert.ok(rooftopLists({ ...block, id: 'gis_buildings/4100000' + i }).fan.length / 7 <= 2);
});

test('먼 옥상 상자는 건물마다 주인이 있고 밑면이 없으며, 칸마다 화면을 보는 면만 보낼 수 있다', t => {
  const before = { ...ownership };
  t.after(() => Object.assign(ownership, before));
  ownership.on = true;
  const mesh = drain(roofSkylineSteps([block, towerBlock], new Set())), { owners, spans } = mesh.geometry.userData, { position, normal, seat } = mesh.geometry.attributes;
  assert.deepEqual(owners.map(([id]) => id).sort(), [block.id, towerBlock.id].sort());
  assert.equal(owners.reduce((sum, [, , count]) => sum + count, 0), position.count);
  assert.ok(spans.turns);
  assert.equal(mesh.geometry.index.count % 30, 0, '상자 하나는 다섯 면이다');
  for (let i = 0; i < position.count; i++) {
    assert.ok(normal.getY(i) > -.01);
    assert.ok(Math.hypot(position.getX(i) - seat.getX(i), position.getZ(i) - seat.getY(i)) < 4.6);
  }
});
