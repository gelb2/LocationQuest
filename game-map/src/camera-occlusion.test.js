import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('옅은 건물이 열두 채까지면 번호와 옅은 정도를 바로 보내고, 없으면 그림을 읽지 않는다', () => {
  const material = new MeshStandardMaterial(), cover = cameraOcclusion(new MeshStandardMaterial());
  const camera = new PerspectiveCamera(), tank = new Vector3(10, 0, 0), tile = {};
  const house = index => ({ id: 'house' + index, tile, state: 'intact', baseY: 0, h: 6, holes: [], ring: [[4, -1], [6, -1], [6, 1], [4, 1], [4, -1]] });
  const houses = Array.from({ length: 13 }, (_, index) => house(index));
  camera.position.set(0, 3, 0);
  for (const { id } of houses) cover.add(new Mesh(new BoxGeometry(2, 6, 2), material), true, tile, id);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  material.onBeforeCompile(shader);
  const { coverCount, coverFew, coverLevels, coverBuildings } = shader.uniforms;
  const sent = () => new Map(coverFew.value.flatMap(names => names.toArray()).map((owner, i) => [owner, coverLevels.value.flatMap(levels => levels.toArray())[i]]).filter(([owner]) => owner));
  assert.equal(coverCount.value, 0);
  cover.frame(camera, tank, 1, tank, () => houses.slice(0, 12));
  assert.equal(coverCount.value, 12);
  assert.deepEqual([...sent()].sort((a, b) => a[0] - b[0]), houses.slice(0, 12).map(({ id }) => { const owner = tile.coverOwners.get(id); return [owner, coverBuildings.value.image.data[owner] / 255]; }).sort((a, b) => a[0] - b[0]));
  assert.ok([...sent().values()].every(level => level > .9));
  cover.frame(camera, tank, 1.05, tank, () => houses);
  assert.equal(coverCount.value, 13);
  cover.frame(camera, tank, 1.5, tank, () => []);
  assert.equal(coverCount.value, 0);
  cover.frame(camera, tank, 1.6, tank, () => houses.slice(0, 1));
  assert.equal(sent().size, 1);
  cover.release(tile);
  assert.equal(coverCount.value, 0);
  assert.equal(sent().size, 0);
  cover.dispose();
});

test('시계가 되돌아가도 전차를 비추는 구멍이 지금 시선을 따라온다', () => {
  const material = new MeshStandardMaterial(), cover = cameraOcclusion(new MeshStandardMaterial());
  const camera = new PerspectiveCamera(), tank = new Vector3(10, 0, 0), tile = {};
  const house = { id: 'house', tile, state: 'intact', baseY: 0, h: 6, holes: [], ring: [[4, -1], [6, -1], [6, 1], [4, 1], [4, -1]] };
  const mesh = new Mesh(new BoxGeometry(2, 6, 2), material);
  cover.add(mesh, true, tile, house.id);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  material.onBeforeCompile(shader);
  camera.position.set(0, 3, 0);
  cover.frame(camera, tank, 40, tank, () => [house]);

  for (let i = 0; i <= 20; i++) {
    camera.position.x = 100 + i; tank.x = 110 + i;
    cover.frame(camera, tank, i / 60, tank, () => []);
  }

  for (const eye of shader.uniforms.coverEye.value) assert.ok(camera.position.distanceTo(eye) < 20, `구멍이 ${eye.x}m에 남았다`);
  for (let i = 21; i <= 60; i++) cover.frame(camera, tank, i / 60, tank, () => []);
  assert.equal(shader.uniforms.coverBuildings.value.image.data[tile.coverOwners.get(house.id)], 0, '지나온 건물이 옅은 채 남았다');
  cover.dispose(); mesh.geometry.dispose(); material.dispose();
});

test('지도는 준비할 때와 그릴 때 같은 시계로 갱신한다', () => {
  const source = ['world-real/map.js', 'world-real/map/picture.js', 'battle/on-map/armory.js', 'battle/on-map/warm.js'].map(name => readFileSync(new URL('./' + name, import.meta.url), 'utf8')).join('\n');
  const clocks = [...source.matchAll(/world\.update\(([^,]+),/g)].map(match => match[1]);
  assert.ok(clocks.length >= 4);
  assert.deepEqual(clocks.filter(clock => clock !== '0' && clock !== 'now * .001'), []);
});
