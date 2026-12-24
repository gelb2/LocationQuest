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
    if (/\/battle\/crumble[\w-]*\.js$/.test(context.parentURL) && stubs.has(id))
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
