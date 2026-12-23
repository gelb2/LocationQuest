import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, OrthographicCamera, Vector3 } from 'three';
import { makeRoofProps, roofLists } from './world-real/roof-props.js';
import { assembleBuildingDetails, buildingDetailSteps, homeRoofLists } from './world-real/building-details.js';
import { gable } from './world-real/residential-roofs.js';
import { drain } from './world-real/steps.js';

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
    const whole = all(), own = count(homeRoofLists(items[0])), meshes = [...props.group.children];
    assert.ok(own >= 5);
    props.veil(tile, offset, items[0].id, homeRoofLists(items[0]));
    assert.equal(all(), whole - own);
    props.veil(tile, offset, items[0].id, homeRoofLists(items[0]));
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
    props.veil(tile, [0, 0], items[1].id, homeRoofLists(items[1]));
    const lists = tileLists(), whole = count(lists), own = count(homeRoofLists(items[1]));
    props.add(tile, [0, 0], lists);
    props.update(camera, new Vector3());
    assert.equal(total(props), whole - own);
  } finally { props.dispose(); }
});

test('떼어 낸 저층 주택은 인스턴스와 같은 자리에 난간과 옥상 물건을 갖고 선다', () => {
  const made = new Group(), item = items[0];
  assembleBuildingDetails(made, { structures: { buildings: [item] } }, new Set(), () => true);
  const points = made.children[0].geometry.attributes.position, roofY = item.baseY + item.heightM, lists = homeRoofLists(item);
  for (const [kind, list] of Object.entries(lists)) for (let at = 0; at < list.length; at += 7) {
    let near = false;
    for (let i = 0; i < points.count && !near; i++) near = points.getY(i) >= roofY - .01 && Math.hypot(points.getX(i) - list[at], points.getZ(i) - list[at + 2]) <= (kind === 'parapet' ? list[at + 4] / 2 + .2 : 2.2);
    assert.ok(near, kind);
  }
  assert.equal(homeRoofLists({ ...item, floors: 9 }), undefined);
});
