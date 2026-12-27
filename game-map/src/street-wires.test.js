// 정본: [전선](../../design/RENDERING-STRATEGY-CANON.md#전선)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, PerspectiveCamera, ShaderLib, Vector3 } from 'three';
import { drawRules } from './shared/draw-rules.js';
import { hangWires } from './world-real/street-wires.js';

const { wire: rule } = drawRules({ battle: true });
/** 길 하나를 따라 30m마다 선 전신주. 서른 번째마다 다음 길로 넘어간다. */
function hung(ends) {
  const group = new Group(), strings = Array.from({ length: 240 }, (_, i) => {
    const x = i % 30 * 30 - 450, z = Math.floor(i / 30) * 120 - 420, y = 10;
    return { at: [x + 15, z], ends: ends && [[x, z], [x + 30, z]], near: [x, y, z, x + 15, y - 1, z, x + 15, y - 1, z, x + 30, y, z], far: [x, y, z, x + 30, y, z] };
  });
  group.position.set(1920, 0, -960);
  hangWires(group, strings, { name: 'Street wires', layer: 1, color: '#17191a', opacity: .85, fade: [45, 170], mark(geometry, runs) { geometry.userData.runs = runs; } });
  group.updateMatrixWorld();
  return { group, strings, near: group.getObjectByName('Street wires'), far: group.getObjectByName('Impostor wire') };
}
function look(group, x, z, yaw) {
  const camera = new PerspectiveCamera(44, 1440 / 663, .8, 4000);
  camera.position.set(x, 6, z).add(group.position); camera.rotation.y = yaw; camera.updateMatrixWorld();
  return camera;
}
/** 이 카메라로 보내는 토막의 가운데들. */
function sent(mesh, camera) {
  mesh.onBeforeRender(null, null, camera);
  const { drawRange: { start, count }, attributes: { position } } = mesh.geometry, found = [];
  for (let i = start; i < start + count; i += 2) found.push(new Vector3().fromBufferAttribute(position, i).add(new Vector3().fromBufferAttribute(position, i + 1)).multiplyScalar(.5).add(mesh.parent.position));
  return found;
}

test('화면에 드는 전선은 자세한 선이나 임포스터로 빠짐없이 보내고, 끝 밖은 보내지 않는다', () => {
  const { group, near, far } = hung(), all = [near, far].map(mesh => mesh.geometry.attributes.position.count / 2);
  let most = 0;
  for (let turn = 0; turn < 48; turn++) {
    const camera = look(group, turn * 17 - 400, turn * 13 - 300, turn), shown = [near, far].map(mesh => sent(mesh, camera));
    const seen = mesh => { const { position } = mesh.geometry.attributes, list = []; for (let i = 0; i < position.count; i += 2) list.push(new Vector3().fromBufferAttribute(position, i).add(new Vector3().fromBufferAttribute(position, i + 1)).multiplyScalar(.5).add(group.position)); return list; };
    for (const [level, mesh] of [near, far].entries()) for (const spot of seen(mesh)) {
      const away = spot.distanceTo(camera.position), { x, y, z } = spot.clone().project(camera);
      if (Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(z) > 1 || (level ? away < rule.impostor.m || away > rule.end.m * .9 : away > rule.lod.m[0])) continue;
      assert.ok(shown[level].some(other => other.distanceToSquared(spot) < 1e-6), `${level ? '임포스터' : '자세한 선'} ${away.toFixed(0)}m`);
    }
    most = Math.max(most, shown[0].length / all[0], shown[1].length / all[1]);
  }
  assert.ok(most < .5, `조각의 선 가운데 가장 많이 보낸 몫 ${most.toFixed(2)}`);
  const away = look(group, 5000, 0, 0);
  assert.equal(sent(far, away).length, 0);
  // 로딩에서 한 번 그려 보는 카메라에는 정해 둔 구간을 그대로 보낸다.
  far.geometry.setDrawRange(0, 2);
  away.userData.flightPreparation = true;
  assert.equal(sent(far, away).length, 1);
});

test('전신주가 쓰러지면 걷을 구간을 두 벌에 저마다 적는다', () => {
  const { strings, near, far } = hung(true);
  for (const [mesh, size] of [[near, 4], [far, 2]]) {
    const { userData: { runs }, attributes: { position } } = mesh.geometry;
    assert.equal(runs.length, strings.length);
    for (const { ends, start, count } of runs) { assert.equal(count, size); assert.equal(position.getX(start), ends[0][0]); assert.equal(position.getZ(start), ends[0][1]); }
  }
  assert.ok(near.material.transparent && !far.material.transparent && near.layers.mask === far.layers.mask);
});

test('두 벌의 선은 바뀌는 거리에서 같은 화소를 서로 반대로 고른다', () => {
  const { near, far } = hung(), read = ({ material }) => { const { vertexShader, fragmentShader } = ShaderLib.basic, shader = { vertexShader, fragmentShader, uniforms: {} }; material.onBeforeCompile(shader); return shader; };
  const [a, b] = [near, far].map(read), passing = /smoothstep\(55\.50, 64\.50, wireAway\)/;
  assert.match(a.fragmentShader, new RegExp(`if \\(screenDither\\(\\) < ${passing.source}\\) discard;`));
  assert.match(b.fragmentShader, new RegExp(`if \\(screenDither\\(\\) >= ${passing.source} \\|\\| screenDither\\(\\) < smoothstep\\(110\\.08, 119\\.00, wireAway\\)\\) discard;`));
  for (const { vertexShader } of [a, b]) assert.match(vertexShader, /wireAway = isOrthographic \? 1e3 : length\(mvPosition\.xyz\);/);
  assert.notEqual(near.material.customProgramCacheKey(), far.material.customProgramCacheKey());
});
