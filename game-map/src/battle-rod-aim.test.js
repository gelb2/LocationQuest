// 정본: [수동 전술 지정 타격](../../game-mode/README.md#수동-전술-지정-타격)
// 카메라를 낮춰 먼 거리를 겨눌 때도 누른 자리와 누른 적이 잡히는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { PerspectiveCamera, Vector3 } from 'three';

const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map(Object.entries({
  'field/hook.js': 'export const field = {};',
  'tank/hull.js': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 } };',
  'enemies/assets.js': 'export const enemies = [];',
  'battle/ink.js': 'export const ink = {};', './ink.js': 'export const ink = {};',
}).map(([end, source]) => [end, url(source)]));
const fixture = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.includes('/src/battle/')) for (const [end, stub] of stubs) if (id === end || ('/' + id).endsWith('/' + end)) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { place, wireGround } = await import('./battle/ground.js');
const { groundUnder } = await import('./battle/breach-hud.js');
const { field } = await import(stubs.get('field/hook.js'));
fixture.deregister();

globalThis.innerWidth = 1440; globalThis.innerHeight = 900;
globalThis.document ??= { documentElement: { dataset: {} }, body: { dataset: {} } };
globalThis.matchMedia ??= () => ({ matches: false });

/** 전차 뒤 40m, 높이 `up` 에서 지평선 쪽을 본다. 북쪽(-z)이 앞이다. */
function eye(up, pitch) {
  const camera = new PerspectiveCamera(45, 1440 / 900, .5, 4000);
  camera.position.set(0, up, 40); camera.lookAt(0, up - Math.tan(pitch), 39);
  camera.updateMatrixWorld();
  return camera;
}
/** 땅의 한 점이 화면의 어디인지. */
const onScreen = (camera, x, y, z) => { const at = new Vector3(x, y, z).project(camera); return [at.x, at.y]; };
const slope = (x, z) => 6 + x * .01 - z * .004;
function ground(floor = slope) {
  for (const key of Object.keys(field)) delete field[key];
  let grids = 0;
  const tile = { id: '0', offset: [0, 0], roadAt: floor, buildingAt() {}, state: 'open', data: { get surface() { grids++; return { water: [] }; }, manifest: { bounds: [0, 0, 0, 0] } } };
  field.tiles = new Map([['0', tile]]);
  wireGround({ frame: { size: 4096, half: 2048, at: () => '0' }, ground: () => 0 });
  return { get grids() { return grids; } };
}

test('카메라를 낮춰도 100m부터 1,500m까지 누른 땅이 그대로 잡힌다', () => {
  const made = ground(), out = new Vector3();
  for (const [up, pitch] of [[14, .02], [30, .1], [120, .5]]) for (const far of [100, 330, 700, 1100, 1500]) {
    const camera = eye(up, pitch), x = far * .2, z = 40 - far, [sx, sy] = onScreen(camera, x, slope(x, z), z);
    if (Math.abs(sy) > 1) continue;
    assert.equal(groundUnder(field, camera, sx, sy, out, []), true, `${up}m 높이에서 ${far}m 앞을 못 잡았다`);
    assert.ok(Math.hypot(out.x - x, out.z - z) < far * .01, `${far}m 앞을 눌렀는데 ${Math.hypot(out.x - x, out.z - z).toFixed(1)}m 빗나갔다`);
  }
  assert.equal(made.grids, 0, '겨누기만 했는데 먼 조각에 높이 칸을 새로 만들었다');
  assert.equal(groundUnder(field, eye(14, 0), 0, .8, out, []), false, '하늘을 눌렀는데 잡혔다');
});

test('먼 건물을 누르면 그 건물 자리를 잡는다', () => {
  ground(() => 0);
  const ring = [[-20, -900], [20, -900], [20, -860], [-20, -860], [-20, -900]];
  place({ box: [-20, -900, 20, -860], ring, holes: [], state: 'intact', baseY: 0, h: 60 });
  const camera = eye(14, .02), out = new Vector3(), [sx, sy] = onScreen(camera, 0, 40, -860);
  assert.equal(groundUnder(field, camera, sx, sy, out, []), true);
  assert.ok(Math.abs(out.z + 860) < 14 && Math.abs(out.x) < 20 && out.y === 0, `건물이 아니라 ${out.toArray().map(Math.round)}`);
});

test('화면에서 적을 누르면 그 적이 선 땅을, 건물 뒤에 숨은 적은 건물 자리를 잡는다', () => {
  ground(() => 0);
  const enemy = (x, y, z, more) => ({ alive: true, aimY: 1.4, root: { visible: true, position: new Vector3(x, y, z) }, ...more });
  const camera = eye(14, .02), out = new Vector3(), tank = enemy(60, 0, -640), plane = enemy(-90, 70, -500), units = [plane, tank];
  const press = (e, dx = 0, dy = 0) => { const [x, y] = onScreen(camera, e.root.position.x, e.root.position.y + 1.4, e.root.position.z); return groundUnder(field, camera, x + dx / 720, y + dy / 450, out, units); };
  // 700m 앞의 전차는 화면에서 몇 px 다. 살짝 빗나가게 눌러도 잡힌다.
  for (const [dx, dy] of [[0, 0], [10, 0], [0, 12], [-9, -9]]) { assert.equal(press(tank, dx, dy), true); assert.deepEqual([out.x, out.y, out.z], [60, 0, -640]); }
  assert.equal(press(plane), true, '하늘에 뜬 적을 눌렀는데 안 잡혔다');
  assert.deepEqual([out.x, out.y, out.z], [-90, 0, -500]);
  tank.alive = false; press(tank); assert.notDeepEqual([out.x, out.z], [60, -640], '죽은 적을 잡았다'); tank.alive = true;
  const ring = [[30, -340], [60, -340], [60, -300], [30, -300], [30, -340]];
  place({ box: [30, -340, 60, -300], ring, holes: [], state: 'intact', baseY: 0, h: 40 });
  assert.equal(press(tank), true);
  assert.ok(out.z > -345, '건물 뒤에 숨은 적을 잡았다');
});
