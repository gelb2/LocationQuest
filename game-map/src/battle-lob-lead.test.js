// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 박격포와 6연장 로켓은 날아가는 시간만큼 앞을 겨눈다. 겨눔·발사·탄도는 게임의 실제 함수를 부른다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done, closeEnemySession } = await loadGame('?battle&seed=7&debug');
test.after(closeEnemySession);
const { computeLeadAimPos } = await mode('enemies/combat.js');
const { LEADS, lobSeconds } = await mode('weapons/added-shots.js');
const { LOB, WEAPON_CATALOG } = await mode('weapons/catalog.js');
done();
const { field } = game;

/** 부포를 겨누는 줄을 side-guns.js 에서 그대로 꺼내 돌린다. */
const source = readFileSync(new URL('../../game-mode/src/weapons/side-guns.js', import.meta.url), 'utf8').match(/ {2}const lob = LOB\[id\][^]*?(?=\n {2}const localTgt)/)[0];
const aimOf = new Function('deps', 'id', 'origin', 'tgt', 'aimPoint', `const { LOB, lobSeconds, LEADS, WEAPON_CATALOG, computeLeadAimPos, getEnemyAimPos } = deps;\n${source}\nreturn aimPoint;`);
const deps = { LOB, lobSeconds, LEADS, WEAPON_CATALOG, computeLeadAimPos, getEnemyAimPos: game.getEnemyAimPos };

const muzzle = new T.Vector3(0, 6, 0);
/** `metres` 앞을 옆으로 `speed` 로 지나는 적. */
function moving(t, metres, speed) {
  const { ready, velocity } = field, root = new T.Object3D();
  root.position.set(0, 0, metres);
  Object.assign(field, { ready: true, velocity: (e, out) => out.set(speed, 0, 0) });
  t.after(() => Object.assign(field, { ready, velocity }));
  return { kind: 'heavy', alive: true, aimY: 1.75, root };
}

for (const id of ['mortar120', 'mlrs']) test(WEAPON_CATALOG[id].name + ': 탄이 닿는 순간 적이 있을 자리를 겨눈다', t => {
  for (const metres of [30, 40, 80, 120]) for (const speed of [2, 6, 9]) {
    const enemy = moving(t, metres, speed), aim = aimOf(deps, id, muzzle, enemy, new T.Vector3());
    const there = speed * lobSeconds(LOB[id], muzzle.distanceTo(aim));
    assert.ok(Math.abs(aim.x - there) < .5, `${metres}m ${speed}m/s: ${(there - aim.x).toFixed(1)}m 뒤를 겨눈다`);
  }
});

test('선 적은 그 자리를 겨눈다', t => {
  const aim = aimOf(deps, 'mortar120', muzzle, moving(t, 80, 0), new T.Vector3());
  assert.deepEqual(aim.toArray(), [0, 1.75, 80]);
});

/** 고치기 전의 계산. 곧게 쏘는 부포와 호위전차가 이 값을 쓴다. */
function before(origin, enemy, speed, velocity) {
  const at = new T.Vector3(enemy.root.position.x, enemy.root.position.y + enemy.aimY, enemy.root.position.z), clamp = v => Math.min(1.5, Math.max(0, v));
  const first = clamp(origin.distanceTo(at) / speed), t = clamp(origin.distanceTo(at.clone().addScaledVector(velocity, first)) / speed);
  return at.addScaledVector(velocity, t);
}
test('곧게 쏘는 부포와 호위전차의 겨눔은 그대로다', t => {
  for (const speed of [40, 78, 150, 420]) for (const metres of [20, 80, 160, 300]) {
    const enemy = moving(t, metres, 9), aim = computeLeadAimPos(muzzle, enemy, speed, new T.Vector3());
    assert.ok(aim.distanceTo(before(muzzle, enemy, speed, new T.Vector3(9, 0, 0))) < 1e-9, `${speed}m/s ${metres}m`);
  }
  for (const id of LEADS) {
    const enemy = moving(t, 70, 9);
    assert.ok(aimOf(deps, id, muzzle, enemy, new T.Vector3()).distanceTo(before(muzzle, enemy, WEAPON_CATALOG[id].muzzleSpeed, new T.Vector3(9, 0, 0))) < 1e-9, id);
  }
});
