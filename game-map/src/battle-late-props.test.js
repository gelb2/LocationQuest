// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 건물이 무너진 뒤에 도착한 창틀·실외기가 공중에 남지 않는다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { battle, realBuildings, seedRandom } from '../../verification/cut-alloc/fixture.mjs';
import { ownTileHooks } from './battle/lifetime.js';

seedRandom();
/** 벽에 달린 것의 대역. 지도 좌표의 점을 들고 있다. */
const stuck = [];
const site = await battle({ props: { drop(tile, [w, n, e, s], mine) { for (let i = stuck.length - 1; i >= 0; i--) { const [x, z] = stuck[i]; if (x >= w && x <= e && z >= n && z <= s && mine(x, z)) stuck.splice(i, 1); } } } });
const { field, T } = site;

test('무너진 뒤에 들어온 창틀은 사라지고 옆 건물 것은 남는다', () => {
  const tile = site.open('늦음', realBuildings('10_10').slice(0, 6)), [b] = tile.houses, other = tile.houses.find(o => o !== b && field.gap(o, b.x, b.z) > 5);
  /** 건물의 첫 벽 한가운데. */
  const onWall = ({ ring }) => [(ring[0][0] + ring[1][0]) / 2, (ring[0][1] + ring[1][1]) / 2];
  field.beforeCollapse(b, new T.Vector3(1, 0, 0), new T.Vector3(b.x, 2, b.z));
  site.step(900);
  assert.equal(b.state, 'ruined');
  stuck.push(onWall(b), onWall(other));
  // 다른 칸이 들어온 것은 건드리지 않는다.
  field.stripLate(tile, [5000, 5000, 5100, 5100]);
  assert.equal(stuck.length, 2);
  field.stripLate(tile, [b.box[0] - 1, b.box[1] - 1, b.box[2] + 1, b.box[3] + 1]);
  assert.deepEqual(stuck, [onWall(other)]);
});

test('지도는 부착물을 더한 직후 전투에 알리고, 전투를 닫으면 훅이 되돌아온다', () => {
  assert.match(readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8'), /props\.add\(tile, tile\.offset, lists\); battle\?\.propped\?\.\(tile, piece\.box\);/);
  assert.match(readFileSync(new URL('./battle/field.js', import.meta.url), 'utf8'), /hooks\.propped = \(tile, box\) => field\.stripLate\(tile, box\);/);
  const idle = () => {}, hooks = { propped: idle, forget() {}, fallen: new Map(), lostCars: new Map(), closed() {} }, closers = [];
  const map = { tiles: new Map() };
  ownTileHooks({ defer: close => closers.push(close) }, hooks, map);
  hooks.propped = () => {};
  closers.forEach(close => close());
  assert.equal(hooks.propped, idle);
});
