// 정본: [전투](../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { driveKeys } from '../../game-mode/src/input/drive-keys.js';
import { typing } from '../../game-mode/src/input/typing.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

/** keyboard.js 를 가져오기 없이 읽어 가짜 창에 붙인다. 앱의 외장 키는 battle-hardware-keys.test.js 가 본다. */
function keyboard() {
  const keys = { w: false, s: false, a: false, d: false }, on = {};
  const source = read('../../game-mode/src/input/keyboard.js').replace(/^import .*$/gm, '');
  new Function('window', 'document', 'keys', 'audio', 'late', 'driveKeys', 'hardwareKeys', 'typing', source)(
    { addEventListener: (type, run) => { on[type] = run; } },
    { body: { matches: () => true, hasAttribute: name => name === 'data-battle' }, querySelector: () => null, getElementById: () => null },
    keys, { ensureDriveAudio() {} }, {}, driveKeys, () => {}, typing);
  const send = (type, code, extra = {}) => on[type]({ code, key: code, target: {}, preventDefault() {}, ...extra });
  return { keys, send, blur: () => on.blur() };
}

test('Cmd 를 누른 동안 뗀 주행 키가 남아 W 를 지우지 않는다', () => {
  const { keys, send } = keyboard();
  send('keydown', 'KeyS');
  send('keydown', 'MetaLeft', { key: 'Meta', metaKey: true });
  // macOS 는 여기서 S 의 keyup 을 보내지 않는다.
  send('keyup', 'MetaLeft', { key: 'Meta' });
  send('keydown', 'KeyW');
  assert.deepEqual(keys, { w: true, s: false, a: false, d: false });
});

test('창을 벗어나면 누른 키를 모두 놓고 돌아와 다시 누르면 나간다', () => {
  const { keys, send, blur } = keyboard();
  send('keydown', 'KeyW');
  blur();
  assert.equal(keys.w, false);
  send('keydown', 'KeyW');
  assert.equal(keys.w, true);
});

test('W 와 ↑ 를 함께 누르다 하나를 떼도 나머지로 계속 간다', () => {
  const { keys, send } = keyboard();
  send('keydown', 'KeyW'); send('keydown', 'ArrowUp');
  send('keyup', 'KeyW');
  assert.equal(keys.w, true);
  send('keyup', 'ArrowUp');
  assert.equal(keys.w, false);
});

test('전투를 나갔다 오면 쥐고 있던 키의 되풀이로 나가지 않고 다시 눌러야 나간다', () => {
  const { keys, send } = keyboard();
  send('keydown', 'KeyW');
  for (const way in keys) keys[way] = false; // battle/index.js 의 dispose 가 하는 일
  send('keydown', 'KeyW', { repeat: true });
  assert.equal(keys.w, false);
  send('keydown', 'ArrowUp'); send('keyup', 'ArrowUp');
  assert.equal(keys.w, false, '나가기 전의 W 가 남았다');
  send('keyup', 'KeyW'); send('keydown', 'KeyW');
  assert.equal(keys.w, true);
});

test('조종 원판을 놓아도 외장 키보드로 누른 방향은 남고, 키를 떼도 원판의 방향은 남는다', () => {
  const { keys, send } = keyboard(), source = read('../../game-mode/src/input/touch.js');
  const steer = source.slice(source.indexOf('function setKeys('), source.indexOf('function driveStarted('));
  const end = source.slice(source.indexOf('function stickEnd('), source.indexOf("zone.addEventListener('pointerdown'"));
  const stick = new Function('drive', 'base', 'knob', `const DEAD = 0.38; let stickId = 1; ${steer} ${end} return { setKeys, stickEnd };`)(
    driveKeys(keys), { classList: { remove() {} } }, { style: {} });
  send('keydown', 'KeyW');
  stick.setKeys(1, -1);
  assert.deepEqual(keys, { w: true, s: false, a: false, d: true });
  stick.stickEnd();
  assert.deepEqual(keys, { w: true, s: false, a: false, d: false });
  stick.setKeys(0, -1); send('keyup', 'KeyW');
  assert.equal(keys.w, true);
  stick.stickEnd();
  assert.equal(keys.w, false);
});

test('창을 벗어나면 이어 쏘던 터치 단추와 스틱을 놓는다', () => {
  const source = read('../../game-mode/src/input/touch.js'), pressed = new Map([[3, 'main'], [4, 'sec']]), stopped = [];
  const code = source.slice(source.indexOf('const letAllGo = '), source.indexOf("window.addEventListener('blur', letAllGo)"));
  let ended = 0;
  const lit = { classList: { remove: name => stopped.push(name) } };
  new Function('stickEnd', 'pressed', 'clearInterval', 'root', code + ' letAllGo();')(() => ended++, pressed, id => stopped.push(id), { querySelectorAll: () => [lit] });
  assert.deepEqual([ended, pressed.size, stopped], [1, 0, ['main', 'sec', 'down']]);
});

test('음악 플레이어에 초점이 남아도 W·A·S·D 는 게임으로 간다', () => {
  const line = read('../../game-mode/src/ui/music-player.js').match(/for \(const type of \['keydown', 'keyup'\]\) dock\.addEventListener\(.*\);/)[0];
  const on = {};
  new Function('dock', line)({ addEventListener: (type, run) => { on[type] = run; } });
  const stopped = code => { let held = false; on.keydown({ code, stopPropagation: () => { held = true; } }); return held; };
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) assert.equal(stopped(code), false, code);
  for (const code of ['Space', 'ArrowLeft', 'Enter']) assert.equal(stopped(code), true, code);
});

// 좁아지는 벽 사이: 실제 들이받기 코드에 비스듬히 닿은 걸음을 건넨다.
const stubs = new Map([
  ['../../../game-mode/src/audio/index.js', 'export const audio = { playBuildingCollapse() {}, playBuildingChip() {} };'],
  ['../../../game-mode/src/field/hook.js', 'export const field = {};'],
  ['../../../game-mode/src/late.js', 'export const late = { camShake: 0, steeringPolicy: { vL: 0, vR: 0, pitchVel: 0, rollVel: 0 } };'],
  ['../../../game-mode/src/tank/hull.js', 'export const tankRoot = { position: { x: 0, y: 0, z: 0 } };'],
  ['../../../game-mode/src/world/buildings.js', 'export function collapseBuilding(b) { b.state = "collapsing"; }'],
  ['./ground.js', 'export function clearedKey() {}'],
  ['./hold.js', 'export const holdOfBuilding = () => 1;'],
]);
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const fixture = registerHooks({
  resolve(id, context, next) {
    if (/\/battle\/crumble[\w-]*\.js$/.test(context.parentURL) && stubs.has(id)) return { shortCircuit: true, url: url(stubs.get(id)) };
    return next(id, context);
  },
});
const { wireCrumble } = await import('./battle/crumble.js').finally(() => fixture.deregister());
const { field } = await import(url(stubs.get('../../../game-mode/src/field/hook.js')));
const { tankRoot } = await import(url(stubs.get('../../../game-mode/src/tank/hull.js')));

/** 전차가 `speed` m/s 로 나아가며 진행 방향과 거의 나란한 벽에 2초 동안 닿는다. 쌓인 밀기 시간을 돌려준다. */
function graze(speed) {
  Object.assign(field, { clock: 1, tick: 0, near: () => [], turned: () => [0, 0], land: () => 0, puff() {}, grain() {}, crack() {}, shade() {}, part() {} });
  wireCrumble();
  const wall = { state: 'intact', pushed: 0, hold: 9, shake: 0, h: 10, baseY: 0, x: 0, z: 0, item: {}, tiers: [], holes: [], ring: [[-3, -3], [3, -3], [3, 3], [-3, 3], [-3, -3]] };
  const dt = 1 / 60, drive = { linearVel: 8.4 }, away = Math.hypot(.2, 1);
  Object.assign(tankRoot.position, { x: 0, z: 0 });
  for (let i = 0; i < 120; i++) {
    field.tick++;
    tankRoot.position.z += speed * dt;
    // 벽의 바깥 방향은 (1, -.2): 진행 방향(+z)이 벽 안쪽으로 .2 만큼 향한다.
    field.ram(wall, dt, 1 / away, -.2 / away, 1, 1, drive, { x: 0, z: 1 }, { x: 0, y: 0, z: 0 });
    Object.assign(tankRoot.position, { x: 0, z: tankRoot.position.z });
  }
  return wall.pushed;
}

test('끼어서 멈추면 스치는 벽도 체력이 닳는다', () => {
  assert.ok(graze(0) > 1.9);
});

test('스치며 지나가는 벽은 닳지 않는다', () => {
  assert.ok(graze(6) < .1);
});
