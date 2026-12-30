// 정본: [정밀공습](../../design/BATTLE-CANON.md#정밀공습) · [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// openPrecisionDraw: 거리 단계별 3D 불꽃 ↔ Impostor as03 flame 전환, 원경 153m 평면 투영, 화면 밖 컬링, 레이어·그림자, 해제.
import './battle/flight-profile.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';

const { unitLayer } = await import('./shared/unit-layers.js');
const { openPrecisionDraw } = await import('./battle/precision-draw.js');
const { view } = await import('./render/effect-view.js');
const { lit } = await import('./render/three.js');

const shown = root => { const list = []; root.traverseVisible(o => { if (o.isMesh || o.isSprite) list.push(o); }); return list; };

test('원경 그림판 단계에서 3D 불꽃을 끄고 카메라 정렬 2D 그림판 불꽃만 그린다', t => {
  const before = lit.size;
  let now = 0;
  const draw = openPrecisionDraw({ clock: () => now });
  t.after(() => { draw.dispose(); view.rest(); });

  const slot = draw.craft(), { root } = slot;
  draw.take([7]);
  root.visible = true;
  root.position.set(0, 60, 0);
  root.rotation.set(.2, .4, -.1);

  const camera = new T.PerspectiveCamera(44, 1920 / 1080, 1, 2000);
  const putCalls = [];
  const cards = { put: (...args) => putCalls.push(args) };

  // 1) 가까이(35m): 3D 동체 + 3D 불꽃, 그림판 불꽃은 꺼진다.
  camera.position.set(0, 95, 0); camera.lookAt(0, 60, 0); camera.updateMatrixWorld(true);
  view.look(camera, 1080);
  now = 1;
  draw.arrange(cards, camera);
  assert.equal(root.unseen, false);
  assert.ok(root.getObjectByName('AS-03 flame').visible);
  assert.equal(root.getObjectByName('Impostor as03 flame').visible, false);
  assert.equal(putCalls.length, 0);

  // 2) 원경(400m, 약 67px < 73px): 단계 전환을 거쳐 완전 그림판 상태에 들어간다.
  camera.position.set(0, 60 + 320, 240); camera.lookAt(0, 60, 0); camera.updateMatrixWorld(true);
  view.look(camera, 1080);
  // 0.25s 점묘 전환 중과 완료 뒤를 모두 확인한다.
  for (const tSec of [2.5, 2.6, 2.9]) {
    now = tSec;
    putCalls.length = 0;
    draw.arrange(cards, camera);
    // 어느 프레임에서도 3D 불꽃과 그림판 불꽃이 동시에 켜지지 않는다.
    assert.ok(!(root.getObjectByName('AS-03 flame').visible && root.getObjectByName('Impostor as03 flame').visible), `동시 발광 금지 (${tSec}s)`);
  }
  const visible = shown(root).map(({ name }) => name).sort();
  assert.deepEqual(visible, ['AS-03 halo', 'Impostor as03 flame']);
  assert.equal(putCalls.length, 1, '동체 그림판이 유닛 카드 드로우콜에 올라간다');

  // 원경 그림판 불꽃의 레이어·컬링·그림자·재질 공유·카메라 정렬 확인
  const flame3d = root.getObjectByName('AS-03 flame');
  const card = root.getObjectByName('Impostor as03 flame');
  assert.equal(card.material, flame3d.material);
  assert.equal(card.frustumCulled, true);
  assert.equal(card.castShadow, false);
  assert.equal(card.layers.mask, 1 << unitLayer);

  const inv = card.matrixWorld.clone().invert();
  const origin = new T.Vector3(0, -.05 * 1.6, 0);
  const viewDir = camera.position.clone().applyMatrix4(inv).sub(origin).normalize();
  const { position } = card.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const p = new T.Vector3(position.getX(i), position.getY(i), position.getZ(i));
    assert.ok(Math.abs(p.sub(origin).dot(viewDir)) < 1e-4, '원경 그림판 정점이 카메라 평면 위에 있다');
  }

  // 3) 화면 밖으로 나가면 root.unseen 으로 통째로 제외된다.
  camera.position.set(0, 60 + 320, 240); camera.lookAt(0, 60, 1000); camera.updateMatrixWorld(true);
  view.look(camera, 1080);
  now = 3.2;
  draw.arrange(cards, camera);
  assert.equal(root.unseen, true);

  draw.dispose();
  assert.equal(draw.crafts.length, 0);
  assert.equal(lit.size, before);
});
