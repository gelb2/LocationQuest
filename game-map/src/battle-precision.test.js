// 정본: [수동 전술 지정 타격](../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 정밀공습: 직선 고르기, 전용 저고도 소사 길, 한 번씩만 맞는 피해, 퇴장음 한 번, 소모와 취소, 멈춤과 정리.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Object3D, Vector3 } from 'three';
import { breachTally, openBreach, strikes } from './battle/breach.js';
import { jetPath, jetPose, pulloutOver } from '../../game-mode/src/enemies/jet-path.js';
import { band, inBand, linePicker } from './battle/precision-line.js';
import { gone, lastHit, makePrecision, pass } from './battle/precision-strike.js';

let seq = 0;
const foe = (x, z, kind = 'heavy', more = {}) => ({ id: ++seq, root: { position: new Vector3(x, 0, z) }, alive: true, hp: 180, maxHp: 180, aimY: 1.75, kind, ...more });
const tap = { x: 0, y: 0, z: 0 }, tank = { x: 0, z: -80 };
const choose = (enemies, point = tap, from = tank) => { const line = {}; return { count: linePicker()(point, enemies, from, line), line }; };
const close = (got, want, note, slack = 1e-6) => assert.ok(Math.abs(got - want) <= slack, `${note ?? ''} ${got}, ${want}`);
const dice = seed => () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;

test('폭은 전차 한 대, 길이는 4m씩 띄운 네 대다', () => {
  assert.deepEqual([band.width, band.long], [7, 40]);
  const line = { x: 0, z: 0, dx: 1, dz: 0 };
  assert.deepEqual([[20, 0], [20.1, 0], [0, 3.5], [0, 3.6], [-20, -3.5]].map(([x, z]) => inBand(line, x, z)), [true, false, true, false, true]);
});

test('가로, 세로, 대각선으로 선 편대를 그 줄대로 담는다', () => {
  for (const turn of [0, Math.PI / 2, .7, 2.4]) {
    const dx = Math.cos(turn), dz = Math.sin(turn), row = [-16.5, -5.5, 5.5, 16.5].map(s => foe(dx * s, dz * s));
    const { count, line } = choose([...row, foe(-dz * 20, dx * 20), foe(dz * 20, -dx * 20)]);
    assert.equal(count, 4, String(turn));
    close(Math.abs(line.dx * dx + line.dz * dz), 1);
    close(line.x, 0); close(line.z, 0);
  }
});

test('가까운 두 대보다 조금 떨어진 네 대를 고른다', () => {
  const near = [foe(2, 0), foe(-2, 0)], row = [0, 9, 18, 27].map(s => foe(-13 + s, 25));
  const { count, line } = choose([...near, ...row]);
  assert.equal(count, 4);
  close(line.z, 25);
  assert.ok(row.every(({ root: { position } }) => inBand(line, position.x, position.z)));
});

test('지그재그로 선 적도 폭 안에 함께 드는 방향을 찾는다', () => {
  // 두 적을 잇는 방향만 보면 놓치는 배치까지, 0.25도씩 돌려 훑은 답보다 적게 담지 않는다.
  for (let seed = 1; seed <= 25; seed++) {
    const random = dice(seed), enemies = Array.from({ length: 7 }, () => foe((random() - .5) * 60, (random() - .5) * 60));
    const { count } = choose(enemies), seen = enemies.map(e => e.root.position).filter(({ x, z }) => Math.hypot(x, z) <= band.reach);
    let most = 0;
    for (let turn = 0; turn < 720; turn++) {
      const dx = Math.cos(turn * Math.PI / 720), dz = Math.sin(turn * Math.PI / 720), at = seen.map(({ x, z }) => [x * dx + z * dz, z * dx - x * dz]);
      for (const [, side] of at) for (const [start] of at) most = Math.max(most, at.filter(([s, t]) => t >= side && t <= side + band.width && s >= start && s <= start + band.long).length);
    }
    assert.ok(count >= most, `${seed}: ${count} < ${most}`);
  }
});

test('같은 수면 누른 자리에 가까운 직선이고, 적 목록의 차례를 바꿔도 답이 같다', () => {
  const left = [foe(-30, 0), foe(-30, 10)], right = [foe(20, 0), foe(20, 10)];
  assert.ok(choose([...left, ...right]).line.x > 0);
  const random = dice(9), enemies = Array.from({ length: 14 }, (_, i) => foe((random() - .5) * 70, (random() - .5) * 70, i % 3 ? 'heavy' : 'light')), first = choose(enemies);
  for (let n = 0; n < 30; n++) {
    const mixed = enemies.map(e => [random(), e]).sort(([a], [b]) => a - b).map(([, e]) => e);
    assert.deepEqual(choose(mixed), first);
  }
  // 좌우가 같은 거리여도 하나로 정해진다.
  const even = [foe(-15, 0), foe(-15, 9), foe(15, 0), foe(15, 9)], one = choose(even);
  assert.deepEqual(choose(even.toReversed()), one);
});

test('전차를 다른 차량보다 먼저 세고 공중의 적, 호위전차, 부서진 적은 세지 않는다', () => {
  const lights = [0, 8, 16].map(z => foe(-25, z, 'light')), heavies = [foe(25, 0), foe(25, 8)];
  assert.ok(choose([...lights, ...heavies]).line.x > 20);
  assert.equal(choose(lights).count, 3);
  const others = [foe(0, 0, 'air'), foe(1, 0, 'air', { isJet: true }), foe(2, 0, 'heavy', { escort: true }), foe(3, 0, 'heavy', { alive: false }), foe(band.reach + 1, 0)];
  assert.equal(choose(others).count, 0);
});

test('빈 곳은 누른 자리를 지나고, 한 대뿐이면 누른 자리와 그 적을 함께 지난다', () => {
  const empty = choose([], { x: 12, z: 30 }, { x: 12, z: 0 });
  assert.deepEqual([empty.count, empty.line], [0, { x: 12, z: 30, dx: 0, dz: 1 }]);
  const same = choose([], tap, tap).line;
  close(Math.hypot(same.dx, same.dz), 1);
  const { count, line } = choose([foe(6, 8)]);
  assert.equal(count, 1);
  assert.ok(inBand(line, 6, 8) && inBand(line, 0, 0));
  assert.equal(choose([foe(0, 0)]).count, 1);
});

test('강하와 상승은 적 전투기의 식과 값이 같다', () => {
  const clamp = value => Math.max(0, Math.min(1, value)), out = {};
  for (let p = -245; p <= 255; p += 1.3) for (const side of [-1, 1]) {
    jetPose(p, 40, side, out);
    const dive = p < -12, t = clamp(dive ? (-12 - p) / 233 : (p + 12) / 240);
    close(out.y, dive ? 40 + 104 * t ** 1.35 : 40 + 135 * t ** 1.48);
    close(out.pitch, dive ? .44 * t ** .35 : -.64 * Math.min(1, t * 2.6));
    close(out.bank, dive ? 0 : side * .42 * Math.sin(Math.min(1, t * 1.8) * Math.PI));
    assert.equal(out.phase, !dive ? 'pullup' : p > -145 ? 'dive' : 'approach');
  }
  assert.deepEqual(jetPath, { start: -245, end: 255, speed: 72 });
  assert.deepEqual([pulloutOver(0, -Infinity), pulloutOver(20, -Infinity), pulloutOver(0, 60)], [31, 49, 68]);
});

test('적 전투기도 길과 높이를 같은 모듈에서 읽는다', () => {
  const source = readFileSync(new URL('../../game-mode/src/enemies/jets.js', import.meta.url), 'utf8');
  assert.match(source, /import \{ jetPath, jetPose, pulloutOver \} from '\.\/jet-path\.js';/);
  assert.match(source, /jetPose\(p, e\.jetPulloutAlt, e\.jetBankDir, _pose\)/);
  assert.doesNotMatch(source, /1\.35\)|1\.48\)/, '식의 사본이 남아 있다');
});

function play(enemies = [], { houses = [], land = () => 0, fail = false } = {}) {
  const hits = [], blasts = [], heard = [], drawn = [], loops = [];
  const field = {
    ready: true, blame: 'escortDeploy', stats: { breachUsed: breachTally(), breachKills: breachTally() }, land,
    near: (x, z) => houses.filter(({ at }) => Math.hypot(at[0] - x, at[1] - z) < 20), gap: ({ at }, x, z) => Math.hypot(at[0] - x, at[1] - z),
    puff: (...args) => drawn.push(args), flame: (...args) => drawn.push(args), grain: (...args) => drawn.push(args), spit: (...args) => drawn.push(args),
  };
  const breach = openBreach({ field }), index = strikes.findIndex(({ name }) => name === 'precisionStrike'), firing = [];
  let time = 0;
  const strike = makePrecision({
    field, enemies, tank,
    craft: i => ({ root: new Object3D(), mounts: { gun: new Vector3(0, -.7, 8), leftPod: new Vector3(4, -1, 0), rightPod: new Vector3(-4, -1, 0) }, fire(on) { firing[i] = on; } }),
    damage(e, amount) {
      hits.push({ e, amount, blame: field.blame });
      if (fail) throw new Error('적 처리 오류');
      e.hp -= amount;
      if (e.hp <= 0) { e.alive = false; breach.kill(e); }
    },
    impact: (at, scale, silent) => blasts.push({ x: at.x, z: at.z, silent, time }),
    sound: {
      near(state) { if (!state.over && !state.loop) loops.push(state.loop = { stopped: 0, stop() { this.stopped++; } }); },
      guns: () => heard.push('guns'), rocket: () => heard.push('rocket'), exit: () => heard.push('exit'),
    },
  });
  breach.install('precisionStrike', { radius: strike.radius, available: strike.available, run: strike.run });
  const go = (seconds, dt = 1 / 60) => { for (let left = seconds; left > 1e-9; left -= dt) { time += Math.min(dt, left); strike.step(Math.min(dt, left)); breach.step(); } };
  const fire = (point = tap) => { breach.press(index); return breach.fire(point); };
  const count = name => heard.filter(each => each === name).length;
  return { field, breach, index, strike, hits, blasts, heard, drawn, loops, firing, go, fire, count };
}
const fill = (breach, value) => { breach.start(true); breach.damage(value / .2); };

test('조준은 게이지를 쓰지 않고, 지면을 고르면 15%를 한 번 쓴다', () => {
  const run = play([foe(0, 0)]), { breach, index, strike } = run;
  fill(breach, 14);
  breach.press(index);
  assert.equal(breach.aiming, -1, '14%로 조준했다');
  fill(breach, 40);
  breach.press(index); breach.press(index);
  assert.deepEqual([breach.aiming, Math.round(breach.gauge)], [-1, 40], '같은 단추로 취소');
  breach.press(index); assert.equal(breach.cancel(), true);
  assert.equal(breach.fire(tap), false);
  assert.equal(strike.counts().acquire, 0);
  assert.ok(run.fire());
  assert.equal(breach.fire(tap), false, '한 번 고른 자리에 두 번 나갔다');
  close(breach.gauge, 25);
  assert.equal(run.field.stats.breachUsed.precisionStrike, 1);
});

test('잘못된 자리, 준비되지 않은 전투, 가득 찬 풀에서는 게이지를 쓰지 않는다', () => {
  const run = play(), { breach, strike, field } = run;
  fill(breach, 100);
  for (const point of [undefined, null, { x: NaN, z: 0 }, { x: 0, z: Infinity }]) {
    breach.press(run.index);
    assert.equal(breach.aiming, run.index);
    assert.equal(breach.fire(point), false);
    assert.equal(strike.counts().acquire, 0);
    close(breach.gauge, 100);
  }
  field.ready = false; assert.equal(run.fire(), false); field.ready = true;
  close(breach.gauge, 100);
  for (let i = 0; i < pass.slots; i++) assert.ok(run.fire());
  assert.equal(strike.available(), false);
  assert.equal(run.fire(), false);
  close(breach.gauge, 100 - 15 * pass.slots);
  run.go(gone + .1);
  assert.deepEqual([strike.counts().active, strike.available(), run.count('exit')], [0, true, pass.slots]);
});

test('직선 안의 적은 한 번씩만 맞고 밖의 적은 맞지 않으며, 격파는 정밀공습의 몫으로 센다', () => {
  for (const dt of [1 / 120, 1 / 60, .13, 1.7]) {
    const row = [-15, -5, 5, 15].map(x => foe(x, 0)), out = [foe(0, 9), foe(30, 0), foe(4, 1, 'air'), foe(-4, 1, 'heavy', { escort: true })];
    const run = play([...row, ...out]);
    fill(run.breach, 15);
    assert.ok(run.fire());
    run.go(gone + .1, dt);
    assert.deepEqual(new Set(run.hits.map(({ e }) => e)), new Set(row), String(dt));
    assert.equal(run.hits.length, row.length);
    assert.ok(run.hits.every(({ amount, blame }) => amount === 180 && blame === 'precisionStrike'));
    assert.deepEqual([run.field.stats.breachKills.precisionStrike, run.field.stats.breachKills.escortDeploy, run.field.blame], [4, 0, 'escortDeploy']);
    assert.ok(out.every(e => e.hp === 180));
    assert.equal(run.blasts.length, pass.rockets.count);
  }
});

test('한 번에 부서지지 않은 적도 같은 공습에 두 번 맞지 않는다', () => {
  const tough = foe(-18, 0), run = play([tough, foe(0, 0)]);
  run.strike.run(tap);
  const { id } = tough;
  Object.defineProperty(tough, 'hp', { get: () => 500, set() {} });
  run.go(gone);
  assert.equal(run.hits.filter(({ e }) => e.id === id).length, 1);
});

test('로켓은 직선을 한쪽 끝에서 반대쪽 끝까지 차례로 긁고 마지막 한 발에도 소리가 난다', () => {
  const run = play([foe(-10, 0), foe(10, 0)]);
  run.strike.run(tap); run.go(gone);
  const [{ x: first }] = run.blasts, { x: last, silent } = run.blasts.at(-1), side = Math.sign(last - first);
  close(Math.abs(last), band.long / 2); assert.equal(silent, false);
  for (let i = 1; i < run.blasts.length; i++) assert.ok((run.blasts[i].x - run.blasts[i - 1].x) * side > 0);
  assert.ok(run.blasts.every(({ z }) => Math.abs(z) < 1e-6));
  assert.deepEqual([run.count('guns'), run.count('rocket')], [1, pass.rockets.count]);
});

test('퇴장음은 마지막 로켓이 닿은 걸음에 정확히 한 번 난다', () => {
  for (const enemies of [[], [foe(0, 0)]]) for (const dt of [1 / 60, .25, 9]) {
    const run = play(enemies.map(e => ({ ...e, alive: true, hp: 180 })));
    run.strike.run(tap);
    if (dt < 1) { run.go(lastHit - .02, 1 / 120); assert.deepEqual([run.count('exit'), run.blasts.length], [0, pass.rockets.count - 1]); run.go(.04, .04); assert.deepEqual([run.count('exit'), run.blasts.length], [1, pass.rockets.count]); }
    run.go(gone + 1, dt);
    assert.equal(run.count('exit'), 1);
    assert.ok(run.loops.every(({ stopped }) => stopped === 1), '접근음이 남았다');
    assert.ok(!run.firing[0]);
  }
});

test('마지막 피해에서 오류가 나도 퇴장음은 한 번이고 다른 타격의 집계를 되돌린다', () => {
  const run = play([foe(20, 0), foe(-19.9, 0)], { fail: true });
  run.strike.run(tap);
  for (let i = 0; i < 600; i++) try { run.strike.step(1 / 60); } catch (error) { assert.match(error.message, /적 처리 오류/); }
  assert.deepEqual([run.count('exit'), run.field.blame, run.hits.length], [1, 'escortDeploy', 2]);
});

test('멈춘 동안에는 나아가지 않고, 정리하면 남은 피해와 퇴장음까지 거둔다', () => {
  const enemy = foe(0, 0), run = play([enemy]), { strike } = run;
  strike.run(tap); run.go(1);
  const [{ root }] = strike.items, { x, y, z } = root.position;
  for (let i = 0; i < 300; i++) strike.step(0);
  assert.deepEqual([root.position.x, root.position.y, root.position.z, run.blasts.length], [x, y, z, 0]);
  run.go(1.2);
  strike.clear();
  const before = run.blasts.length;
  assert.deepEqual([root.visible, strike.counts().active], [false, 0]);
  assert.ok(run.loops.every(({ stopped }) => stopped === 1));
  run.go(gone);
  assert.deepEqual([run.blasts.length, run.count('exit')], [before, 0]);
  // 정리한 칸으로 다음 공습이 처음부터 다시 돈다.
  enemy.alive = true; enemy.hp = 180; enemy.id = ++seq; run.hits.length = 0;
  assert.ok(strike.run(tap)); run.go(gone);
  assert.deepEqual([run.hits.length, run.count('exit')], [1, 1]);
  strike.dispose();
  assert.equal(strike.run(tap), false);
});

test('되풀이해도 풀의 기체만 다시 쓴다', () => {
  const run = play([]), roots = run.strike.items.map(({ root }) => root);
  for (let i = 0; i < 40; i++) { assert.ok(run.strike.run({ x: i, z: 0 })); run.go(gone + .05, .05); }
  assert.deepEqual(run.strike.items.map(({ root }) => root), roots);
  const { acquire, release, overflow, active } = run.strike.counts();
  assert.deepEqual([acquire, release, overflow, active], [40, 40, 0, 0]);
  assert.equal(run.count('exit'), 40);
});

test('첫 발 전까지 편대가 움직이면 직선이 따라가고, 다시 나온 적은 따라가지 않는다', () => {
  const row = [-10, 0, 10].map(x => foe(x, 0)), run = play(row);
  run.strike.run(tap);
  for (let i = 0; i < 600; i++) { if (i < 110) for (const e of row) e.root.position.z += .1; run.strike.step(1 / 60); }
  assert.equal(run.hits.length, 3);
  assert.ok(run.blasts.every(({ z }) => Math.abs(z - 11) < .2));
  const again = foe(0, 0), next = play([again]);
  next.strike.run(tap); next.go(.5);
  again.id = ++seq; again.root.position.set(300, 0, 300);
  next.go(gone);
  assert.equal(next.hits.length, 0);
});

test('편대의 방향과 지붕의 높이에 따라 들어오고 나가는 자리가 달라진다', () => {
  const ends = (enemies, options) => {
    const run = play(enemies, options), [{ root }] = run.strike.items;
    run.strike.run(tap);
    const from = root.position.clone(), yaw = root.rotation.y;
    run.go(gone - .05);
    return { from, to: root.position.clone(), yaw };
  };
  const eastWest = [foe(-10, 0), foe(10, 0)], northSouth = [foe(0, -10), foe(0, 10)];
  const a = ends(eastWest), b = ends(northSouth);
  assert.ok(Math.abs(a.from.x) > 200 && Math.abs(a.from.z) < 1 && Math.abs(b.from.z) > 200 && Math.abs(b.from.x) < 1);
  assert.ok(a.from.x * a.to.x < 0 && b.from.z * b.to.z < 0, '들어온 쪽으로 되돌아갔다');
  // 내 전차(z -80) 뒤에서 들어와 앞으로 나간다. 그쪽 지붕이 높으면 반대로 들어온다.
  assert.ok(b.from.z < 0);
  const high = ends(northSouth, { houses: [{ at: [0, 40], state: 'intact', baseY: 0, h: 60 }] });
  assert.ok(high.from.z > 0);
  assert.ok(high.to.y > b.to.y, '지붕 위로 더 높이 지나야 한다');
  // 앞머리(+z)가 나아가는 쪽을 본다.
  close(Math.cos(b.yaw), 1); close(Math.cos(high.yaw), -1);
});
