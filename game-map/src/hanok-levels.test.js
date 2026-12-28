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
  parts.box([.3, thin, thin], [0, 0, 0], '#fff').bar([0, 0, 0], [0, .3, 0], thin / 2, '#fff').ball([thin, thin, 1], [0, 0, 0], '#fff').box([9, .01, .01], [0, 0, 0], '#fff');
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
  const plate = new CoarseParts().box([.6, .5, thin * .5], [0, 0, 0], '#fff');
  assert.equal(plate.index.length / 3, 4, '얇은 판은 넓은 두 면만 남는다');
  assert.ok(plate.normal.every((value, i) => i % 3 === 2 ? Math.abs(value) === 1 : Math.abs(value) < 1e-9));
});

test('둘째 단계는 가늘어도 길거나 줄지어 서서 무늬로 보이는 것을 남긴다', () => {
  const pole = new CoarseParts().bar([0, 0, 0], [0, 3.6, 0], .035, '#fff'), line = new CoarseParts().box([20, .09, .3], [0, 0, 0], '#fff'), eave = new CoarseParts().box([.13, .12, .13], [0, 0, 0], '#fff', { row: true });
  assert.ok(pole.index.length > 0, '깃대');
  assert.equal(line.index.length / 3, 8, '담 위 기와의 옆선');
  assert.equal(eave.index.length / 3, 12, '처마 끝의 흰 회');
  // 서까래의 옅은 끝, 처마 끝의 흰 회, 잡상의 색이 둘째 단계의 숭례문에도 있다.
  const { group } = gates('-13_-1', '숭례문'), [whole, coarse] = group.children.slice(0, 2).map(mesh => mesh.userData.make().attributes.color.array), tones = array => { const seen = new Set(); for (let i = 0; i < array.length; i += 3) seen.add([array[i], array[i + 1], array[i + 2]].map(v => v.toFixed(3)) + ''); return seen; };
  const [all, kept] = [whole, coarse].map(tones);
  for (const hex of ['#d9cfa8', '#8f9290', '#2b2d2e', '#4a3426', '#33302c']) { const tone = new THREE.Color(hex).toArray().map(v => v.toFixed(3)) + ''; assert.ok(all.has(tone) && kept.has(tone), hex); }
});

test('임포스터는 지붕의 수와 높이, 홍예, 기둥의 자리가 자세한 모형과 같다', () => {
  for (const [id, name] of [['-13_-1', '숭례문'], ['-13_-2', '광화문'], ['-13_-2', '보신각'], ['-10_-2', '흥인지문']]) {
    const [whole, far] = [0, 2].map(level => gates(id, name).group.children[level].userData.make()), boxes = [whole, far].map(geometry => { geometry.computeBoundingBox(); return geometry.boundingBox; });
    for (const end of ['min', 'max']) for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(boxes[0][end][axis] - boxes[1][end][axis]) < .3, `${name} ${end} ${axis} ${boxes.map(box => box[end][axis].toFixed(2))}`);
    // 1m 높이마다 모형이 차지하는 폭. 지붕 하나가 빠지거나 처마가 오르내리면 어긋난다.
    const spans = ({ attributes: { position: { array } }, index }) => { const wide = new Map(); for (let i = 0; i < index.count; i++) { const at = index.array[i] * 3, row = Math.round(array[at + 1]); wide.set(row, Math.max(wide.get(row) ?? 0, Math.abs(array[at]))); } return wide; };
    const [near, away] = [whole, far].map(spans);
    let off = 0;
    for (const [row, wide] of near) if (Math.min(...[-1, 0, 1].map(step => Math.abs((away.get(row + step) ?? 0) - wide))) > 1.2) off++;
    assert.ok(off <= 1, `${name}: 폭이 다른 높이 ${off}곳`);
  }
});
