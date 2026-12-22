// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera } from 'three';
import { limitReach } from './world-real/draw-reach.js';
import { ruinView } from './battle/ruin-view.js';
import { streamRequests } from './world-real/tile-stream.js';

function viewAt(tank, end = 1600) {
  const reach = limitReach(new Group());
  reach.aim(tank, end);
  const camera = new PerspectiveCamera(60, 16 / 9, .3, 20000);
  camera.position.set(tank.x, 15, tank.z);
  camera.lookAt(tank.x - 1, 15, tank.z + 1);
  camera.updateMatrixWorld();
  const view = ruinView(tank, reach.intersects);
  view.aim(camera);
  return { view, reach };
}
function damaged(x, z, size = 5) {
  return { x, z, box: [x - size, z - size, x + size, z + size], h: 32, baseY: 0, state: 'ruined', rubbleMesh: {} };
}

test('신림동을 떠나 압구정동으로 돌아온 전차 앞 -8_3에 16칸 중 한 칸을 내준다', () => {
  const tank = { x: 3782.244, y: 18.614, z: -1436.0941 };
  const { view } = viewAt(tank);
  // 99,466m에서 이미 지나온 13칸에 금 간 벽과 잔해가 남았다. 카메라는 지나온 쪽을 향한다.
  const ids = '-16_8 -15_9 -16_9 -14_9 -14_8 -13_8 -12_8 -12_7 -11_7 -11_6 -9_4 -9_3 -10_4 -9_2 -8_2 -8_1'.split(' ');
  const tiles = new Map(ids.map((id, i) => {
    const [col, row] = id.split('_').map(Number);
    const b = damaged(3835.617 + (col + 8) * 960, -1916.094 + (row - 2) * 960);
    if (i % 2) Object.assign(b, { state: 'intact', group: {}, rubbleMesh: null });
    return [id, { id, state: 'built', houses: i < 13 ? [b] : [] }];
  }));
  const want = ['-8_2', '-8_3', '-9_2', '-8_1'];
  assert.equal(view.keepTile(tiles.get('-16_8')), false);
  assert.equal(view.keepTile(tiles.get('-9_3')), true);
  streamRequests(tiles, want, 3, id => {
    const spare = ids.find(key => !want.includes(key) && !view.keepTile(tiles.get(key)));
    if (!spare) return false;
    tiles.delete(spare);
    tiles.set(id, { id, state: 'fetching' });
    return true;
  });
  assert.equal(tiles.size, 16);
  assert.equal(tiles.get('-8_3')?.state, 'fetching');
  assert.ok(tiles.has('-9_3'));
});

test('400m 안은 뒤쪽도 보존하고, 그 밖은 그리는 끝에 일부라도 걸치는 벽을 보존한다', () => {
  const tank = { x: 0, y: 0, z: 0 };
  const { view, reach } = viewAt(tank, 800);
  assert.equal(view.protectedBuilding(damaged(399, 0)), true);
  assert.equal(view.protectedBuilding(damaged(401, 0)), false);
  const wall = damaged(-590, 590, 30);
  assert.equal(view.protectedBuilding(wall), true);
  assert.equal(view.protectedBuilding(damaged(-590, 590, 5)), false);
  reach.aim(tank, 1600);
  assert.equal(view.protectedBuilding(damaged(-590, 590, 5)), true);
  reach.aim({ x: 3000, y: 0, z: 3000 }, 1600);
  assert.equal(view.protectedBuilding(wall), false);
  assert.equal(view.protectedBuilding(damaged(0, 10)), true);
});
