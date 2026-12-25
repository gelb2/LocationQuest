// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
// 적이 나올 자리를 찾기 전에 둘레의 땅 높이를 미리 재 두는지, 재 둔 값이 그때 잰 값과 같은지 본다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const stubs = { 'field/hook.js': 'export const field = {};', 'tank/hull.js': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 } };' };
const urls = Object.fromEntries(Object.entries(stubs).map(([end, source]) => [end, 'data:text/javascript,' + encodeURIComponent(source)]));
const hook = registerHooks({
  resolve(id, context, next) {
    for (const end in urls) if (id.endsWith('/' + end)) return { shortCircuit: true, url: urls[end] };
    return next(id, context);
  },
});
const { wireGround } = await import('./battle/ground.js');
hook.deregister();
const { field } = await import(urls['field/hook.js']);

const size = 960, hill = (x, z) => Math.sin(x / 40) * 6 + Math.cos(z / 25) * 3;
let asked = 0;
/** 조각 넷이 만나는 곳을 가운데에 둔 땅. `later` 번째 조각은 아직 건물이 서지 않았다. */
function ground(later) {
  asked = 0;
  field.tiles = new Map([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => [a + ',' + b, {
    offset: [a * size / 2, b * size / 2], data: { surface: { water: [] } }, buildingAt: i === later ? undefined : () => undefined,
    roadAt: (x, z) => { asked++; return hill(x + a * size / 2, z + b * size / 2); },
  }]));
  wireGround({ frame: { size, half: size / 2, at: (x, z) => (x < 0 ? -1 : 1) + ',' + (z < 0 ? -1 : 1) }, ground: () => 0 });
}
const spots = Array.from({ length: 400 }, (_, i) => { const far = 5 + i / 400 * 190; return [40 + Math.cos(i * 2.4) * far, -30 + Math.sin(i * 2.4) * far]; });
const tank = { x: 40, y: 0, z: -30 };

test('한 번에 한 조각만 재고, 다 잰 뒤에는 둘레의 땅을 물어도 새로 계산하지 않으며 높이는 그때 잰 값과 같다', () => {
  ground();
  const fresh = spots.map(([x, z]) => field.land(x, z));
  ground();
  let most = 0;
  for (let i = 0; i < 1500; i++) { const was = asked; field.readyLand(tank); most = Math.max(most, asked - was); }
  assert.ok(most <= 81, `한 번에 ${most}칸을 쟀다`);
  const known = asked;
  spots.forEach(([x, z], i) => assert.ok(Math.abs(field.land(x, z) - fresh[i]) < 1e-6));
  assert.equal(asked, known);
});
test('가까운 땅부터 재고, 전차가 옮겨 가면 새 자리의 땅을 잰다', () => {
  ground();
  for (let i = 0; i < 40; i++) field.readyLand(tank);
  let was = asked;
  field.land(tank.x + 20, tank.z);
  assert.equal(asked, was);
  for (let i = 0; i < 10; i++) field.readyLand({ x: -150, y: 0, z: 100 });
  was = asked;
  field.land(-150, 100);
  assert.equal(asked, was);
});
test('건물이 아직 서지 않은 조각은 건너뛴다', () => {
  ground(1);
  for (let i = 0; i < 1500; i++) field.readyLand(tank);
  const was = asked;
  field.land(100, -100);
  assert.ok(asked > was);
});
test('화면에 드는 쪽만 재고, 돌아보면 새로 드는 쪽을 잰다', () => {
  ground();
  const east = x => x > tank.x, west = x => x < tank.x;
  for (let i = 0; i < 1500; i++) field.readyLand(tank, Math.PI / 2, east);
  let was = asked;
  field.land(tank.x + 100, tank.z);
  assert.equal(asked, was);
  field.land(tank.x - 100, tank.z);
  assert.ok(asked > was);
  for (let i = 0; i < 1500; i++) field.readyLand(tank, -Math.PI / 2, west);
  was = asked;
  field.land(tank.x - 60, tank.z + 40);
  assert.equal(asked, was);
});
