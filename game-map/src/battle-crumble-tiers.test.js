// 정본: [들이받기와 무너짐](../../game-mode/README.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Group } from 'three';

// 장면, 오디오, 조작기 초기화만 격리한다. 층 배치와 붕괴는 실제 코드로 진행한다.
const stubs = new Map([
  ['../../../game-mode/src/audio/index.js', 'export const audio = { playBuildingCollapse() {} };'],
  ['../../../game-mode/src/field/hook.js', 'export const field = {};'],
  ['../../../game-mode/src/late.js', 'export const late = { camShake: 0 };'],
  ['../../../game-mode/src/tank/hull.js', 'export const tankRoot = {};'],
  ['../../../game-mode/src/world/buildings.js', 'export function collapseBuilding() {}'],
  ['./ground.js', 'export function clearedKey() {}'],
  ['./scene.js', 'export const batches = {};'],
]);
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const fixture = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/battle/crumble.js') && stubs.has(id))
      return { shortCircuit: true, url: url(stubs.get(id)) };
    return next(id, context);
  },
});
const { wireCrumble } = await import('./battle/crumble.js').finally(() => fixture.deregister());
const { field } = await import(url(stubs.get('../../../game-mode/src/field/hook.js')));

for (const [height, floors] of [[47, []], [8, []], [40, [0]], [40, [0, 4, 12, 22, 33]]]) {
  test('높이 ' + height + 'm에 층 묶음 ' + floors.length + '개인 건물도 잔해까지 진행한다', () => {
    let rubble = 0;
    const check = (x, y, z) => assert.ok([x, y, z].every(Number.isFinite));
    Object.assign(field, {
      clock: 1, tick: 1, shade() {}, land: () => 0, near: () => [], turned: () => [0, 0],
      puff: check, grain: check, rubble: () => ({ id: ++rubble }),
    });
    wireCrumble();
    const tiers = floors.map((localY, i) => ({ localY, h: (floors[i + 1] ?? height) - localY, grp: new Group() }));
    const building = { state: 'collapsing', tiers, x: 0, z: 0, w: 6, d: 6, h: height, isTall: height > 16,
      holes: [], ring: [[-3, -3], [3, -3], [3, 3], [-3, 3], [-3, -3]], baseY: 1, coreMesh: { visible: true } };
    field.crash(building);
    if (floors.length === 5) {
      const half = { ...building, tiers: tiers.map(tier => ({ ...tier, grp: new Group() })), coreMesh: null };
      field.crash(half);
      field.updateCrumble(1 / 60);
      field.endFalls();
      assert.deepEqual([half.state, half.tiers.some(({ grp }) => grp.visible), field.fallingNow(), rubble], ['ruined', false, 0, 2], '무너지던 층이 탐색에 남는다');
      rubble = 0; building.state = 'collapsing'; wireCrumble();
      for (const { grp } of tiers) grp.visible = true;
      field.crash(building);
    }
    assert.equal(building.coreMesh.visible, false, '속을 채우던 심이 무너지는 지붕을 뚫고 남지 않는다');
    for (let i = 0; i < 600; i++) {
      field.clock += 1 / 60;
      field.updateCrumble(1 / 60);
    }
    assert.equal(building.state, 'ruined');
    assert.equal(rubble, 1);
    assert.equal(field.fallingNow(), 0);
    assert.ok(tiers.every(({ grp }) => !grp.visible));
  });
}

/** 높이 `h` 건물의 층 묶음. ruins.js 가 떼어 낼 때처럼 1층과 그 위 여섯 묶음으로, 층 경계에서 나눈다. */
function tower(h, x = 0) {
  const floor = 3.3, levels = [0, floor, ...[2, 3, 4, 5, 6].map(t => Math.round(h / 7 * t / floor) * floor)];
  const tiers = levels.map((localY, i) => ({ localY, h: (levels[i + 1] ?? h) - localY, grp: new Group() }));
  return { state: 'collapsing', tiers, x, z: 0, w: 40, d: 40, h, round: 28, isTall: true, holes: [], baseY: 0,
    ring: [[x - 20, -20], [x + 20, -20], [x + 20, 20], [x - 20, 20], [x - 20, -20]] };
}
/** 다 무너질 때까지 돌리고, 마지막 층이 앉은 때와 잔해가 선 때, 한 장에 낸 먼지와 조각의 최대를 준다. */
function fell(heights, step = 1 / 60) {
  let made = 0, most = 0, rubble = 0;
  const heard = [], count = () => { made++; };
  Object.assign(field, { clock: 0, tick: 1, shade() {}, land: () => 0, near: () => [], turned: () => [0, 0], puff: count, grain: count,
    rubble: () => { rubble++; heard.push(field.clock); return {}; } });
  wireCrumble();
  const all = heights.map((h, i) => tower(h, i * 100)), fallen = all.map(() => 0), left = all.map(() => 0);
  for (const b of all) field.crash(b);
  for (let i = 0; i < 60 / step && all.some(b => b.state !== 'ruined'); i++) {
    made = 0;
    field.clock += step;
    field.updateCrumble(step);
    most = Math.max(most, made);
    all.forEach((b, k) => { if (b.state === 'ruined' && !fallen[k]) { fallen[k] = field.clock; left[k] = b.tiers.filter(({ grp }) => grp.visible).length; } });
  }
  return { all, fallen, left, rubble, heard, most };
}

for (const h of [150, 250, 333, 404]) for (const step of [1 / 60, 1 / 20]) {
  test(`높이 ${h}m 건물은 ${Math.round(1 / step)}장에서도 끝까지 내려앉고 잔해가 선다`, () => {
    const { fallen, left, rubble, heard, all } = fell([h], step);
    assert.ok(fallen[0] > 9, '9초에 끊기지 않는다');
    assert.deepEqual(left, [0], '공중에 남은 층이 없다');
    assert.equal(rubble, 1);
    assert.ok(all[0].rubbleMesh && heard[0] < fallen[0], '잔해는 무너지는 먼지 속에서 드러난다');
    assert.ok(all[0].tiers.every(({ grp }) => grp.scale.y < .11), '눌리다 만 층을 숨기지 않는다');
  });
}

test('130m까지는 무너지는 시간이 그대로다', () => {
  assert.deepEqual([60, 100, 130].map(h => +fell([h]).fallen[0].toFixed(1)), [5.9, 7.7, 8.8]);
});

test('초고층 두 채가 함께 무너져도 한 장에 내는 먼지와 조각은 130m 두 채보다 늘지 않는다', () => {
  const random = Math.random;
  let seed = 1;
  Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  try {
    seed = 1; const usual = fell([130, 130]).most;
    seed = 1; const tall = fell([404, 333]).most;
    assert.ok(tall <= usual * 1.1, `한 장에 ${tall}개, 130m 두 채는 ${usual}개`);
  } finally { Math.random = random; }
});
