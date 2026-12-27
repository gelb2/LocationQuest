// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 고른 장소의 표시와 걷는 길의 임포스터가 모형과 같은 빛과 색을 내는지 게임의 셰이더를 돌려 견준다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { makeBeacon } from '../../game-map/src/world-real/beacon.js';
import { makeRouteLine } from '../../game-map/src/world-real/route-line.js';
import { bright, dark } from '../../game-map/src/world-real/route-shape.js';
import { lens } from './battle.mjs';
import { canvasOf } from './draw.mjs';

/** 한 메시만 검은 바탕에 그린 평균 밝기. 같은 재질의 빛은 더해지므로 메시마다 따로 그린다. */
function lightOf(mesh, camera) {
  const canvas = canvasOf(96, 96);
  canvas.draw(mesh, camera);
  return canvas.mean()[0];
}

test('장소 표시의 임포스터는 땅의 고리와 빛기둥의 밝기가 모형과 같다', () => {
  const scene = new T.Scene(), beacon = makeBeacon(scene, (x, z) => x * .05 + z * .02), [group] = scene.children;
  beacon.show([0, 0]);
  const [rings, shaft, , , card] = group.children;
  assert.equal(card.name, 'Impostor mark place');
  for (const mesh of group.children) mesh.updateMatrixWorld();
  for (const [from, name] of [[[0, 500, 330], '위에서'], [[420, 180, 380], '비스듬히'], [[0, 60, 600], '낮게']]) for (const seconds of [0, .9, 2.1]) {
    beacon.tick(seconds);
    const camera = lens(T, from, [0, 3, 0], 1.6), ring = lightOf(rings, camera), pole = lightOf(shaft, camera), both = lightOf(card, camera);
    // 원기둥은 앞뒤 두 겹이 더해지는데 이 그림판은 한 겹만 남기므로 두 배로 센다. 임포스터는 겹친 자리에서 하나만 남긴다.
    const most = ring + pole * 2;
    assert.ok(both > most * .8 && both < most * 1.08, `${name} ${seconds}초: ${both.toFixed(4)} / ${most.toFixed(4)}`);
  }
  beacon.dispose();
});

test('걷는 길의 임포스터는 테두리와 가운데의 색이 두 띠를 겹쳐 칠한 것과 같다', () => {
  const scene = new T.Scene(), line = makeRouteLine(scene, { levels: () => [0] }), [group] = scene.children;
  line.show([[0, 0], [90, 0]]);
  const back = new T.Color(.3, .5, .2), over = (under, color, share) => under.clone().multiplyScalar(1 - share).add(color.clone().multiplyScalar(share));
  for (const [mesh, share] of [[group.children[2], 1], [group.children[3], .34]]) {
    const shader = { uniforms: {}, vertexShader: T.ShaderLib.basic.vertexShader, fragmentShader: T.ShaderLib.basic.fragmentShader };
    mesh.material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /vAcross = across;/); assert.match(shader.fragmentShader, /diffuseColor = mix\(routeCore, routeRim/);
    assert.doesNotMatch(shader.fragmentShader, /#include <color_fragment>/);
    const { routeRim: { value: rim }, routeCore: { value: core } } = shader.uniforms, colorOf = ({ x, y, z }) => new T.Color(x, y, z);
    // 앞: 비치는 띠의 테두리가 가운데보다 6cm 낮아, 보이는 가운데에도 한 겹 덧칠된다.
    const edge = over(back, dark, share), middle = share === 1 ? over(bright, dark, .34) : over(edge, bright, share);
    for (const [made, wanted] of [[over(back, colorOf(rim), rim.w), edge], [over(back, colorOf(core), core.w), middle]]) for (const part of ['r', 'g', 'b']) assert.ok(Math.abs(made[part] - wanted[part]) < 1e-6, `${share} ${part}`);
  }
  line.dispose();
});

test('조준 고리는 카메라가 갈 수 있는 모든 거리에서 보이고, 색이 바뀌면 임포스터도 바뀐다', async () => {
  const { aimRing } = await import('../../game-mode/src/input/aim-ring.js'), paint = new T.MeshBasicMaterial({ transparent: true, opacity: .8 }), camera = new T.PerspectiveCamera(44, 2, .8, 2000), tall = { now: 663 }, ring = aimRing('Aim target', .72, 1, 32, paint, camera, () => tall.now), looks = new Set();
  const shown = metres => {
    camera.position.set(0, metres, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); ring.updateMatrixWorld();
    return ring.intersectsFrustum(new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)));
  };
  for (let metres = 5; metres < 500; metres *= 1.1) {
    ring.scale.setScalar(Math.min(6.2, Math.max(.9, metres * .042)));
    assert.equal(shown(metres), true, `${metres}m`);
    looks.add((ring.geometry.index.count / 3) + (ring.material === paint ? '' : ' 그림판'));
  }
  assert.deepEqual([...looks].slice(0, 2), ['64', '48']);
  assert.equal(shown(700), false, '표의 끝');
  assert.ok(shown(515) && shown(20));
  assert.equal(ring.material, paint);
  // 작은 창에서는 고리가 10화소보다 작아져 네모 한 장으로 그린다.
  tall.now = 240;
  assert.ok(shown(450) && ring.material.name === 'Impostor mark aim');
});
