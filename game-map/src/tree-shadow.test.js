// 정본: [나무 수와 비용](../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, MeshStandardMaterial, PerspectiveCamera, Texture, Vector3 } from 'three';
import { touch } from './world-real/picture-size.js';
import { makeTrees } from './world-real/vegetation.js';

test('데스크톱 전투에서도 나무마다 그림 하나만 그림자를 드리우고, 탐색으로 돌아오면 모형이 다시 드리운다', () => {
  assert.equal(touch, false);
  const box = new BoxGeometry(), material = new MeshStandardMaterial(), kinds = Array.from({ length: 6 }), group = new Group();
  const kit = { models: kinds.map(() => ({ wood: box.clone(), leaves: box.clone() })), barks: kinds.map(() => material.clone()), leaves: kinds.map(() => material.clone()), target: new Texture(), weather: { points: new Group(), update() {} }, weatherAt: -1 };
  const rows = Array.from({ length: 60 }, (_, i) => ({ x: i % 10 * 8 - 40, y: 0, z: Math.floor(i / 10) * 8 - 24, spread: 4, height: 10, turn: i, variant: i % 6, tint: '#ffffff' }));
  const trees = makeTrees(group, { shadowMap: {} }, rows, kit), camera = new PerspectiveCamera(44, 1440 / 663, .8, 4000), named = name => group.children.filter(mesh => mesh.name === name);
  const models = [...named('Near trees'), ...named('Near tree trunks')];
  camera.position.set(0, 14, 34); camera.lookAt(0, 2, 0); camera.updateMatrixWorld();
  const casts = tank => { for (const time of [1, 2, 3]) trees.update(camera, time, tank, time); return [named('Distant trees'), models].map(meshes => meshes.filter(({ castShadow }) => castShadow).length); };
  assert.deepEqual(casts(new Vector3()), [1, 0]);
  assert.ok(models.some(({ count }) => count > 0), '모형은 화면에 선다');
  assert.deepEqual(casts(), [1, models.length]);
});
