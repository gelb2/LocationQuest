import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { loadGame } from './battle-game.fixture.mjs';

test('입자가 한 장에 여러 개 사라져도 갱신·반납·재사용 순서와 난수가 같다', async t => {
  const { game, mode, done, closeEnemySession } = await loadGame('?battle&seed=7&debug');
  const { stepSprites } = await mode('effects/particles.js');
  done();
  t.after(closeEnemySession);
  const log = [], layer = {
    create: () => ({ position: new Vector3(), scale: new Vector3(), material: { rotation: 0 } }),
    add() {}, start() {}, stop: sp => log.push(['stop', sp.order]), remove() {},
  };
  const { prepareBattleEffects, spawnSprite, vfxParticles, effectPoolCounts } = game;
  t.after(prepareBattleEffects(layer));
  const pos = new Vector3(0, 2, 3), vel = new Vector3(6, 1, -2);
  function add(order, life, drag = .96, delay = 0, useCloud = false) {
    spawnSprite({ pos, vel, color: 0xffffff, size0: 1, size1: .5, life, drag, delay, useCloud });
    const p = vfxParticles.at(-1);
    p.sp.order = order;
    return p;
  }
  const a = add(0, .01), b = add(1, 1), c = add(2, .01), d = add(3, 1, .9, .5), e = add(4, 1), f = add(5, .01);
  for (const { sp } of [b, d, e]) {
    const opacity = sp.material.opacity;
    Object.defineProperty(sp.material, 'opacity', { configurable: true, get: () => opacity, set: () => log.push(['step', sp.order]) });
  }
  const pow = Math.pow, dt = 1 / 60;
  const powers = [];
  t.mock.method(Math, 'pow', (drag, time) => { powers.push([drag, time]); return pow(drag, time); });
  const rng = t.mock.method(Math, 'random', () => .75);
  stepSprites(dt);
  assert.deepEqual(log, [['stop', 5], ['step', 4], ['stop', 2], ['step', 1], ['stop', 0]]);
  assert.deepEqual(vfxParticles.map(p => p.sp.order), [1, 3, 4]);
  assert.deepEqual(powers, [[.96, 1]]);
  for (const p of [b, e]) {
    const expected = vel.clone().multiplyScalar(pow(p.drag, dt * 60));
    assert.deepEqual(p.vel.toArray(), expected.toArray());
    assert.deepEqual(p.sp.position.toArray(), pos.clone().addScaledVector(expected, dt).toArray());
  }
  assert.equal(d.age, 0);
  assert.equal(rng.mock.callCount(), 0);
  assert.equal(effectPoolCounts().sprites.release, 3);
  assert.equal(add(6, 1, .96, 0, true), a);
  assert.equal(add(7, 1, .96, 0, true), c);
  assert.equal(add(8, 1, .96, 0, true), f);
  assert.equal(rng.mock.callCount(), 3);
  assert.deepEqual(vfxParticles.map(p => p.sp.order), [1, 3, 4, 6, 7, 8]);
});
