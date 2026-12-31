import test from 'node:test';
import { strict as assert } from 'node:assert';
import { Vector3 } from 'three';
import { loadGame } from './battle-game.fixture.mjs';

test('전용 효과가 가득 차면 오래된 꼬리 연기, 꼬리 불꽃 순으로만 양보한다', async t => {
  const { game, done, closeEnemySession } = await loadGame('?battle&seed=7&debug');
  t.after(closeEnemySession);
  done();
  const { prepareBattleEffects, spawnSprite, vfxParticles, effectPoolCounts } = game;
  t.after(prepareBattleEffects());
  const basic = { pos: new Vector3(), vel: new Vector3(), color: 0xffffff, size0: 1, size1: .5, life: 1 };
  const add = options => {
    spawnSprite({ ...basic, ...options });
    return vfxParticles.at(-1);
  };
  const other = add({});
  const first = add({ rocket: true });
  const flame = add({ rocketTrail: true });
  const smoke = add({ rocketTrail: true, useCloud: true });
  const newerSmoke = add({ rocketTrail: true, useCloud: true });
  for (let i = 4; i < 360; i++) add({ rocket: true });
  const counts = () => effectPoolCounts().rocketSprites;
  assert.equal(counts().active, 360);
  assert.equal(counts().free, 0);
  add({ rocketTrail: true });
  assert.equal(counts().acquire, 360);
  for (const old of [smoke, newerSmoke, flame]) {
    assert.ok(add({ rocket: true }) === old);
    assert.equal(counts().overflow, 0);
    assert.equal(counts().active, 360);
    assert.ok(vfxParticles[0] === other && vfxParticles[1] === first);
  }
  // 꼬리가 전혀 없으면 실제 초과를 기록하고 기존 순서대로 가장 오래된 칸을 돌려쓴다.
  assert.ok(add({ rocket: true }) === first);
  assert.equal(counts().overflow, 1);
  assert.equal(effectPoolCounts().sprites.active, 1);
  assert.ok(vfxParticles[0] === other);
});
