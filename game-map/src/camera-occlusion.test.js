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

test('투명도가 바뀔 때마다 직전에 그린 그림이 아닌 다음 그림에 적는다', () => {
  const material = new MeshStandardMaterial(), cover = cameraOcclusion(new MeshStandardMaterial());
  const camera = new PerspectiveCamera(), tank = new Vector3(10, 0, 0), tile = {};
  const house = { id: 'house', tile, state: 'intact', baseY: 0, h: 6, holes: [], ring: [[4, -1], [6, -1], [6, 1], [4, 1], [4, -1]] };
  camera.position.set(0, 3, 0);
  cover.add(new Mesh(new BoxGeometry(2, 6, 2), material), true, tile, house.id);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  material.onBeforeCompile(shader);
  const { coverBuildings } = shader.uniforms, used = [];
  // 가려졌다가(1초) 0.12초 뒤부터 서서히 돌아온다.
  for (const [time, houses] of [[1, [house]], [1.13, []], [1.15, []], [1.17, []]]) {
    const before = coverBuildings.value, { version } = before;
    cover.frame(camera, tank, time, tank, () => houses);
    assert.notEqual(coverBuildings.value, before, time + '초');
    assert.equal(before.version, version);
    used.push(coverBuildings.value);
  }
  assert.equal(new Set(used).size, 4);
  const settled = coverBuildings.value, { version } = settled;
  assert.ok(used.every(({ image }) => image.data === settled.image.data));
  cover.frame(camera, tank, 1.17, tank, () => []);
  assert.equal(coverBuildings.value, settled);
  cover.release(tile);
  assert.equal(settled.version, version);
  assert.notEqual(coverBuildings.value, settled);
  assert.ok(coverBuildings.value.image.data.every(value => !value));
  cover.dispose();
});
