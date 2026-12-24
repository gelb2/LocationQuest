// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done, send } = await loadGame('?battle&seed=7&debug');
const { applyLoadout, mountAllSecondaryModules, setAimMode, updateSlotVisuals } = await mode('input/pointer.js');
done();
const { hardpoints, late } = game;
const mounted = () => Object.fromEntries(hardpoints.map(({ id, occupiedBy }) => [id, occupiedBy?.userData.id ?? null]));
const saved = { turret_front: 'losat', turret_left: 'mlrs', turret_rear: 'flak20', hull_left: null, hull_right: 'autocannon30' };

/** 시험실을 여닫는 코드. 패널 모듈은 화면 전체가 있어야 읽혀서 이 함수만 돌린다. */
const toggleLab = new Function('document', 'lab', 'late', 'deps', readFileSync(new URL('../../game-mode/src/ui/lab.js', import.meta.url), 'utf8')
  .match(/export function toggleLab[^]*?\n}\n/)[0].replace('export function toggleLab', 'const { setEnemyFire, setMainAutoAim, setAimMode, refBuildings, mountAllSecondaryModules, updateSlotVisuals, tags, audio } = deps;\nreturn function'))(
  { body: { hasAttribute: () => true, toggleAttribute() {} }, getElementById: () => ({ click() {} }) }, { classList: { toggle() {}, contains: () => true } }, late,
  { setEnemyFire() {}, setMainAutoAim() {}, setAimMode, refBuildings: { visible: true }, mountAllSecondaryModules, updateSlotVisuals });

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
