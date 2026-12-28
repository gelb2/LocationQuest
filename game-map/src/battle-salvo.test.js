// 정본: [순항 미사일 살보](../../design/BATTLE-CANON.md#순항-미사일-살보)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture, Vector3 } from 'three';
import { openBreach, breachTally } from './battle/breach.js';
import { view } from './battle/effect-view.js';
import { makeSalvo } from './battle/salvo.js';
import { flameInside, spread } from './battle/salvo-art.js';
import { salvoGeometry } from './battle/salvo-model.js';

const spot = { x: 100, z: -20 };
let seq = 0;
function foe(x, kind = 'heavy', more = {}) {
  return { id: ++seq, root: { position: new Vector3(spot.x + x, 3, spot.z) }, alive: true, hp: 220, kind, ...more };
}
function play(t, enemies = [], fail = false) {
  const hit = [], bursts = [], voices = [], said = [];
  const field = {
    ready: true, blame: 'escortDeploy', stats: { breachUsed: breachTally(), breachKills: breachTally() },
    land: () => 3, ready2: () => true,
  };
  const breach = openBreach({ field, strike: name => said.push(name) });
  const salvo = makeSalvo({
    field, enemies, tank: { x: 40, z: 12 }, paint: new Texture(),
    light: { day: { value: 1 }, noise: { value: null }, sun: { value: new Vector3(0,1,0) } },
    launch: () => voices.push('start'), burst: () => voices.push('burst'),
    impact: (at, scale, silent) => { bursts.push([at.x, at.y, at.z]); if (!silent) voices.push('impact'); },
    damage(e, amount) {
      if (fail) throw new Error('적 처리 오류');
      assert.equal(field.blame, 'cruiseSalvo');
      hit.push(e);
      e.hp -= amount;
      if (e.hp <= 0) { e.alive = false; breach.kill(e); }
    },
  });
  breach.install('cruiseSalvo', salvo);
  function fire() {
    const count = field.stats.breachUsed.cruiseSalvo;
    breach.press(2);
    assert.equal(breach.aiming, -1);
    return field.stats.breachUsed.cruiseSalvo > count;
  }
  t.after(() => salvo.dispose());
  return { field, hit, bursts, voices, said, salvo, breach, fire };
}

test('3번 키를 한 번 누르면 25%를 쓴다. 게이지가 모자라거나 적이 없으면 발동하지 않는다', t => {
  const enemies = [foe(9)];
  const { field, breach, fire, said, salvo } = play(t, enemies);
  breach.scan(); breach.scan();
  assert.equal(fire(), false);
  for (let i = 0; i < 5; i++) breach.kill(foe(0));
  assert.equal(breach.gauge, 25);
  for (let i = 0; i < 180; i++) { breach.step(); salvo.update(1 / 60); }
  assert.equal(salvo.counts().acquire, 0);
  field.ready = false;
  assert.equal(fire(), false);
  field.ready = true;
  enemies.length = 0;
  enemies.push(foe(0, 'air'), foe(1, 'heavy', { alive: false }), foe(2, 'light', { escort: true }));
  assert.equal(fire(), false);
  assert.equal(breach.gauge, 25);
  assert.deepEqual(said, []);
  enemies.push(foe(10));
  assert.equal(fire(), true);
  assert.equal(breach.gauge, 0);
  assert.equal(breach.aiming, -1);
  assert.equal(breach.fire(spot), false);
  assert.deepEqual(said, ['cruiseSalvo']);
  assert.equal(field.stats.breachUsed.cruiseSalvo, 1);
});

test('서로 멀리 떨어진 적 여덟 대가 움직여도 여덟 발이 각각 맞고, 근처 다른 유닛에는 피해를 주지 않는다', t => {
  const targets = Array.from({ length: 8 }, (_, i) => foe((i - 4) * 45, i < 4 ? 'heavy' : 'light'));
  const others = [foe(1, 'air'), foe(2, 'air', { isJet: true }), foe(3, 'heavy', { escort: true }), foe(1, 'light')];
  const { field, hit, bursts, voices, salvo, breach, fire } = play(t, [...targets, ...others]);
  for (let i = 0; i < 10; i++) breach.scan();
  assert.ok(fire());
  assert.equal(breach.gauge, 75);
  salvo.update(.1);
  assert.equal(hit.length, 0);
  for (const target of targets) target.root.position.z += 18;
  salvo.update(.5);
  // 줄기마다의 끝은 그리기 직전에 보일 것만 메시에 담는다. 준비 그림에서는 고르지 않고 모두 담는다.
  const [flames] = salvo.meshes, tips = flames.geometry.getAttribute('tip');
  view.rehearse(true); flames.intersectsFrustum(); view.rehearse(false);
  assert.equal(tips.getZ(0), spot.z + 18);
  for (let i = 0; i < 300; i++) salvo.update(1 / 60);
  assert.equal(bursts.length, 8);
  assert.deepEqual(bursts, targets.map(e => [e.root.position.x, 4, spot.z + 18]));
  assert.deepEqual(voices, ['start', 'burst']);
  assert.deepEqual(hit, targets);
  assert.ok(others.every(e => e.hp === 220));
  assert.equal(field.blame, 'escortDeploy');
  assert.equal(field.stats.breachKills.cruiseSalvo, targets.length);
  assert.equal(field.stats.breachKills.escortDeploy, 0);
  assert.equal(salvo.counts().active, 0);
});

test('세 대에 여덟 발을 나누고 같은 모형으로 다시 등장한 적과 전투에서 빠진 적을 구별한다', t => {
  const enemies = [foe(-1), foe(3), foe(5, 'light')];
  const { breach, fire, salvo, hit, bursts, field } = play(t, enemies);
  breach.damage(500);
  assert.ok(fire());
  salvo.update(5);
  assert.equal(bursts.length, 8);
  assert.equal(hit.length, 8);
  assert.deepEqual(enemies.map(e => hit.filter(h => e === h).length), [3, 3, 2]);
  assert.equal(field.stats.breachKills.cruiseSalvo, 3);
  for (const e of enemies) { e.alive = true; e.hp = 220; e.id = ++seq; }
  assert.ok(fire());
  enemies[0].id = ++seq;
  const withdrawn = enemies.pop();
  salvo.update(5);
  assert.equal(enemies[0].hp, 220);
  assert.equal(withdrawn.hp, 220);
  assert.equal(enemies[1].hp, 0);
  assert.equal(field.stats.breachKills.cruiseSalvo, 4);
});

test('풀 네 칸이 가득 차면 먼저 쓴 칸만 돌린다. 멈춤·정리 뒤 효과와 피해가 남지 않는다', t => {
  const enemy = foe(3);
  const { salvo, fire, breach, bursts } = play(t, [enemy]);
  const meshes = salvo.meshes.slice(), geometry = meshes.map(mesh => mesh.geometry), material = meshes.map(mesh => mesh.material);
  // 한 칸에 불꽃과 연기, 모형의 세 단계다.
  assert.equal(meshes.length, 20);
  salvo.warm(true);
  assert.ok(meshes.every(m => m.visible));
  salvo.warm(false);
  assert.ok(meshes.every(m => !m.visible));
  for (let i = 0; i < 4; i++) { breach.damage(500); assert.ok(fire()); }
  assert.equal(salvo.counts().overflow, 0);
  assert.equal(salvo.counts().active, 4);
  salvo.update(0); assert.equal(bursts.length, 0);
  assert.ok(fire());
  assert.equal(salvo.counts().overflow, 1);
  assert.equal(salvo.counts().active, 4);
  salvo.clear();
  const stopped = bursts.length;
  salvo.update(9);
  assert.equal(bursts.length, stopped);
  for (let i = 0; i < 128; i++) { enemy.alive = true; enemy.hp = 220; enemy.id = ++seq; breach.damage(500); assert.ok(fire()); salvo.update(6); }
  assert.equal(bursts.length, stopped + 128 * 8);
  assert.equal(salvo.counts().active, 0);
  assert.equal(salvo.counts().release, salvo.counts().acquire);
  for (let i = 0; i < meshes.length; i++) {
    assert.equal(salvo.meshes[i], meshes[i]);
    assert.equal(meshes[i].visible, false);
    assert.equal(meshes[i].geometry, geometry[i]);
    assert.equal(meshes[i].material, material[i]);
  }
});

test('격파 처리에서 예외가 나도 다른 스킬의 집계가 섞이지 않는다', t => {
  const { field, fire, salvo, breach } = play(t, [foe(0)], true);
  breach.damage(500);
  assert.ok(fire());
  assert.throws(() => salvo.update(4), /적 처리 오류/);
  assert.equal(field.blame, 'escortDeploy');
});

test('불꽃 띠의 네모가 걸쳐도 모든 마디가 한 면 밖이면 그리지 않는다', () => {
  const edge = Math.SQRT1_2, box = [-14, -2, -14, 14, 13, 14];
  const origin = { array: new Float32Array([-12, 0, -12, 0]) };
  const tip = { array: new Float32Array([12, 0, 12, 0]) };
  const sides = new Float64Array(24);
  const sees = (x, y, z, d, age) => {
    sides.set([x, y, z, d], 20);
    return flameInside(sides, null, origin, tip, 0, age, box);
  };
  // x와 z가 함께 커지는 띠다. 네모의 모서리는 오른쪽 위로 튀어나오지만 띠의 폭은 거기까지 닿지 않는다.
  assert.equal(sees(edge, 0, -edge, -8.29, .8), false);
  assert.equal(sees(edge, 0, -edge, -1, .8), true);
  assert.equal(sees(1, 0, 0, 20, .8), true);
  // 띠의 끝 x=-12가 x≤-11에 들어온다. x≤-13.5에는 반폭과 여유를 더해도 닿지 않는다.
  assert.equal(sees(-1, 0, 0, -11, .8), true);
  assert.equal(sees(-1, 0, 0, -13.5, .8), false);
  tip.array[3] = 1;
  assert.equal(sees(edge, 0, -edge, -8.29, .74 * spread), false);
  assert.equal(sees(edge, 0, -edge, -.5, .74 * spread), true);
  // 양 끝은 모두 낮아도 솟은 가운데가 면에 닿으면 보낸다.
  assert.equal(sees(0, 1, 0, -10, .74 * spread), true);
  assert.equal(sees(0, 1, 0, -12, .74 * spread), false);
});

test('살보의 모형은 삼각형이 모두 바깥을 향하고 색 좌표가 그림 안에 있다', t => {
  const model = salvoGeometry();
  t.after(() => model.dispose());
  const { position, normal, uv } = model.attributes;
  assert.equal(position.count, 764 * 3);
  assert.equal(normal.count, position.count);
  assert.equal(uv.count, position.count);
  assert.ok(uv.array.every(n => n >= 0 && n <= 1));
  const a = new Vector3(), ab = new Vector3(), ac = new Vector3(), n = new Vector3();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    ab.fromBufferAttribute(position, i + 1).sub(a);
    ac.fromBufferAttribute(position, i + 2).sub(a);
    ab.cross(ac);
    for (let j = i; j < i + 3; j++) {
      n.fromBufferAttribute(normal, j);
      assert.ok(ab.dot(n) > 0, '삼각형 ' + i / 3);
    }
  }
});

test('네 칸의 여덟 발은 모형과 그림을 공유하고 작전이 끝나면 그림을 한 번만 지운다', t => {
  const { salvo, fire, breach, voices } = play(t, [foe(1)]);
  const [, ...sources] = salvo.meshes.slice(0, 4), paint = sources[0].material.uniforms.paint.value;
  for (let i = 0; i < salvo.meshes.length; i += 5) {
    const [ribbon, ...rest] = salvo.meshes.slice(i, i + 5), smoke = rest.pop();
    assert.equal(smoke.geometry.attributes.position, salvo.meshes[4].geometry.attributes.position);
    assert.equal(smoke.material.uniforms.age, ribbon.material.uniforms.age);
    for (const [tier, body] of rest.entries()) {
      assert.equal(body.geometry.instanceCount, 8);
      assert.equal(body.material.uniforms.paint.value, paint);
      for (const a of ['position', 'normal', 'uv']) assert.equal(body.geometry.attributes[a], sources[tier].geometry.attributes[a]);
      assert.equal(body.material.uniforms.age, ribbon.material.uniforms.age);
    }
  }
  let freed = 0;
  paint.addEventListener('dispose', () => freed++);
  breach.damage(500);
  assert.ok(fire());
  salvo.update(.75); salvo.update(0);
  assert.deepEqual(voices, ['start']);
  salvo.update(.25);
  assert.deepEqual(voices, ['start', 'burst']);
  salvo.dispose(); salvo.dispose(); salvo.update(5);
  assert.equal(freed, 1);
  assert.equal(fire(), false);
  assert.deepEqual(voices, ['start', 'burst']);
});
