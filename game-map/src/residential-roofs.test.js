import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, Vector3 } from 'three';
import { gable, drawGable, lowHome } from './world-real/residential-roofs.js';
import { makeRoofProps, placeRoof, roofLists } from './world-real/roof-props.js';
import { wallFrame } from './world-real/street-buildings/exterior-geometry.js';

import { hashId } from './mapped/spatial.js';
import { roofSkylineSteps } from './world-real/building-details.js';
import { drain } from './world-real/steps.js';

const house = {
  id: 'gis_buildings/11170000298720:0', source: 'gis_buildings', use: '단독주택', floors: 2,
  baseY: 8, heightM: 6, roof: 'pitched', holes: [], point: [6, 4],
  ring: [[0, 0], [12, 0], [12, 8], [0, 8], [0, 0]],
};

test('only low Seoul homes get a display gable, preserving courtyards and hanok', () => {
  for (const change of [{ id: 'gis_buildings/41' }, { floors: 5 }, { roof: 'hanok' }, { use: '업무시설' }]) {
    assert.equal(lowHome({ ...house, ...change }), false);
  }
  assert.equal(gable({ ...house, holes: [house.ring] }), undefined);
  const samples = Array.from({ length: 1000 }, (_, i) => ({ ...house, id: house.id + i, roof: 'flat' }));
  const pitched = samples.filter(gable).length;
  assert.ok(pitched > 540 && pitched < 660);
});

test('the projected roof covers just the notched footprint with upward slopes and closed ends', () => {
  const item = { ...house, ring: [[0, 0], [12, 0], [12, 8], [6, 8], [6, 3], [0, 3], [0, 0]] };
  let area = 0, ends = 0;
  drawGable(item, gable(item), { triangle(a, b, c) {
    const twice = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    assert.ok(twice > 0);
    area += twice / 2;
  } }, { triangle() { ends++; } });
  assert.ok(Math.abs(area - 66) < .001);
  assert.ok(ends >= 4);
});

test('four roof batches span multiple tiles and release distant and unloaded instances', () => {
  const props = makeRoofProps(), camera = new OrthographicCamera(), centre = new Vector3();
  try {
    for (const x of [0, 100, 400]) {
      const lists = roofLists();
      placeRoof(lists, { ...house, roof: 'flat' }, wallFrame(...house.ring), 1);
      props.add(x, [x, 0], lists);
    }
    props.update(camera, centre);
    assert.equal(props.group.children.length, 7);
    assert.deepEqual(props.counts(), { parapet: 8, stair: 2, condenser: 4, cistern: 2, unit: 0, fan: 0, tower: 0 });
    props.remove(0);
    props.update(camera, centre);
    assert.equal(props.counts().parapet, 4);
    props.update(camera, centre.set(-500, 0, 0));
    assert.ok(Object.values(props.counts()).every(count => count === 0));
  } finally { props.dispose(); }
});

test('wide roofs share the positions of stair enclosures and tanks on a rotated home', () => {
  const rotate = ([x, z]) => [.8*x - .6*z, .6*x + .8*z];
  const flat = Array.from({ length: 100 }, (_, i) => ({
    ...house, id: house.id + i, roof: 'flat', point: rotate(house.point), ring: house.ring.map(rotate),
  })).find(item => !gable(item) && hashId(item.id) % 5 && (hashId(item.id) >>> 4) % 3 === 0);
  const lists = roofLists();
  placeRoof(lists, flat, wallFrame(...flat.ring), hashId(flat.id));
  const mesh = drain(roofSkylineSteps([flat, house, { ...flat, roof: 'hanok' },
    { ...flat, id: 'excluded' }, { ...flat, holes: [flat.ring.map(([x,z]) => [(x+flat.point[0])/2, (z+flat.point[1])/2])] }], new Set(['excluded'])));
  const { position, seat } = mesh.geometry.attributes, boxes = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = seat.getX(i).toFixed(3) + ',' + seat.getY(i).toFixed(3);
    if (!boxes.has(key)) boxes.set(key, []);
    boxes.get(key).push([position.getX(i), position.getY(i), position.getZ(i)]);
  }
  assert.equal(boxes.size, 2);
  for (const [x, y, z] of [lists.stair, lists.cistern]) {
    const box = [...boxes].find(([key]) => { const [u, v] = key.split(',').map(Number); return Math.hypot(u - x, v - z) < .002; })[1];
    assert.ok(Math.abs(Math.min(...box.map(point => point[1])) - y) < .001);
    // 건물과 같은 방향으로 놓인다: 벽을 따라가는 축에서 가장 먼 점이 열이다: 끝면 넷, 윗면 둘, 옆면 둘씩.
    const along = box.map(([u, , v]) => (u - x) * .8 + (v - z) * .6), most = Math.max(...along);
    assert.equal(along.filter(value => Math.abs(value - most) < .001).length, 10);
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});
