import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OrthographicCamera, Vector3 } from 'three';
import { drawGable } from './world-real/residential-roofs.js';
import { gable, lowHome } from './mapped/roof-forms.js';
import { makeRoofProps, placeRoof, roofLists, roundWidths } from './world-real/roof-props.js';

import { containsPoint } from './mapped/polygon-coverage.js';
import { districtPalette, hashId } from './mapped/spatial.js';
import { assembleBuildings } from './world-real/buildings.js';
import { ROOF_SHAPES } from './world-real/factory/roof-shapes.js';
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
  const props = makeRoofProps(), camera = new OrthographicCamera(-900, 900, 900, -900, -900, 900), centre = new Vector3();
  try {
    for (const x of [0, 100, 400]) {
      const lists = roofLists();
      placeRoof(lists, { ...house, roof: 'flat', floors: 4, year: 1992 }, 1);
      props.add(x, [x, 0], lists);
    }
    props.update(camera, centre);
    // 모형 일곱 종류와, 먼 것을 모두 그리는 상자 하나다. 첫 집은 모형으로, 100m 옆 집은 상자로 나온다.
    assert.equal(props.group.children.length, 8);
    assert.deepEqual(props.counts(), { parapet: 4, stair: 1, condenser: 3, cistern: 1, unit: 0, fan: 0, tower: 0, box: 9 });
    props.remove(0);
    props.update(camera, centre);
    assert.deepEqual([props.counts().parapet, props.counts().stair, props.counts().box], [0, 0, 9]);
    props.update(camera, centre.set(-500, 0, 0));
    assert.ok(Object.values(props.counts()).every(count => count === 0));
  } finally { props.dispose(); }
});

test('wide roofs share the positions of stair enclosures and tanks on a rotated home', () => {
  const rotate = ([x, z]) => [.8*x - .6*z, .6*x + .8*z];
  const flat = Array.from({ length: 100 }, (_, i) => ({
    ...house, id: house.id + i, roof: 'flat', floors: 4, year: 1992, point: rotate(house.point.map(v => v * 1.25)), ring: house.ring.map(p => rotate(p.map(v => v * 1.25))),
  })).find(item => !gable(item));
  const lists = roofLists();
  placeRoof(lists, flat, hashId(flat.id));
  const court = { ...flat, id: flat.id + 'court', holes: [flat.ring.map(([x,z]) => [(x+flat.point[0])/2, (z+flat.point[1])/2])] };
  const mesh = drain(roofSkylineSteps([flat, house, { ...flat, roof: 'hanok' }, { ...flat, id: 'excluded' }], new Set(['excluded'])));
  // 상자 하나는 다섯 면이다.
  assert.equal(mesh.geometry.index.count / 30, 2);
  const { position, seat } = mesh.geometry.attributes, points = Array.from({ length: position.count }, (_, i) => ({ u: position.getX(i), y: position.getY(i), w: position.getZ(i), seat: [seat.getX(i), seat.getZ(i)] }));
  // 물탱크는 계단실 위에 선다: 계단실은 바닥 꼭짓점, 물탱크는 윗면 꼭짓점으로 가린다.
  for (const [[x, y, z, angle], deep, face] of [[lists.stair, 2.7, Math.min], [lists.cistern, roundWidths.cistern, Math.max]]) {
    const own = points.filter(point => Math.hypot(point.seat[0] - x, point.seat[1] - z) < .002), level = face(...own.map(point => point.y));
    if (face === Math.min) assert.ok(Math.abs(level - y) < .001);
    else assert.ok(own.some(point => Math.abs(point.y - y) < .001));
    // 상자는 인스턴스와 같은 방향을 본다: 깊이를 재는 축이 인스턴스의 방향이다.
    const across = own.filter(point => Math.abs(point.y - level) < .001).map(({ u, w }) => (u - x) * Math.cos(angle) + (w - z) * Math.sin(angle));
    assert.ok(Math.abs(Math.max(...across) - Math.min(...across) - deep) < .001);
  }
  const around = roofLists();
  placeRoof(around, court, hashId(court.id));
  for (const kind of ['stair', 'cistern', 'condenser', 'fan']) for (let at = 0; at < around[kind].length; at += 7) assert.ok(containsPoint(court, [around[kind][at], around[kind][at + 2]]), kind);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('벽과 지붕 밑으로 드러난 끝벽은 윤곽이 어느 쪽으로 적혀 있어도 모두 바깥을 본다', () => {
  const square = [[0, 0], [14, 0], [14, 9], [0, 9], [0, 0]], inside = (x, z) => x > 0 && x < 14 && z > 0 && z < 9, mats = { roof: new THREE.Material(), roofTile: new THREE.Material(), facades: districtPalette.map(() => new THREE.Material()) };
  for (const shape of ROOF_SHAPES) for (const ring of [square, [...square].reverse()]) {
    const group = new THREE.Group(), item = { id: 'a', ring, holes: [], baseY: 0, heightM: 6, floors: 2, point: [7, 4.5], settings: { roof: { shape } } }, seen = { 바깥: 0, 안: 0 };
    assembleBuildings(group, [item], mats);
    group.traverse(mesh => {
      const p = mesh.geometry?.attributes.position.array;
      for (let at = 0; at < (p?.length ?? 0); at += 9) {
        const [u, w] = [3, 6].map(k => [0, 1, 2].map(i => p[at + k + i] - p[at + i])), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], size = Math.hypot(...n);
        if (!size || Math.abs(n[1]) > .002 * size) continue;
        const [x, z] = [0, 2].map(i => (p[at + i] + p[at + 3 + i] + p[at + 6 + i]) / 3);
        seen[inside(x + n[0] / size * .1, z + n[2] / size * .1) ? '안' : '바깥']++;
      }
    });
    assert.equal(seen.안, 0, `${shape} ${ring === square ? '바로' : '거꾸로'} 적힌 윤곽에 안쪽을 보는 벽 ${seen.안}개`);
    assert.ok(seen.바깥 >= 8 + (['gable', 'shed', 'vault', 'sawtooth'].includes(shape) ? 2 : 0), `${shape}: ${seen.바깥}`);
  }
});
