// 정본: [지도 전투](../../design/BATTLE-CANON.md)
/* global __lqPointer */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { tankSpot } from './battle/tank-spot.js';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done, send, closeEnemySession } = await loadGame('?battle&seed=7&debug');
test.after(closeEnemySession);
const { applyLoadout, bindPointer, mountAllSecondaryModules, setAimMode, updateSlotVisuals } = await mode('input/pointer.js');
const closePointer = bindPointer(game.canvas, { battle: true });
test.after(closePointer);
done();
const { hardpoints, late } = game;
const mounted = () => Object.fromEntries(hardpoints.map(({ id, occupiedBy }) => [id, occupiedBy?.userData.id ?? null]));
const saved = { turret_front: 'losat', turret_left: 'mlrs', turret_rear: 'flak20', hull_left: null, hull_right: 'autocannon30' };

/** 시험실을 여닫는 코드. 패널 모듈은 화면 전체가 있어야 읽혀서 이 함수만 돌린다. */
const toggleLab = new Function('document', 'lab', 'late', 'deps', readFileSync(new URL('../../game-mode/src/ui/lab.js', import.meta.url), 'utf8')
  .match(/export function toggleLab[^]*?\n}\n/)[0].replace('export function toggleLab', 'const { setEnemyFire, setMainAutoAim, setAimMode, refBuildings, mountAllSecondaryModules, updateSlotVisuals, updateSpin, tags, audio } = deps;\nreturn function'))(
  { body: { hasAttribute: () => true, toggleAttribute() {} }, getElementById: () => ({ click() {} }) }, { classList: { toggle() {}, contains: () => true } }, late,
  { setEnemyFire() {}, setMainAutoAim() {}, setAimMode, refBuildings: { visible: true }, mountAllSecondaryModules, updateSlotVisuals, updateSpin() {} });

test('시험실에서 부포를 되돌려도 저장하지 않고, 닫으면 무장고에 저장한 장착으로 돌아간다', t => {
  let told = 0;
  late.loadoutChanged = () => told++;
  late.restoreLoadout = () => applyLoadout(saved);
  t.after(() => { late.loadoutChanged = late.restoreLoadout = undefined; });
  applyLoadout(saved);
  assert.deepEqual(mounted(), saved);
  toggleLab(false);
  assert.deepEqual(mounted(), saved);
  document.getElementById('btn-reset-mods').onclick();
  assert.ok(Object.values(mounted()).every(id => id === null));
  toggleLab(false);
  assert.deepEqual(mounted(), saved);
  document.getElementById('btn-mount-all').onclick();
  toggleLab(false);
  assert.deepEqual(mounted(), saved);
  assert.equal(told, 0);
});

const finger = (pointerId, x) => ({ pointerType: 'touch', pointerId, clientX: x, clientY: 200, button: 0 });
for (const [name, leave] of [
  ['앱을 내리면', () => { document.hidden = true; send('visibilitychange'); document.hidden = false; }],
  ['창을 벗어나면', () => send('blur')],
]) test(name + ' 짚고 있던 손가락을 잊어, 돌아와 한 손가락으로 시점을 돌린다', t => {
  document.body.hasAttribute = attribute => attribute === 'data-battle';
  t.after(() => { document.body.hasAttribute = () => false; });
  document.hidden = false;
  send('canvas pointerdown', finger(1, 300));
  leave();
  assert.deepEqual(__lqPointer(), { touches: 0, pinch: false, activeId: null, dragging: false, freeLook: false });
  send('canvas pointerdown', finger(2, 600));
  const { tgtYaw, tgtDist } = late;
  send('pointermove', finger(2, 700));
  assert.notEqual(late.tgtYaw, tgtYaw);
  assert.equal(late.tgtDist, tgtDist);
  send('pointerup', finger(2, 700));
});

// 전투를 거두고 새 자리에 놓는 코드(battle/index.js)를 그대로 돌린다. 이름을 모르는 것은 아무 일도 하지 않는다.
const battleSource = readFileSync(new URL('./battle/index.js', import.meta.url), 'utf8');
const quiet = new Proxy(function () {}, { get: (own, key) => key === Symbol.iterator ? function* () {} : key === Symbol.toPrimitive ? () => 0 : quiet, apply: () => quiet, set: () => true });
const partly = own => new Proxy(own, { get: (made, key) => key in made ? made[key] : quiet, set: () => true });
const runWith = (source, given) => new Function('scope', `with (scope) {${source}}`)(new Proxy(given, { has: () => true, get: (own, key) => key === Symbol.unscopables ? undefined : key in own ? own[key] : quiet, set: () => true }));

test('시험실을 연 채 탐색으로 나가면 전투 표시를 지우기 전에 시험실을 닫는다', () => {
  const dispose = battleSource.match(/\n {4}dispose\(\) \{([^]*?)\n {4}\},/)[1];
  const order = [], attributes = new Set(['data-battle', 'data-battle-lab']), body = { hasAttribute: name => attributes.has(name) };
  const run = () => runWith(dispose, { document: { body }, Object, keys: {}, escortLeft: null,
    late: { closeLab: () => { order.push(['시험실', attributes.has('data-battle')]); } },
    hud: { hide() { order.push(['화면']); attributes.clear(); } } });
  run();
  assert.deepEqual(order, [['시험실', true], ['화면']]);
  // 시험실이 없는 빌드에서도 나간다.
  order.length = 0;
  runWith(dispose, { Object, keys: {}, late: {}, escortLeft: null, hud: { hide() { order.push(['화면']); } } });
  assert.deepEqual(order, [['화면']]);
});

test('탐색으로 나가면 예약한 발사를 거두고, 새 자리에는 멈춘 전차를 놓는다', () => {
  const dispose = battleSource.match(/\n {4}dispose\(\) \{([^]*?)\n {4}\},/)[1];
  const { field, steeringPolicy } = game;
  let shots = 0;
  field.queue.schedule(0, 550, () => shots++);
  let released = 0;
  runWith(dispose, { Object, keys: {}, late: {}, escortLeft: null, releaseMain: () => released++, field: partly({ queue: field.queue }) });
  assert.equal(released, 1, '누르고 있던 주포 단추를 놓는다');
  field.queue.drain(9);
  assert.equal(shots, 0);
  Object.assign(steeringPolicy, { vL: 8, vR: 8, linearVel: 8 });
  tankSpot({ field: quiet, late: partly({ steeringPolicy }), tank: { position: {}, rotation: { y: 0 } }, aim() {} })({ at: [0, 0], yaw: 0 });
  assert.deepEqual([steeringPolicy.vL, steeringPolicy.vR, steeringPolicy.linearVel], [0, 0, 0]);
});
