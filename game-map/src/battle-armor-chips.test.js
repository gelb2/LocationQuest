// 정본: 적이 맞을 때(design/BATTLE-CANON.md#전투-효과음과-불길)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

globalThis.location = { search: '?battle&seed=17' };
globalThis.document = { createElement: () => ({ getContext: () => ({ beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }) }) };
const stubs = new Map([
  ['../../../game-mode/src/audio/index.js', 'export const audio = {};'], ['../../../game-mode/src/field/hook.js', 'export const field = {};'],
  ['../../../game-mode/src/late.js', 'export const late = {};'], ['../../../game-mode/src/tank/hull.js', 'export const tankRoot = {};'],
  ['../../../game-mode/src/world/buildings.js', 'export function collapseBuilding() {}'], ['./ground.js', 'export function clearedKey() {}'], ['./scene.js', 'export const batches = {};'],
]);
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const fixture = registerHooks({ resolve: (id, context, next) => /\/battle\/crumble[\w-]*\.js$/.test(context.parentURL) && stubs.has(id) ? { shortCircuit: true, url: url(stubs.get(id)) } : next(id, context) });
const { wireCrumble } = await import('./battle/crumble.js').finally(() => fixture.deregister());
const { chipping } = await import('./battle/crumble-dust.js');
const { field } = await import(url(stubs.get('../../../game-mode/src/field/hook.js')));
const { HITS } = await import('../../game-mode/src/weapons/catalog.js');
const { caps } = await import('./battle/dust.js');

const grains = [], puffs = [];
field.clock = 0;
wireCrumble();
Object.assign(field, { grain: (...a) => grains.push(a), puff: (...a) => puffs.push(a) });
const hit = (kind, clock) => { grains.length = puffs.length = 0; field.clock = clock; field.armorChips({ x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: 80 }, kind); return [grains.length, puffs.length]; };

test('무기마다 맞은 적에서 쇳조각과 불티가 나고, 센 무기일수록 많고 크다', () => {
  for (const kind of Object.keys(HITS)) assert.ok(chipping[kind], kind);
  let at = 1;
  for (const [kind, { chips, sparks }] of Object.entries(chipping)) assert.deepEqual(hit(kind, at++), [chips, sparks], kind);
  assert.ok(chipping.tracer.chips < chipping.grenade.chips && chipping.grenade.chips < chipping.main.chips);
  assert.ok(chipping.tracer.size < chipping.main.size);
});

test('조각은 탄이 온 쪽으로 되튀고 위로 솟는다', () => {
  let back = 0, up = 0, n = 0;
  for (let i = 0; i < 40; i++) { hit('main', 100 + i); for (const [, , , , vy, vz] of grains) { back += vz; up += vy; n++; } }
  assert.ok(back / n < -1 && up / n > 1, `${back / n} ${up / n}`);
});

test('연사 탄은 0.05초에 한 번만 내고, 가장 빠른 연사를 다 맞혀도 조각 자리의 절반을 넘지 않는다', () => {
  assert.equal(hit('tracer', 200)[0], 3);
  assert.equal(hit('tracer', 200.03)[0], 0);
  assert.equal(hit('main', 200.04)[0], chipping.main.chips);
  assert.equal(hit('tracer', 200.06)[0], 3);
  // 다시 시작해 시각이 뒤로 가도 막히지 않는다.
  assert.equal(hit('tracer', 1)[0], 3);
  const longest = 2.3, alive = chipping.tracer.chips / .05 * longest + (chipping.main.chips * 3 + chipping.podMissile.chips * 4 + chipping.autocannon30.chips * 8) * 1;
  assert.ok(alive < caps.grit / 2, String(alive));
});

test('건물이 무너질 때 바닥 먼지는 원을 그리지 않고 안쪽까지 흩어져 사방으로 퍼진다', () => {
  puffs.length = 0;
  for (let i = 0; i < 100; i++) field.floorDust(0, 0, 0, 10, 16);
  const from = puffs.map(([x, , z]) => Math.hypot(x, z));
  // 넓이에 고르게 뿌리면 반지름의 절반 안에 넷 중 하나가 든다.
  const inner = from.filter(d => d < 5).length / from.length;
  assert.ok(inner > .15 && inner < .35, String(inner));
  assert.ok(from.every(d => d <= 10));
  // 뿜은 자리의 바깥쪽이 아닌 쪽으로 가는 먼지도 있다.
  const inward = puffs.filter(([x, , z, vx, , vz]) => x * vx + z * vz < 0).length / puffs.length;
  assert.ok(inward > .03, String(inward));
});
