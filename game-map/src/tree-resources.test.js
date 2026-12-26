import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, MeshStandardMaterial, PerspectiveCamera, Texture } from 'three';
import { keepOnGpuOnly } from './webgl-resources.js';
import { makeTrees } from './world-real/vegetation.js';
import { makeWeather } from './world-real/weather.js';

test('먼저 열린 조각의 업로드와 해제 뒤에도 새 조각에서 같은 나무를 그린다', () => {
  const wood = new BoxGeometry(), leaves = new BoxGeometry();
  const bark = new MeshStandardMaterial(), leaf = new MeshStandardMaterial(), texture = new Texture();
  const kit = { models: [{ wood, leaves }], barks: [bark], leaves: [leaf], target: texture };
  const rows = [{ x: 0, y: 0, z: 0, spread: 1, height: 2, turn: 0, variant: 0, tint: '#ffffff' }];
  const planted = new Group(), next = new Group();
  const older = makeTrees(planted, undefined, rows, kit);
  keepOnGpuOnly(planted);
  const original = planted.getObjectByName('Near tree trunks').geometry;
  original.attributes.position.onUploadCallback();
  const newer = makeTrees(next, undefined, rows, kit);
  const tree = next.getObjectByName('Near tree trunks');
  tree.count = 1;

  tree.computeBoundingSphere();

  assert.ok(wood.attributes.position.array);
  assert.equal(tree.geometry.attributes.position, wood.attributes.position);
  original.dispose();
  assert.equal(original.attributes.position, undefined);
  assert.equal(tree.geometry.attributes.position, wood.attributes.position);
  older.dispose();
  newer.dispose();
  wood.dispose();
  leaves.dispose();
  bark.dispose();
  leaf.dispose();
  texture.dispose();
});

test('눈과 꽃잎이 붙은 조각이 떠나면 남은 조각이 이어받고, 떠난 조각은 붙들리지 않는다', () => {
  const box = new BoxGeometry(), material = new MeshStandardMaterial();
  const kit = { models: [{ wood: box, leaves: box }], barks: [material], leaves: [material], target: new Texture(), weather: makeWeather(), weatherAt: -1 };
  const rows = [{ x: 0, y: 0, z: 0, spread: 1, height: 2, turn: 0, variant: 0, tint: '#ffffff' }];
  const world = new Group(), camera = new PerspectiveCamera(), air = kit.weather.points;
  const [first, second] = [0, 1].map(() => {
    const tile = new Group(), group = new Group();
    world.add(tile.add(group));
    return { tile, planting: makeTrees(group, undefined, rows, kit) };
  });
  const frame = seconds => { for (const { tile, planting } of [first, second]) if (tile.parent) planting.update(camera, seconds); };
  frame(1);
  assert.equal(air.parent, first.tile);
  // 지도가 조각을 닫는 차례: 화면에서 빼고 나무를 정리한다.
  first.tile.removeFromParent();
  first.planting.dispose();
  assert.equal(air.parent, null, '떠난 조각을 눈과 꽃잎이 붙들고 있다');
  frame(2);
  assert.equal(air.parent, second.tile, '남은 조각에 눈과 꽃잎이 없다');
  // 다른 조각이 떠나도 지금 붙어 있는 자리는 그대로다.
  const third = makeTrees(world.add(new Group()).children.at(-1), undefined, rows, kit);
  third.dispose();
  assert.equal(air.parent, second.tile);
});
