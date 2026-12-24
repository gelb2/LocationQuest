// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 부포 열 가지가 자동·직접 조종과 도하 중에 모두 쏜다. 장착·표적 고르기·발사는 게임의 실제 함수를 부른다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done } = await loadGame('?battle&seed=7&debug');
const load = path => mode(path);
const parts = Object.assign({}, ...await Promise.all(['enemies/combat.js', 'enemies/assets.js', 'weapons/guns.js', 'weapons/added-shots.js', 'weapons/catalog.js', 'weapons/added.js', 'tank/modules.js', 'effects/spawn.js', 'input/pointer.js'].map(load)));
done();
const { field, late, tankRoot } = game, { applyLoadout, flameStreams, prepareBattleEffects, prepareProjectiles, projectiles, releaseFlameAt, SECONDARY_IDS, SLOT_IDS, weaponModules } = parts;
prepareBattleEffects();
prepareProjectiles();

const empty = () => { field.queue.clear(); late.enemies.length = projectiles.length = 0; while (flameStreams.length) releaseFlameAt(flameStreams.length - 1); };
/** 부포가 표적을 고르고 돌리고 쏘는 줄을 frame.js 에서 그대로 꺼내 돌린다. */
const source = readFileSync(new URL('../../game-mode/src/frame.js', import.meta.url), 'utf8').match(/ {2}weaponModules\.forEach\(mod => \{\n {4}if \(mod\.userData\.slot\) mountedCount\+\+;[^]*?\n {2}\}\);/)[0];
const vectors = Object.fromEntries(['secAimTmp', 'secOriginTmp', '_tmpLocalTgt'].map(name => [name, new T.Vector3()]));
const step = new Function('deps', 'dt', 'claimedCounts', `let secEngagingCount = 0, mountedCount = 0; with (deps) { ${source} }`);

for (const [name, driven, sunk] of [['자동 조종', false, 0], ['직접 조종', true, 0], ['도하 중', false, 3.5]]) test(name + '에서 부포 열 가지가 모두 쏜다', t => {
  const kept = { ...field };
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees: () => true, driven: () => driven, travelYaw: () => 0, navigation: { stops: driven ? [] : [{}], paths: [] }, ford: { wet: sunk > 0, phase: sunk ? 1 : 0 },
    gunShot() {}, onShot() {}, spit() {}, velocity: (e, out) => out.set(0, 0, 0), land: () => 0 });
  t.after(() => { Object.assign(field, kept, { ready: false }); empty(); tankRoot.position.y = 0; });
  tankRoot.position.set(0, -sunk, 0);
  const silent = [];
  for (const id of SECONDARY_IDS) {
    applyLoadout(Object.fromEntries(SLOT_IDS.map(slot => [slot, id])));
    tankRoot.updateMatrixWorld(true);
    empty();
    SLOT_IDS.forEach((slot, i) => { const root = new T.Object3D(); root.position.set(30 * Math.sin(i), 0, 30 * Math.cos(i)); late.enemies.push({ id: i + 1, kind: 'heavy', alive: true, aimY: 1.75, root }); });
    const worn = weaponModules.filter(mod => mod.userData.slot), shots = new Set();
    assert.equal(worn.length, SLOT_IDS.length, id);
    for (let i = 0; i < 240; i++) {
      const cold = worn.map(mod => mod.userData.fireCd);
      field.queue.drain(field.clock += 1 / 30);
      step({ ...parts, ...game, ...vectors, THREE: T }, 1 / 30, new Map());
      worn.forEach((mod, k) => { if (mod.userData.fireCd > cold[k]) shots.add(mod.userData.slot.id); });
    }
    if (!projectiles.length && !flameStreams.length || shots.size < SLOT_IDS.length) silent.push(`${id}: ${[...shots]}`);
  }
  assert.deepEqual(silent, []);
});
