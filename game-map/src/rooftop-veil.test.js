import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { makeRoofProps, roofCapacity, roofLists } from './world-real/roof-props.js';
import { assembleBuildingDetails, buildingDetailSteps, roofSkylineSteps, rooftopLists } from './world-real/building-details.js';
import { gable } from './mapped/roof-forms.js';
import { roofTints } from './world-real/roof-plan.js';
import { drawRules, hold } from './shared/draw-rules.js';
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
  const props = makeRoofProps(), camera = new OrthographicCamera(-900, 900, 900, -900, -900, 900), centre = new Vector3(), tile = {}, offset = [1234.567, -987.654];
  try {
    const placed = tileLists();
    props.add(tile, offset, placed);
    const before = Object.fromEntries(Object.entries(placed).map(([kind, list]) => [kind, [...list]]));
    centre.set(offset[0], 0, offset[1]);
    camera.position.copy(centre);
    camera.updateMatrixWorld();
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
  const props = makeRoofProps(), camera = new OrthographicCamera(-900, 900, 900, -900, -900, 900), tile = {};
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
    // 8층 업무 건물은 계단실 옆에 승강기탑이 서고, 아파트 탑은 승강기탑만 선다.
    assert.ok(used.includes('tower'));
    assert.equal(used.includes('stair'), item === block);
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
  const props = makeRoofProps(), camera = new OrthographicCamera(-900, 900, 900, -900, -900, 900), tile = {};
  try {
    const { lists } = built(block, true, () => 321);
    for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
    const meshes = [...props.group.children], whole = count(lists);
    props.add(tile, [0, 0], lists);
    props.update(camera, new Vector3());
    assert.equal(total(props), whole);
    for (const mesh of meshes) {
      assert.equal(mesh.instanceMatrix.count, roofCapacity[mesh.name.startsWith('Impostor') ? 'box' : mesh.name.split(' ').at(-1)]);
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

test('1층 건물에는 계단실과 승강기탑이 없고, 좁은 지붕에도 실외기 한 대가 놓인다', () => {
  for (let i = 0; i < 40; i++) {
    const two = { ...block, id: 'gis_buildings/4200000' + i, floors: 2, heightM: 7 }, one = { ...two, floors: 1 }, low = rooftopLists(one);
    assert.ok(rooftopLists(two).stair.length);
    assert.equal(low.stair.length + low.tower.length, 0);
    assert.ok(low.unit.length);
    assert.equal(drain(roofSkylineSteps([one], new Set())), undefined);
  }
  const small = { ...block, floors: 1, heightM: 3.6, point: [4, 2.5], ring: [[0, 0], [8, 0], [8, 5], [0, 5], [0, 0]] };
  for (let i = 0; i < 20; i++) assert.equal(rooftopLists({ ...small, id: 'gis_buildings/4300000' + i }).unit.length / 7, 1);
});

test('계단실은 윤곽에 붙고 건물마다 자리·길이가 다르며, 옥상 물건은 서로 겹치지 않는다', () => {
  const places = new Set(), sizes = new Set();
  for (let i = 0; i < 40; i++) {
    const w = 9 + i, d = 8 + i % 7 * 2, item = { ...block, id: 'gis_buildings/4400000' + i, floors: 4, heightM: 13, point: [w / 2, d / 2], ring: [[0, 0], [w, 0], [w, d], [0, d], [0, 0]] };
    const { stair, unit, fan } = rooftopLists(item), [x, , z, angle, sx] = stair, long = Math.abs(Math.sin(angle)) > .5 ? [1.5 * sx, 1.2] : [1.2, 1.5 * sx];
    assert.ok(Math.min(x - long[0], w - x - long[0], z - long[1], d - z - long[1]) < .3);
    places.add([x < w / 2, z < d / 2, Math.abs(Math.sin(angle)) > .5].join());
    sizes.add(sx.toFixed(2));
    for (const list of [unit, fan]) for (let at = 0; at < list.length; at += 7) assert.ok(Math.abs(list[at] - x) > long[0] || Math.abs(list[at + 2] - z) > long[1]);
  }
  assert.ok(places.size >= 6, [...places].join(' '));
  assert.ok(sizes.size > 20);
  const wide = { ...block, floors: 4, heightM: 13, point: [40, 30], ring: [[0, 0], [80, 0], [80, 60], [0, 60], [0, 0]] };
  assert.ok(rooftopLists(wide).stair.length / 7 >= 3);
});

test('계단실은 입구 반대쪽 벽에 서고 건물 벽 색을 쓴다', () => {
  const facade = color => ({ facade: { color, preset: 'brick-red' }, entrance: { wall: 0 } });
  const red = rooftopLists({ ...block, floors: 4, heightM: 13, settings: facade('#714337') }), white = rooftopLists({ ...block, floors: 4, heightM: 13, settings: facade('#e8e7e2') });
  assert.ok(red.stair[2] > 12);
  const [a, b] = [red, white].map(({ stair }) => roofTints[stair[6]]);
  assert.ok(a.r > a.b * 1.8 && Math.abs(b.r - b.b) < .05);
  // 흰 벽도 외벽 셰이더의 밝기 한계를 넘지 않는다.
  assert.ok(b.r * .2126 + b.g * .7152 + b.b * .0722 < .251);
});

test('물탱크는 2000년 전에 지은 4~12층 건물에만 있고, 5층까지는 계단실 위에 선다', () => {
  const old = { ...block, year: 1988, floors: 4, heightM: 13 }, tank = item => rooftopLists(item).cistern;
  for (const change of [{ year: 2005 }, { year: 0 }, { floors: 3 }, { use: '창고시설' }]) assert.equal(tank({ ...old, ...change }).length, 0);
  const { stair, cistern } = rooftopLists(old);
  assert.deepEqual([cistern[0], cistern[2]], [stair[0], stair[2]]);
  assert.ok(cistern[1] > stair[1] + 2);
  const high = rooftopLists({ ...old, floors: 9, heightM: 30 });
  assert.equal(high.cistern[1], high.stair[1]);
});

/** 먼 상자 메시의 상자마다 가운데(seat)와 꼭짓점. */
function skylineSeats(mesh) {
  const { position, seat } = mesh.geometry.attributes, boxes = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = seat.getX(i) + ',' + seat.getZ(i);
    if (!boxes.has(key)) boxes.set(key, { x: seat.getX(i), z: seat.getZ(i), points: [] });
    boxes.get(key).points.push([position.getX(i), position.getY(i), position.getZ(i)]);
  }
  return [...boxes.values()];
}

test('먼 상자는 가까운 계단실·승강기탑과 같은 자리에 서고, 붙어 선 둘은 한 상자가 된다', () => {
  const low = { ...block, floors: 4, heightM: 13 };
  for (const item of [low, block]) {
    const boxes = skylineSeats(drain(roofSkylineSteps([item], new Set()))), { stair, tower } = rooftopLists(item);
    assert.equal(boxes.length, stair.length / 7);
    for (const list of [stair.subarray(0, 7), tower]) for (let at = 0; at < list.length; at += 7) {
      assert.ok(boxes.some(({ x, z, points }) => {
        const angle = Math.PI / 2 - list[at + 3], axis = [Math.cos(angle), -Math.sin(angle)], along = (u, w) => (u - x) * axis[0] + (w - z) * axis[1];
        return Math.abs(along(list[at], list[at + 2])) < Math.max(...points.map(([u, , w]) => Math.abs(along(u, w))));
      }));
    }
  }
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
    assert.ok(Math.hypot(position.getX(i) - seat.getX(i), position.getZ(i) - seat.getZ(i)) < 9);
  }
});

test('전투에서 화면에 드는 옥상 물건은 전차 옆이나 뒤에 있어도 빠지지 않는다', () => {
  const props = makeRoofProps(), tank = new Vector3(4000, 10, -7000), camera = new PerspectiveCamera(50, 16 / 9, .5, 5000), spot = new Vector3(), tile = {};
  const lists = roofLists();
  for (let x = -320; x <= 320; x += 16) for (let z = -320; z <= 320; z += 16) lists.stair.push(x, 20, z, 0, 1, 1, 0);
  for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
  try {
    props.add(tile, [tank.x, tank.z], lists);
    const meshes = props.group.children.filter(({ name }) => name.endsWith(' stair') || name.startsWith('Impostor')), end = drawRules({ battle: true }).roofRoom.end.m * (1 - hold);
    let most = 0;
    for (const away of [20, 60, 120]) for (const pitch of [.1, .36, .8, 1.15, 1.4]) for (const yaw of [0, 1, 2.5, 4]) {
      camera.position.set(tank.x + Math.sin(yaw) * Math.cos(pitch) * away, tank.y + Math.sin(pitch) * away + 30, tank.z + Math.cos(yaw) * Math.cos(pitch) * away);
      camera.lookAt(tank); camera.updateMatrixWorld();
      props.update(camera, tank, true);
      const drawn = new Set(meshes.flatMap(mesh => Array.from({ length: mesh.count }, (_, i) => [12, 14].map(k => mesh.instanceMatrix.array[i * 16 + k]).join())));
      for (let at = 0; at < lists.stair.length; at += 7) {
        const [x, y, z] = lists.stair.subarray(at, at + 3);
        if (Math.hypot(x - camera.position.x, y + 1.3 - camera.position.y, z - camera.position.z) > end) continue;
        const { x: u, y: v, z: w } = spot.set(x, y, z).project(camera);
        if (Math.abs(u) < 1 && Math.abs(v) < 1 && w < 1) most++, assert.ok(drawn.has([x, z].join()), `거리 ${away} · 각도 ${pitch} · 방향 ${yaw}에서 ${x - tank.x}, ${z - tank.z}의 계단실이 빠졌다`);
      }
    }
    assert.ok(most > 1000, `화면에 든 계단실 ${most}개로는 시험하지 못한다`);
  } finally { props.dispose(); }
});

test('전차가 서 있어도 카메라가 물러나면 옥상 물건을 다시 고른다', () => {
  const props = makeRoofProps(), tank = new Vector3(), camera = new PerspectiveCamera(50, 16 / 9, .5, 5000), lists = roofLists();
  lists.stair.push(100, 10, 100, 0, 1, 1, 0);
  for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
  try {
    props.add({}, [0, 0], lists);
    const shown = z => { camera.position.set(0, 12, z); camera.lookAt(0, 12, z - 10); camera.updateMatrixWorld(); props.update(camera, tank, false); return props.counts(); };
    assert.deepEqual([shown(20).stair, shown(20).box], [0, 0], '카메라 뒤에 있다');
    const { stair, box } = shown(240);
    assert.deepEqual([stair, box], [0, 1], '172m 앞이라 상자다');
  } finally { props.dispose(); }
});
