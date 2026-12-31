// 정본: [지상 광고판 모형](../../SKY-ADS-CANON.md#지상-광고판-모형)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { bodyGeometry, boardSheaves, bodyOf } from './ads/board-sheaves.js';
import { adTints, farBoard } from './ads/board-view.js';
import { boardField } from './ads/boards.js';
import { argosPictureOf } from './ads/art.js';
import { argosTextureUrl } from './ads/argos-ci.js';
import { argosAdvertiser, wholeAspect } from './ads/ground-art.js';
import { advertisers } from './ads/catalog.js';
import { canonical } from './ads/ground-parts.js';
import { drawBuildingCover } from './shared/building-cover.js';
import { sunLayer } from './shared/unit-layers.js';
import { boundsOf } from './world-real/detail-range/boxes.js';
import { measurePixels } from './world-real/thin-parts.js';

const site = (kind, x, z, size, more) => ({ id: kind + x + z, tile: '0_0', kind, basis: 'rule', source: kind + x + z, at: [x, 8, z], facing: 0, slope: 0, size, building: 'b' + x + z, view: [x, z + 20], ...more });

async function town(sites, { inDrawReach = () => true, art = (_, i) => i % 4, variants = new Uint8Array(sites.length) } = {}) {
  const group = new THREE.Group(), paint = new THREE.MeshBasicMaterial(), field = boardField(sites, () => [0, 0], art);
  const sheaves = await boardSheaves({ group, material: paint, fabric: paint, bodyMaterial: paint, sites, field, shapes: new Uint8Array(sites.length), variants, wide: wholeAspect, lampOf: () => 0, world: { inDrawReach }, slice: work => work() });
  const camera = new THREE.PerspectiveCamera(44, 1440 / 663, .5, 9500);
  measurePixels(663);
  const see = (seconds, z = 0, changed = false, look = -10) => {
    camera.position.set(0, 8, z); camera.lookAt(0, 8, z + look); camera.updateMatrixWorld();
    if (changed) sheaves.gather(0, z, [1]);
    sheaves.update(camera, seconds, changed);
    return sheaves.drawn;
  };
  return { group, boxes: { mesh: group.getObjectByName('Impostor sign') }, field, sheaves, see, camera, mesh: name => group.children.find(child => child.name === 'Ground ad ' + name) };
}

test('아르고스는 모서리를 감싼 두 면에 문안 하나를 잇고 세로판과 옥상에는 같은 문안을 각 판에 맞춘다', async () => {
  const a = site('wall-screen', -8, -30, [3, 4], { source: 'wrap', share: [0, .25] });
  const b = site('wall-screen', -2, -30, [9, 4], { source: 'wrap', share: [.25, 1] });
  const row = [a, b, site('column', 8, -30, [1.2, 2.4]), site('roof-board', 15, -30, [8, 4])];
  const { see, mesh, sheaves } = await town(row, { art: () => argosAdvertiser, variants: Uint8Array.of(15, 15, 15, 15) });
  assert.equal(see(1, 0, true).panels, 4);
  const { aPanel, aFit } = mesh('panels').geometry.attributes;
  const rows = [0, 1, 2, 3].map(i => [aPanel.getX(i), aFit.getY(i), aFit.getX(i)]);
  const banner = argosPictureOf('banner', 15);
  assert.deepEqual(rows.filter(([id]) => id === banner).sort((x, y) => x[1] - y[1]), [[banner, 0, .25], [banner, .25, .75]]);
  assert.ok(rows.some(([id]) => id === argosPictureOf('poster', 15)));
  assert.ok(rows.some(([id]) => id === argosPictureOf('screen', 15)));
  sheaves.dispose();
});

test('광고판은 화면에 드는 것만 그리고, 화면 밖의 몸체는 그림자만 드리운다', async () => {
  const { see, mesh, group, sheaves } = await town([site('wall-screen', 0, -50, [12, 6.75]), site('wall-screen', 0, 60, [12, 6.75]), site('column', 10, -30, [1.2, 2.4]), site('wall-cloth', -10, -40, [6, 12])]);
  const drawn = see(1, 0, true);
  assert.deepEqual([drawn.panels, drawn.cloths, drawn.bodies['wall-screen'], drawn.bodies.column], [2, 1, 1, 1]);
  assert.ok(group.children.filter(each => each.isMesh).every(({ frustumCulled, boundingSphere }) => frustumCulled === true && Number.isFinite(boundingSphere.radius)));
  // 그림자는 짝 메시가 해의 눈에 드는 몸체만 드리운다. 화면의 몸체는 그대로다.
  const body = mesh('wall-screen'), { shade } = body.userData, lit = (z, half) => {
    const sun = new THREE.OrthographicCamera(-half, half, half, -half, 1, 400);
    sun.position.set(0, 200, z); sun.up.set(0, 0, -1); sun.lookAt(0, 0, z); sun.updateMatrixWorld();
    return shade.intersectsFrustum(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)));
  };
  assert.deepEqual([body.castShadow, shade.castShadow, shade.layers.isEnabled(0), shade.layers.isEnabled(sunLayer)], [false, true, false, true]);
  assert.equal(lit(0, 100), true); assert.equal(shade.count, 2);
  assert.equal(lit(60, 20), true); assert.equal(shade.count, 1); assert.equal(shade.instanceMatrix.array[14], body.instanceMatrix.array[30]);
  assert.equal(lit(-300, 20), false); assert.equal(body.count, 1);
  // 쓴 만큼만 올린다.
  assert.deepEqual(body.instanceMatrix.updateRanges, [{ start: 0, count: 16 }]);
  // 카메라가 그대로면 다시 고르지 않고, 돌면 다시 고른다.
  const { version } = body.instanceMatrix; see(2); assert.equal(body.instanceMatrix.version, version);
  assert.deepEqual([see(3, 0, false, 10).panels, sheaves.drawn.bodies.column], [1, 0]);
  // 모두 화면 밖이면 광고 면과 몸체를 숨기고 그림자의 짝만 남긴다.
  const away = await town([site('wall-screen', 0, 60, [12, 6.75])]);
  away.see(1, 0, true); assert.equal(away.mesh('panels').visible, false); assert.equal(away.mesh('wall-screen').visible, false); assert.equal(away.mesh('wall-screen').userData.shade.visible, true);
});

test('19화소보다 작은 광고판은 광고 그림의 평균 색을 낸 상자로 바뀌고 6화소에서 끝난다', async () => {
  // 1.6m 판은 아이폰 전투(세로 663화소)에서 69m 밖이 19화소보다 작고 219m 밖이 6화소보다 작다.
  const { see, boxes } = await town([site('shelter', 0, 0, [.98, 1.6]), site('wall-screen', 6, 0, [12, 6.75])]);
  assert.equal(see(1, 60, true).panels, 2); assert.equal(boxes.mesh.count, 0);
  assert.equal(see(2, 90, true).panels, 2); assert.equal(boxes.mesh.count, 1); assert.equal(boxes.mesh.geometry.attributes.lodDither.array[0] > 1, true);
  assert.equal(see(2.3, 90).panels, 1); assert.equal(boxes.mesh.geometry.attributes.lodDither.array[0], 0);
  const colour = [...boxes.mesh.instanceColor.array.subarray(0, 3)]; colour.forEach((value, k) => assert.ok(Math.abs(value - adTints[k]) < 1e-6));
  assert.equal(see(3, 240, true).panels, 1); assert.equal(boxes.mesh.count, 0);
  // 돌아오면 글자를 바로 그리고 상자는 점묘로 사라진다.
  see(4, 90, true); assert.equal(see(5, 60, true).panels, 2); assert.equal(boxes.mesh.count, 1); assert.ok(boxes.mesh.geometry.attributes.lodDither.array[0] <= -1);
  see(5.3, 60); assert.equal(boxes.mesh.count, 0);
});

test('둘레를 떠났다가 다른 거리로 돌아온 광고판은 상자와 모형을 함께 그리지 않는다', async () => {
  const { see, boxes, field } = await town([site('shelter', 0, 0, [.98, 1.6])]), both = () => [see.last.panels, boxes.mesh.count];
  const at = (seconds, z, changed) => { see.last = see(seconds, z, changed); return both(); };
  assert.deepEqual(at(1, 90, true), [0, 1]);
  // 둘레에 있는 동안 다가오면 0.25초 동안 점묘로 바뀐다.
  assert.deepEqual([at(2, 40, false), at(2.1, 40, false), at(2.3, 40, false)], [[1, 1], [1, 1], [1, 0]]);
  assert.deepEqual([at(3, 90, false), at(3.3, 90, false)], [[1, 1], [0, 1]]);
  // 조각이 내려간 사이에 다가와, 다시 선 장부터 모형만 그린다.
  const { around } = field;
  field.around = () => 0;
  assert.deepEqual(at(4, 40, true), [0, 0]);
  field.around = around;
  assert.deepEqual(at(5, 40, true), [1, 0]);
});

test('그리는 거리 밖의 광고판과 건물에 가린 광고판은 보내지 않는다', async () => {
  const beyond = await town([site('wall-screen', 0, -50, [12, 6.75])], { inDrawReach: bounds => bounds[3] > -40 });
  assert.equal(beyond.see(1, 0, true).panels, 0); assert.equal(beyond.mesh('wall-screen').visible, false);
  const { see, camera, sheaves } = await town([site('wall-screen', 0, -80, [12, 6.75])]);
  assert.equal(see(1, 0, true).panels, 1);
  // 판 앞에 폭 80m, 높이 60m인 벽이 선다.
  drawBuildingCover(camera, [0, -40, -30, 40, -30, -20, 40], 7);
  assert.equal(see(2).panels, 0); assert.equal(sheaves.drawn.bodies['wall-screen'], 0);
  drawBuildingCover(camera, [], 0);
  assert.equal(see(3).panels, 1);
});

test('떨어지는 광고판은 모형으로 그리고, 땅에 닿으면 없어진다', async () => {
  const { see, field, sheaves, boxes, mesh } = await town([site('wall-screen', 0, -50, [12, 6.75])]);
  see(1, 0, true);
  field.damage(0, 1e4, () => 0);
  assert.equal(field.active.length, 1);
  assert.equal(see(2, 0, true).panels, 1);
  const { version } = mesh('panels').instanceMatrix; sheaves.fall(field.active[0]); assert.ok(mesh('panels').instanceMatrix.version > version);
  assert.equal(boxes.mesh.count, 0);
  for (let i = 0; i < 400 && field.active.length; i++) field.step(1 / 60, 0, 0, () => {});
  assert.equal(field.active.length, 0); assert.equal(see(9, 0, true).panels, 0); assert.equal(mesh('wall-screen').visible, false);
});

test('먼 상자는 몸체를 감싸고, 색은 광고 그림에서 잰 평균이다', async () => {
  for (const kind of new Set(Object.keys(canonical).map(bodyOf))) {
    const far = boundsOf(farBoard(kind)), model = bodyGeometry(kind), [w, h] = canonical[kind];
    assert.ok(far.min.x <= -w / 2 && far.max.x >= w / 2 && far.max.y >= h / 2, kind);
    if (!model) continue;
    model.computeBoundingBox();
    // 기둥과 다리의 아랫변이 땅이나 옥상에 닿는다. 애드벌룬은 매단 줄만 빠진다.
    if (kind !== 'balloon') assert.ok(Math.abs(far.min.y - model.boundingBox.min.y) < .5, `${kind} ${far.min.y} ${model.boundingBox.min.y}`);
    assert.ok(Math.abs(far.max.y - model.boundingBox.max.y) < .9, `${kind} ${far.max.y} ${model.boundingBox.max.y}`);
  }
  const { default: sharp } = await import('sharp'), light = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  for (const [i, { id }] of advertisers.entries()) {
    const file = i === argosAdvertiser ? argosTextureUrl('../public/', true) : `../public/ads/${id}-phone.webp`;
    const { data, info } = await sharp(await readFile(new URL(file, import.meta.url))).removeAlpha().raw().toBuffer({ resolveWithObject: true }), sum = [0, 0, 0];
    for (let at = 0; at < data.length; at += info.channels) for (let k = 0; k < 3; k++) sum[k] += light(data[at + k] / 255);
    sum.forEach((value, k) => assert.ok(Math.abs(value / (info.width * info.height) - adTints[i * 3 + k]) < .05, `${id} ${k}: ${value / (info.width * info.height)} ${adTints[i * 3 + k]}`));
  }
});
