import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { cameraOcclusion } from './world-real/occlusion.js';

test('교량 상판이 시야에 들어와도 건물 가림을 이어서 계산한다', () => {
  const material = new MeshStandardMaterial();
  const mesh = new Mesh(new BoxGeometry(2, 6, 2), material);
  const cover = cameraOcclusion(new MeshStandardMaterial());
  const camera = new PerspectiveCamera();
  const tank = new Vector3(10, 0, 0);
  const tile = {};
  const bridge = { isDeck: true };
  const house = { id: 'house', tile, state: 'intact', baseY: 0, h: 6, holes: [], ring: [[4, -1], [6, -1], [6, 1], [4, 1], [4, -1]] };
  camera.position.set(0, 3, 0);
  cover.add(mesh, true, tile, house.id);

  cover.frame(camera, tank, 1, tank, () => [bridge, house]);

  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  material.onBeforeCompile(shader);
  const opacity = shader.uniforms.coverBuildings.value.image.data;
  assert.ok(opacity[tile.coverOwners.get(house.id)] > 0);
  cover.dispose();
  mesh.geometry.dispose();
  material.dispose();
});
