// 정본: [성문](../../design/RENDERING-STRATEGY-CANON.md#성문)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex } from './mapped/tile-index.js';
import { drawRules } from './shared/draw-rules.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { CoarseParts, thinnest } from './world-real/hanok-coarse.js';
import { assembleHanok, hanokPlans, hanokPrints } from './world-real/hanok.js';
import { Parts } from './world-real/parts.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
function gates(id, name) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(layer => {
    const [hash] = index.tiles[id].layers[layer], stem = new URL(`${id}/${layer}-${hash.slice(0, 12)}.json`, root), packed = new URL(stem.href + '.gz');
    return [layer, JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(stem))];
  })));
  const floor = groundSampler(data.elevation), plans = hanokPlans(data, floor).filter(plan => plan.name === name), group = new THREE.Group(), boards = [];
  const sheet = { add: () => [0, 0, 1, 1], quads: list => { boards.push(list); return new THREE.PlaneGeometry(); } };
  assembleHanok(group, plans, floor, { sheet, prints: new THREE.MeshBasicMaterial({ name: 'Bus stop names' }), solid: new THREE.MeshStandardMaterial({ name: 'Bus stops' }), boards: hanokPrints(sheet, plans) });
  return { plan: plans[0], group, boards };
}
const count = ({ index: { count } }) => count / 3;

test('성문은 표의 거리마다 자세한 모형, 가는 부품을 뺀 모형, 임포스터 가운데 하나만 선다', () => {
  const { plan, group, boards } = gates('-13_-1', '숭례문'), { gate } = drawRules(), [near] = gate.lod.m, picture = gate.impostor.m;
  assert.deepEqual(group.children.map(({ name, userData: { range } }) => [name, ...range]),
    [['Hanok gate', 0, near], ['Hanok gate', near, picture], ['Impostor gate', picture, gate.end.m], ['Hanok gate boards', 0, picture]]);
  const camera = new THREE.PerspectiveCamera(44, 2, 1, 5000), [x, z] = plan.point, models = group.children.slice(0, 3), details = makeDetailRange(group, { kept() {} });
  for (const mesh of [...details.prepareBattle(x, z)]) assert.ok(!mesh?.userData.make);
  const [whole, coarse, far] = models.map(({ geometry }) => count(geometry));
  assert.ok(coarse < whole * .4 && far < coarse * .2, [whole, coarse, far] + '');
  assert.equal(boards.length, 1);
  assert.equal(boards[0].length, 3, '앞뒤의 안내판 둘과 현판');
  let time = 0;
  const seen = away => {
    camera.position.set(x + away, plan.floor + 5, z); camera.lookAt(x, plan.floor + 5, z); camera.updateMatrixWorld();
    for (let i = 0; i < 20; i++) details.update(camera, camera.position, camera.position, time += 1 / 30);
    assert.ok(models.every(({ frustumCulled }) => frustumCulled));
    return models.flatMap((mesh, level) => mesh.visible ? [level] : []);
  };
  assert.deepEqual([20, near - 8, near + 8, picture - 12, picture + 12, 600].map(seen), [[0], [0], [1], [1], [2], [2]]);
});

test('둘째 단계는 가는 부품과 판의 옆면만 빼고 나머지를 같은 자리에 같은 색으로 놓는다', () => {
  const least = thinnest(), thin = least * .9, parts = new CoarseParts(), whole = new Parts();
  assert.ok(least > .05 && least < .2);
  parts.box([4, thin, thin], [0, 0, 0], '#fff').bar([0, 0, 0], [0, 3, 0], thin / 2, '#fff').ball([thin, thin, 1], [0, 0, 0], '#fff');
  assert.equal(parts.index.length, 0);
  const place = [3, 2, 1], how = { soft: .05, turn: [.1, .7, 0], rough: .9, metal: .2, glow: .3 };
  parts.box([2, 1, 3], place, '#a03020', how); whole.box([2, 1, 3], place, '#a03020', { ...how, soft: 0 });
  assert.deepEqual([parts.index.length / 3, whole.index.length / 3], [12, 44]);
  const bounds = ({ position }) => new THREE.Box3().setFromArray(position), a = bounds(parts), b = bounds(whole);
  assert.ok(a.min.distanceTo(b.min) < 1e-5 && a.max.distanceTo(b.max) < 1e-5);
  assert.deepEqual([parts.color.slice(0, 3), parts.finish.slice(0, 3)], [whole.color.slice(0, 3), whole.finish.slice(0, 3)]);
  // 면은 모두 바깥을 본다.
  const [p, q, r, facing] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (let i = 0; i < parts.index.length; i += 3) {
    [p, q, r].forEach((point, k) => point.fromArray(parts.position, parts.index[i + k] * 3));
    facing.fromArray(parts.normal, parts.index[i] * 3);
    assert.ok(q.sub(p).cross(r.sub(p)).dot(facing) > 0 && facing.dot(p.sub(new THREE.Vector3(...place))) > 0);
  }
  const plate = new CoarseParts().box([2, 1, thin], [0, 0, 0], '#fff');
  assert.equal(plate.index.length / 3, 4, '얇은 판은 넓은 두 면만 남는다');
  assert.ok(plate.normal.every((value, i) => i % 3 === 2 ? Math.abs(value) === 1 : Math.abs(value) < 1e-9));
});
