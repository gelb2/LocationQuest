// 정본: [순항 미사일 살보](../../design/BATTLE-CANON.md#순항-미사일-살보)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture, Vector3 } from 'three';
import { openBreach, breachTally } from './battle/breach.js';
import { view } from './render/effect-view.js';
import { makeSalvo, strike } from './battle/salvo.js';
import { flameInside, spread } from './battle/salvo-art.js';
import { salvoGeometry } from './battle/salvo-model.js';

const spot = { x: 100, z: -20 };
let seq = 0;
function foe(x, kind = 'heavy', more = {}) {
  return { id: ++seq, root: { position: new Vector3(spot.x + x, 3, spot.z) }, alive: true, hp: 220, radius: 3, kind, ...more };
}
/** 상자 건물. 바닥은 3m 다. */
function tower(x0, z0, x1, z1, h = 200, more = {}) {
  return { box: [x0, z0, x1, z1], baseY: 3, h, state: 'intact', ...more };
}
function play(t, enemies = [], fail = false, world = {}) {
  const hit = [], amounts = [], bursts = [], voices = [], said = [], crumbled = [], searched = new Set();
  const buildings = world.buildings ?? [], floor = world.floor ?? (() => 3);
  const gap = (b, x, z) => Math.hypot(Math.max(0, b.box[0] - x, x - b.box[2]), Math.max(0, b.box[1] - z, z - b.box[3]));
  const field = {
    ready: true, blame: 'escortDeploy', stats: { breachUsed: breachTally(), breachKills: breachTally() },
    land: floor, floor, ready2: () => true, gap,
    near(x, z, reach, into) {
      searched.add(into);
      into.length = 0;
      for (const b of buildings) if (gap(b, x, z) <= reach) into.push(b);
      return into;
    },
    blocker(x, y, z, skip, ground) {
      if (y < ground(x, z)) return 'ground';
      return buildings.find(b => gap(b, x, z) === 0 && y >= b.baseY && y <= b.baseY + b.h) ?? null;
    },
  };
  const breach = openBreach({ field, strike: name => said.push(name) });
  const salvo = makeSalvo({
    field, enemies, tank: { x: 40, z: 12 }, paint: new Texture(),
    light: { day: { value: 1 }, noise: { value: null }, sun: { value: new Vector3(0,1,0) } },
    launch: () => voices.push('start'), burst: () => voices.push('burst'),
    impact: (at, scale, silent) => { bursts.push([at.x, at.y, at.z]); if (!silent) voices.push('impact'); },
    crumble(b, amount, at, push) {
      assert.equal(field.blame, 'cruiseSalvo');
      crumbled.push({ b, amount, at: at.clone(), spot: at, push, length: push.length() });
    },
    damage(e, amount) {
      if (fail) throw new Error('적 처리 오류');
      assert.equal(field.blame, 'cruiseSalvo');
      hit.push(e);
      amounts.push(amount);
      e.hp = Math.max(0, e.hp - amount);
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
  /** 첫 칸의 여덟 발이 나타난 자리. */
  function starts() {
    const [flames] = salvo.meshes;
    view.rehearse(true); flames.intersectsFrustum(); view.rehearse(false);
    const origin = flames.geometry.getAttribute('origin');
    return Array.from({ length: 8 }, (_, i) => new Vector3(origin.getX(i), origin.getY(i), origin.getZ(i)));
  }
  return { field, hit, amounts, bursts, voices, said, salvo, breach, fire, crumbled, searched, starts };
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

test('세 대에 여덟 발을 나누면 앞의 세 발이 격파하고, 같은 모형으로 다시 등장한 적과 전투에서 빠진 적을 구별한다', t => {
  const enemies = [foe(-1), foe(3), foe(5, 'light')];
  const { breach, fire, salvo, hit, bursts, field } = play(t, enemies);
  breach.damage(500);
  assert.ok(fire());
  salvo.update(5);
  assert.equal(bursts.length, 8);
  assert.equal(hit.length, 3);
  assert.deepEqual(enemies.map(e => hit.filter(h => e === h).length), [1, 1, 1]);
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
  // 노즐은 그 자리의 빠르기만큼 뒤에 있어, 불꽃의 꼬리가 x=-11 에 드는 때는 조금 이르다.
  assert.equal(sees(-1, 0, 0, -11, .7), true);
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

test('한 발의 피해는 남은 체력이나 발 수와 상관없이 260 이다', t => {
  for (const [hp, hits] of [[180, 1], [255, 1], [600, 3]]) {
    const enemy = foe(0, 'heavy', { hp });
    const { fire, breach, salvo, amounts, bursts } = play(t, [enemy]);
    breach.damage(500);
    assert.ok(fire());
    salvo.update(5);
    assert.deepEqual(amounts, Array(hits).fill(strike.damage), `체력 ${hp}`);
    assert.equal(strike.damage, 260);
    assert.equal(bursts.length, 8);
  }
});

test('우리 전차에서 280m 안의 적만 고르고, 없으면 게이지를 쓰지 않는다', t => {
  const enemy = foe(0);
  const { fire, breach, salvo } = play(t, [enemy]);
  breach.damage(500);
  const gauge = breach.gauge;
  enemy.root.position.set(40 + 281, 3, 12);
  assert.equal(salvo.available(), false);
  assert.equal(fire(), false);
  assert.equal(breach.gauge, gauge);
  enemy.root.position.x = 40 + 279;
  assert.equal(salvo.available(), true);
  assert.ok(fire());
});

const aim = new Vector3(spot.x, 4, spot.z);
const across = from => Math.hypot(from.x - aim.x, from.z - aim.z);
function launched(t, world, dt = .8) {
  const enemy = foe(0), game = play(t, [enemy], false, world);
  game.breach.damage(500);
  assert.ok(game.fire());
  game.salvo.update(dt);
  return { ...game, enemy };
}

test('표적에서 150m 밖, 220m 위의 허공에서 나타나고, 그 자리에 탑이 있으면 다른 방향을 쓴다', t => {
  const clear = launched(t).starts();
  for (const from of clear) {
    assert.ok(Math.abs(across(from) - strike.out) < 1e-3);
    assert.ok(Math.abs(from.y - aim.y - strike.up) < 1e-3);
  }
  const [x, z] = [clear[0].x, clear[0].z], block = tower(x - 5, z - 5, x + 5, z + 5, 400);
  const moved = launched(t, { buildings: [block] }).starts();
  assert.ok(moved[0].distanceTo(clear[0]) > 20);
  for (const from of moved) {
    assert.ok(Math.hypot(Math.max(0, block.box[0] - from.x, from.x - block.box[2]), Math.max(0, block.box[1] - from.z, from.z - block.box[3])) >= 12);
    assert.ok(Math.abs(from.y - aim.y - strike.up) < 1e-3);
  }
});

test('시작점이 모두 막히면 둘레의 가장 높은 지붕 위에서 나타난다', t => {
  const ring = Array.from({ length: 180 }, (_, i) => {
    const x = aim.x + 150 * Math.cos(i * Math.PI / 90), z = aim.z + 150 * Math.sin(i * Math.PI / 90);
    return tower(x - 3, z - 3, x + 3, z + 3, 300);
  });
  for (const from of launched(t, { buildings: ring }).starts()) assert.ok(from.y >= 3 + 300 + 12 - 1e-3, `${from.y}`);
});

const walls = more => [
  tower(aim.x - 18, aim.z - 18, aim.x + 18, aim.z - 12, 200, more), tower(aim.x - 18, aim.z + 12, aim.x + 18, aim.z + 18, 200, more),
  tower(aim.x - 18, aim.z - 12, aim.x - 12, aim.z + 12, 200, more), tower(aim.x + 12, aim.z - 12, aim.x + 18, aim.z + 12, 200, more),
];

test('벽에 막힌 미사일은 벽에서 터져 건물에만 320 을 주고, 긴 장에도 빠져나가지 않는다', t => {
  for (const dt of [1 / 60, .5]) {
    const { enemy, salvo, crumbled, amounts, bursts, searched } = launched(t, { buildings: walls() }, dt);
    for (let age = dt; age < 6; age += dt) salvo.update(dt);
    assert.deepEqual(amounts, []);
    assert.equal(enemy.hp, 220);
    assert.equal(crumbled.length, 8);
    assert.equal(bursts.length, 8);
    for (const { b, amount, at, length } of crumbled) {
      assert.equal(amount, strike.building);
      assert.ok(Math.hypot(at.x - aim.x, at.z - aim.z) >= 12 - .1);
      assert.ok(Math.abs(length - 1) < 1e-6);
      assert.ok(at.y >= b.baseY && at.y <= b.baseY + b.h);
    }
    // 걸음마다 새 물체를 만들지 않는다. 자리, 방향, 건물 목록은 한 벌을 돌려쓴다.
    assert.equal(new Set(crumbled.map(c => c.spot)).size, 1);
    assert.equal(new Set(crumbled.map(c => c.push)).size, 1);
    assert.equal(searched.size, 1);
    assert.equal(salvo.counts().active, 0);
  }
});

test('언덕과 무너지지 않는 구조물은 미사일을 막고 아무것도 다치지 않는다', t => {
  const ridge = (x, z) => { const d = Math.hypot(x - aim.x, z - aim.z); return d > 20 && d < 40 ? 150 : 3; };
  for (const world of [{ floor: ridge }, { buildings: walls({ lasting: true }) }]) {
    const { enemy, salvo, crumbled, amounts, bursts } = launched(t, world);
    salvo.update(5);
    assert.deepEqual([amounts, crumbled, enemy.hp, bursts.length], [[], [], 220, 8]);
  }
});

test('표적 바로 뒤의 낮은 벽은 명중을 가로채지 않는다', t => {
  const low = [
    tower(aim.x - 3, aim.z - 3, aim.x + 3, aim.z - 1, 4.5), tower(aim.x - 3, aim.z + 1, aim.x + 3, aim.z + 3, 4.5),
    tower(aim.x - 3, aim.z - 1, aim.x - 1, aim.z + 1, 4.5), tower(aim.x + 1, aim.z - 1, aim.x + 3, aim.z + 1, 4.5),
  ];
  // 여덟 발이 모두 살아 있는 표적에 닿도록 체력을 넉넉히 준다.
  const enemy = foe(0, 'heavy', { hp: 10000 }), { fire, breach, salvo, crumbled, amounts } = play(t, [enemy], false, { buildings: low });
  breach.damage(500);
  assert.ok(fire());
  salvo.update(5);
  assert.deepEqual([crumbled, amounts], [[], Array(8).fill(260)]);
});

test('막혔던 칸을 다시 써도 앞선 벽의 명중 불꽃이 다시 그려지지 않는다', t => {
  const buildings = walls(), enemy = foe(0), { fire, breach, salvo } = play(t, [enemy], false, { buildings });
  // 네 칸을 모두 벽에 막히게 해, 다음 발동이 어느 칸을 받아도 앞선 불꽃의 줄을 다시 쓴다.
  for (let i = 0; i < 4; i++) { breach.damage(500); assert.ok(fire()); }
  for (let i = 0; i < 400; i++) salvo.update(1 / 60);
  assert.equal(salvo.counts().active, 0);
  buildings.length = 0;
  enemy.root.position.x += 60;
  breach.damage(500);
  assert.ok(fire());
  let drawn = 0;
  for (let frame = 0; frame < 400; frame++) {
    salvo.update(1 / 60);
    for (let slot = 0; slot < salvo.meshes.length; slot += 5) {
      const flames = salvo.meshes[slot];
      if (!flames.visible) continue;
      view.rehearse(true); flames.intersectsFrustum(); view.rehearse(false);
      const { origin, tip } = flames.geometry.attributes, age = flames.material.uniforms.age.value;
      for (let j = 8; j < flames.geometry.instanceCount; j++) {
        const time = age - origin.getW(j);
        if (tip.getW(j) <= .5 || time < 0 || time >= spread * 1.48) continue;
        drawn++;
        assert.ok(Math.hypot(origin.getX(j) - enemy.root.position.x, origin.getZ(j) - enemy.root.position.z) < 1, `${frame}번째 장, ${j}번 줄`);
      }
    }
  }
  assert.ok(drawn > 0);
});
