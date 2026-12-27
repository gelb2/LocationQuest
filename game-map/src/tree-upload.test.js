import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, MeshStandardMaterial, PerspectiveCamera, Texture, Vector3 } from 'three';
import { makeTrees } from './world-real/vegetation.js';

/** three 의 버퍼 올리기를 흉내 낸다. 처음은 통째로, 그 뒤는 적힌 구간만 옮기고 옮긴 값의 수를 센다. */
function graphics() {
  const held = new Map();
  return {
    held, sent: 0,
    upload(attribute) {
      const known = held.get(attribute);
      if (!known) { held.set(attribute, { version: attribute.version, copy: attribute.array.slice() }); attribute.clearUpdateRanges(); return; }
      if (known.version === attribute.version) return;
      const ranges = attribute.updateRanges.length ? attribute.updateRanges : [{ start: 0, count: attribute.array.length }];
      for (const { start, count } of ranges) { known.copy.set(attribute.array.subarray(start, start + count), start); this.sent += count; }
      attribute.clearUpdateRanges();
      known.version = attribute.version;
    },
  };
}

function plant() {
  const kit = {
    models: [{ wood: new BoxGeometry(), leaves: new BoxGeometry() }], barks: [new MeshStandardMaterial()], leaves: [new MeshStandardMaterial()],
    target: new Texture(), weather: { points: new Group(), update() {} }, weatherAt: -1,
  };
  const rows = Array.from({ length: 400 }, (_, i) => ({ x: i * 3, y: 0, z: 0, spread: 1, height: 2 + i % 5, turn: i, variant: 0, tint: '#ffffff', slope: [i % 3 / 10, 0] }));
  const group = new Group();
  new Group().add(group);
  return { rows, group, trees: makeTrees(group, { shadowMap: {} }, rows, kit) };
}

function draw(group, gpu) {
  for (const mesh of group.children) {
    if (!mesh.visible || mesh.count === 0) continue;
    const { lodDither, treeSlope } = mesh.geometry.attributes;
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor, lodDither, treeSlope]) if (attribute) {
      gpu.upload(attribute);
      const n = mesh.isInstancedMesh ? mesh.count * attribute.itemSize : attribute.array.length;
      assert.deepEqual(gpu.held.get(attribute).copy.subarray(0, n), attribute.array.subarray(0, n), `${mesh.name}: 그리는 몫이 GPU에 그대로 있다`);
    }
  }
}

test('전차가 나무 사이를 달릴 때 그리는 나무만 올리고, 그린 값은 늘 맞다', () => {
  const { rows, group, trees } = plant(), gpu = graphics(), camera = new PerspectiveCamera(), tank = new Vector3();
  trees.update(camera, 0, tank, 0);
  draw(group, gpu);
  const near = group.getObjectByName('Near trees'), { instanceMatrix } = near, room = instanceMatrix.count;
  assert.ok(near.count > 0 && near.count < rows.length / 4);
  assert.ok(room < rows.length / 2, '조각의 모든 나무가 아니라 둘레에 드는 수만큼만 잡는다');
  let changed = 0;
  for (let frame = 1; frame <= 600; frame++) {
    camera.position.x = tank.x = frame * .5;
    if (frame === 300) trees.fell(x => Math.abs(x - tank.x) < 4);
    const before = gpu.sent;
    trees.update(camera, frame / 30, tank, frame / 30);
    draw(group, gpu);
    if (gpu.sent > before) changed++;
    // 통째로 올리면 가까운 나무의 행렬 둘만으로 12,800개다.
    assert.ok(gpu.sent - before < 6000, `${frame}번째 장에서 ${gpu.sent - before}개를 올렸다`);
  }
  assert.ok(changed > 50);
  assert.ok(rows.some(row => row.felled));
  assert.equal(near.instanceMatrix, instanceMatrix, '달리는 동안 버퍼를 새로 잡지 않는다');
});

test('가까운 나무가 그대로면 가까운 나무도 먼 나무의 몫도 다시 올리지 않는다', () => {
  const { group, trees } = plant(), camera = new PerspectiveCamera(), tank = new Vector3(600, 0, 0);
  camera.position.copy(tank);
  trees.update(camera, 0, tank, 0);
  const near = group.getObjectByName('Near trees'), { lodDither } = group.getObjectByName('Distant trees').geometry.attributes;
  const { count } = near, { version } = lodDither, filled = near.instanceMatrix.version;
  camera.position.z = 2.1;
  trees.update(camera, 1, tank, 1);
  assert.equal(near.instanceMatrix.version, filled);
  assert.equal(near.count, count);
  assert.equal(lodDither.version, version);
  camera.position.x += 6;
  trees.update(camera, 1.1, tank, 1.1);
  trees.update(camera, 1.2, tank, 1.2);
  assert.ok(near.instanceMatrix.version > filled && lodDither.version > version, '나무가 거리의 끝을 넘으면 둘 다 올린다');
});
