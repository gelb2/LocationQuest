// 정본: [옥상 물건과 무너진 뼈대](../../design/BATTLE-CANON.md#옥상-물건과-무너진-뼈대)
// 터치 기기의 칸 수와 실제 남은 벽 칸·바닥 파편 자리로 12_16 조각의 100채를 차례로 무너뜨리고, 매 프레임 잔해를 본다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { PerspectiveCamera } from 'three';

// 칸의 수는 모듈을 읽을 때 정한다.
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { maxTouchPoints: 5, platform: 'iPad', userAgent: 'iPad' } });
Object.assign(globalThis, { matchMedia: () => ({ matches: true }), screen: { width: 820, height: 1180 } });
const { battle, realBuildings, seedRandom } = await import('../../verification/cut-alloc/fixture.mjs');
const { makeBatches } = await import('./battle/batch.js');
const batches = makeBatches({ draw() {} });
globalThis.drawStress = batches;
const scene = 'data:text/javascript,' + encodeURIComponent('export const camera = {}, batches = globalThis.drawStress;');
registerHooks({ resolve(id, context, next) {
  if (id === './scene.js' && context.parentURL?.includes('/src/battle/')) return { url: scene, shortCircuit: true };
  return next(id, context);
} });
seedRandom();
const site = await battle(), { field, T } = site;
const { isPilotis } = await import('./world-real/factory/pilotis.js');
field.onCollapse = () => {};

/** 남은 벽이 있어야 하는 건물인지. 필로티와 1.2m 보다 짧은 변뿐인 윤곽에는 벽이 없다. */
const walled = ({ item, ring }) => !isPilotis(item) && ring.some((p, i) => i && Math.hypot(p[0] - ring[i - 1][0], p[1] - ring[i - 1][1]) >= 1.2);

/** `looks` 는 (프레임)에 카메라의 높이와 보는 곳이다. `close` 면 전차에서 가까운 100채를, 아니면 조각에 적힌 차례의 100채를 무너뜨린다. 뒤의 것은 넓게 흩어져 칸과 파편 자리가 모두 찬다. */
function run(t, name, looks, close) {
  t.after(() => {
    field.restoreBuildings();
    for (const tile of [...field.tiles.values()]) { field.closeBuildings(tile); field.tiles.delete(tile.id); }
  });
  const items = realBuildings('12_16');
  const middle = [0, 1].map(k => items.reduce((sum, item) => sum + item.ring[0][k], 0) / items.length);
  Object.assign(site.tank.position, { x: middle[0], z: middle[1] });
  const away = b => Math.hypot(b.x - middle[0], b.z - middle[1]);
  const row = site.open(name, items).houses.filter(b => !b.lasting).sort((a, b) => close ? away(a) - away(b) : 0).slice(0, 100);
  assert.equal(row.length, 100);
  const camera = new PerspectiveCamera(58, 1.5, .1, 6000);
  const had = new Set(), left = new Set(), found = { skeleton: new Set(), back: new Set(), near: new Set() };
  let frame = 0, most = 0;
  const seen = b => {
    const ball = new T.Box3(new T.Vector3(b.box[0], b.baseY - 1, b.box[1]), new T.Vector3(b.box[2], b.baseY + b.h, b.box[3]));
    return sight.intersectsBox(ball);
  };
  const sight = new T.Frustum(), projection = new T.Matrix4();
  function step() {
    const [height, x, y, z] = looks(frame, middle);
    camera.position.set(middle[0], height, middle[1]);
    camera.lookAt(x, y, z);
    camera.updateMatrixWorld();
    field.ruinView(camera);
    // 전투가 화면에 든다고 보는 것과 같은 절두체다(ruin-view.js).
    projection.copy(camera.projectionMatrix);
    projection.elements[0] *= .8; projection.elements[5] *= .8;
    sight.setFromProjectionMatrix(projection.multiply(camera.matrixWorldInverse));
    site.step(1);
    frame++;
    check();
  }
  function check() {
    for (const b of row) {
      const data = b.rubbleMesh?.userData, laid = Boolean(data && data.scraps.some(Boolean));
      if (laid) {
        if (walled(b) && !data.cuts.length) found.skeleton.add(b.id);
        if (left.has(b) && seen(b)) found.back.add(b.id);
        left.delete(b);
        had.add(b);
      } else if (had.has(b)) {
        had.delete(b);
        if (seen(b)) {
          left.add(b);
          if (Math.hypot(b.x - middle[0], b.z - middle[1]) <= 150) found.near.add(b.id);
        }
      }
      // 화면에서 벗어난 뒤에 다시 놓는 것은 사라졌다 돌아오는 것이 아니다.
      if (left.has(b) && !seen(b)) left.delete(b);
    }
    most = Math.max(most, field.groundParts.wallCounts().active);
  }
  for (const b of row) {
    field.beforeCollapse(b, new T.Vector3(1, 0, 0), new T.Vector3(b.x, b.baseY + 2, b.z));
    check();
    for (let i = 0; i < 20; i++) step();
  }
  for (let i = 0; i < 2400; i++) step();
  const laid = row.filter(b => b.rubbleMesh).length;
  const near = row.filter(b => away(b) <= 150), empty = near.filter(b => !b.rubbleMesh).length;
  t.diagnostic(`잔해 ${laid}채, 기다림 ${field.ruinsWaiting()}, 150m 안 ${near.length}채 가운데 빈 곳 ${empty}, 남은 벽 최고 ${most}칸`);
  assert.equal(empty, 0, '전차에서 150m 안에 잔해 없는 자리가 있다');
  if (!close) assert.ok(field.ruinsWaiting() > 0, '자리가 모자라야 재현이다');
  assert.ok(row.every(b => b.state === 'ruined'), '무너지지 않은 건물이 있다');
  assert.deepEqual([...found.skeleton], [], '벽 없이 뼈대만 놓인 잔해');
  assert.deepEqual([...found.back], [], '화면에서 사라졌다가 다시 나타난 잔해');
  assert.deepEqual([...found.near], [], '전차에서 150m 안의 화면에 든 잔해가 사라졌다');
  assert.equal(field.groundParts.wallCounts().overflow, 0);
  assert.equal(field.groundParts.counts().overflow, 0);
  assert.ok(row.every(b => b.rubbleMesh || field.ruinsWaiting()), '잔해도 없고 기다리지도 않는다');
}

for (const [name, looks] of [
  ['모두 화면에 둔 채', (_, [x, z]) => [1500, x, 0, z - 1]],
  ['한쪽만 보며', (_, [x, z]) => [60, x + 100, 0, z]],
  ['4초마다 돌아보며', (frame, [x, z]) => [60, x + (Math.floor(frame / 240) % 2 ? -100 : 100), 0, z]],
]) for (const close of [true, false]) test(`${close ? '가까운' : '흩어진'} 100채를 차례로 무너뜨려도 뼈대만 남거나 보던 잔해가 되돌아오지 않는다: ${name}`, t => run(t, name + close, looks, close));
