// 정본: [정밀공습](../../design/BATTLE-CANON.md#정밀공습)
// AS-03 전용 소사 길: 기체·총구·예광탄·로켓·탄착선이 타격선 위에서 실제 좌표로 일치하고, 지붕을 넘고, 기본 시점에 보인다.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';

const { openPrecisionDraw } = await import('./battle/precision-draw.js');
const { makePrecision, pass } = await import('./battle/precision-strike.js');
const { flight, gone, riseAt, slopeAt, fastest } = await import('./battle/precision-flight.js');
const { apartFloors, roofAt, soffitAt } = await import('../../game-mode/src/enemies/floors.js');
const { across, along, band } = await import('./battle/precision-line.js');
const { as03Scale } = await import('./battle/as03-model.js');
const { view } = await import('./render/effect-view.js');
const { behind, orbit } = await import('./battle/camera-motion.js');

const nothing = () => {};
const close = (got, want, note = '', slack = 1e-6) => assert.ok(Math.abs(got - want) <= slack, `${note} ${got}, ${want}`);
const pod = 2.45 * as03Scale;
const slope = (x, z) => x * .02 - z * .015;
const turns = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4 + .1);
/** `turn` 방향의 타격선이 나오게 누른 자리 뒤에 둔 내 전차. */
const behindLine = turn => ({ x: -Math.sin(turn) * 80, z: -Math.cos(turn) * 80 });
const house = (x, z, h, half = 5) => ({ state: 'intact', baseY: 0, h, box: [x - half, z - half, x + half, z + half] });
const boxGap = ({ box: [w, n, e, s] }, x, z) => Math.hypot(Math.max(0, w - x, x - e), Math.max(0, n - z, z - s));

function play(t, { land = () => 0, houses = [], enemies = [], tank = { x: 0, z: -80 } } = {}) {
  const shots = [], rockets = [], bursts = [], impacts = [], calls = { near: 0, floor: 0 }, lists = new Set();
  const field = {
    ready: true, land,
    floor: (x, z) => { calls.floor++; return land(x, z); },
    near(x, z, reach, into) {
      calls.near++; lists.add(into);
      into.length = 0;
      for (const b of houses) if (boxGap(b, x, z) <= reach) into.push(b);
      return into;
    },
    gap: boxGap, height: (x, z) => land(x, z),
    // 길 찾기의 `floor` 호출 수만 세려고 여기서는 `land` 를 바로 읽는다.
    blocker(x, y, z) {
      if (y < land(x, z)) return 'ground';
      return houses.find(b => b.state === 'intact' && y >= b.baseY && y <= b.baseY + b.h && boxGap(b, x, z) === 0) ?? null;
    },
    puff: nothing, grain: nothing, spit: nothing,
    flame(x, y, z, way, long, width, time) {
      const row = { at: new T.Vector3(x, y, z), way: way.clone(), long };
      if (time === .07) shots.push(row); else if (time === pass.rockets.lead) rockets.push(row); else if (time === .1) bursts.push(row);
    },
  };
  const draw = openPrecisionDraw({ clock: () => 0 });
  const strike = makePrecision({
    field, enemies, tank, craft: draw.craft, damage: nothing, crumble: nothing, floors: { apartFloors, roofAt, soffitAt }, impact: at => impacts.push(at.clone()),
    sound: { near: nothing, guns: nothing, rocket: nothing, exit: nothing },
  });
  t.after(() => { strike.dispose(); draw.dispose(); });
  const [item] = strike.items;
  return { field, draw, strike, item, shots, rockets, bursts, impacts, calls, lists };
}
/** 공습 하나를 끝까지 돌리며 걸음마다 `each(나이)` 를 부른다. */
function fly(run, dt, each = nothing) {
  for (let age = dt; run.strike.counts().active; age += dt) { run.strike.step(dt); each(age); }
}
const forward = root => new T.Vector3(0, 0, 1).applyQuaternion(root.quaternion);

/** 기총 22발과 로켓 8발이 타격선과 같은 자리를 가리키는지 본다. */
function onTarget({ shots, rockets, bursts, impacts, item: { line, root } }) {
  assert.deepEqual([shots.length, bursts.length, rockets.length, impacts.length], [pass.guns.count, pass.guns.count, pass.rockets.count, pass.rockets.count]);
  shots.forEach((shot, i) => {
    close(across(line, shot.at.x, shot.at.z), 0, `총구 ${i}`);
    const end = shot.at.clone().addScaledVector(shot.way, shot.long / .8), hit = bursts[i].at;
    close(end.distanceTo(new T.Vector3(hit.x, hit.y - .1, hit.z)), 0, `예광탄 ${i}`);
    assert.ok(Math.abs(across(line, end.x, end.z)) <= 1.2 + 1e-6, '횡분산');
    close(along(line, end.x, end.z), (i / (pass.guns.count - 1) - .5) * band.long, `기총 줄 ${i}`);
  });
  rockets.forEach((rocket, i) => {
    close(across(line, rocket.at.x, rocket.at.z), i % 2 ? pod : -pod, `발사대 ${i}`);
    const end = rocket.at.clone().addScaledVector(rocket.way, rocket.long / .7);
    close(end.distanceTo(impacts[i]), 0, `로켓 ${i}`);
    close(across(line, impacts[i].x, impacts[i].z), 0, `탄착 ${i}`);
    close(along(line, impacts[i].x, impacts[i].z), ((i + 1) / pass.rockets.count - .5) * band.long, `로켓 줄 ${i}`);
  });
  assert.equal(root.visible, false);
}

test('길은 두 끝에서 높고 가운데가 낮으며, 사격은 내려오는 구간에서 끝난다', () => {
  const at = time => flight.start + flight.speed * time;
  assert.deepEqual([riseAt(0), riseAt(10), riseAt(flight.pull), riseAt(flight.start), riseAt(flight.end)], [0, 0, 0, flight.enter, flight.climb]);
  assert.ok(at(pass.guns.from) < at(pass.rockets.from + (pass.rockets.count - 1) * pass.rockets.gap) && at(pass.rockets.from + (pass.rockets.count - 1) * pass.rockets.gap) < 0);
  for (let p = flight.start + .5; p < flight.end; p += 1.7) {
    close(slopeAt(p), (riseAt(p + 1e-4) - riseAt(p - 1e-4)) / 2e-4, `기울기 ${p}`, 1e-4);
    assert.ok(flight.speed * Math.hypot(1, slopeAt(p)) <= fastest + 1e-9);
  }
});

test('모든 방향과 걸음 간격에서 기체는 타격선 바로 위를 접선 방향으로 난다', t => {
  for (const turn of turns) for (const dt of [1 / 120, 1 / 60, .13]) {
    const run = play(t, { land: slope, tank: behindLine(turn) }), { item } = run;
    assert.ok(run.strike.run({ x: 0, z: 0 }));
    const { line, root } = item;
    let steps = 0;
    fly(run, dt, () => {
      if (!root.visible) return;
      const p = along(line, root.position.x, root.position.z), s = slopeAt(p);
      close(across(line, root.position.x, root.position.z), 0, '옆으로 벗어남');
      close(root.position.y, item.base + riseAt(p), '높이');
      close(forward(root).distanceTo(new T.Vector3(line.dx, s, line.dz).normalize()), 0, '기수');
      if (p <= flight.pull) close(root.rotation.z, 0, '사격 중 기울기');
      steps++;
    });
    assert.ok(steps >= gone / dt - 2);
  }
});

test('총구·예광탄·로켓·탄착점이 횡분산의 어느 값에서도 타격선과 일치한다', t => {
  for (const value of [0, .5, .999]) {
    t.mock.method(Math, 'random', () => value);
    for (const turn of turns) for (const dt of [1 / 60, .13, 9]) {
      const run = play(t, { land: slope, tank: behindLine(turn) });
      run.strike.run({ x: 0, z: 0 });
      fly(run, dt);
      onTarget(run);
      for (const { at } of run.bursts) close(across(run.item.line, at.x, at.z), (value - .5) * 2.4, '횡분산 값');
    }
  }
});

test('편대를 따라 선이 옮겨 가도 일치하고, 첫 발 뒤에는 선이 고정된다', t => {
  let seq = 0;
  const enemies = [-10, 0, 10].map(x => ({ id: ++seq, alive: true, hp: 180, aimY: 1.75, kind: 'heavy', root: { position: new T.Vector3(x, 0, 0) } }));
  const run = play(t, { enemies });
  run.strike.run({ x: 0, z: 0 });
  const { line } = run.item, start = { ...line };
  let fixed;
  fly(run, 1 / 60, age => {
    for (const e of enemies) { e.root.position.x += .02; e.root.position.z += .08; }
    if (age >= pass.guns.from + 1 / 60) {
      fixed ??= { ...line };
      assert.deepEqual(line, fixed);
    }
  });
  assert.ok(Math.hypot(fixed.x - start.x, fixed.z - start.z) > 5, '선이 따라가지 않았다');
  onTarget(run);
});

test('평지에서는 땅 위 14m까지 내려오고, 길 위의 지붕은 4m 넘게 떠서 지난다', t => {
  const lowest = run => {
    const { root, line } = run.item;
    let low = Infinity, over = Infinity;
    run.strike.run({ x: 0, z: 0 });
    fly(run, 1 / 120, () => {
      if (!root.visible) return;
      low = Math.min(low, root.position.y);
      if (Math.abs(along(line, root.position.x, root.position.z)) <= 5) over = Math.min(over, root.position.y);
    });
    return { low, over, base: run.item.base };
  };
  const flat = lowest(play(t));
  close(flat.base, flight.low); close(flat.low, flight.low);
  assert.ok(lowest(play(t, { houses: [house(0, 0, 30)] })).over >= 30 + flight.over - 1e-6);
  // 날개가 닿지 않는 옆 건물은 고도를 올리지 않는다.
  close(lowest(play(t, { houses: [house(flight.wide + 5.5, 0, 60)] })).base, flight.low);
  assert.ok(lowest(play(t, { houses: [house(flight.wide + 4.5, 0, 60)] })).base > 50);
  // 부서진 건물은 넘지 않는다.
  close(lowest(play(t, { houses: [{ ...house(0, 0, 60), state: 'ruin' }] })).base, flight.low);
});

test('낮게 날 수 있는 쪽으로 들어오고, 비행 중의 둘레 건물 조회는 로켓마다 한 번이고 같은 배열을 쓴다', t => {
  const open = play(t), shut = play(t, { houses: [house(0, 40, 60)] });
  open.strike.run({ x: 0, z: 0 }); shut.strike.run({ x: 0, z: 0 });
  assert.deepEqual([open.item.line.dz, shut.item.line.dz], [1, -1]);
  assert.ok(shut.calls.near > 100 && shut.lists.size === 1);
  const before = { ...shut.calls };
  fly(shut, 1 / 60);
  assert.deepEqual(shut.calls, { near: before.near + pass.rockets.count, floor: before.floor });
  assert.equal(shut.lists.size, 1);
});

for (const [name, width, height] of [['맥', 1920, 1080], ['태블릿', 1366, 1024], ['휴대폰', 1440, 663]]) {
  test(name + ' 기본 시점에서 축소·회전 없이 실제 자리의 기체가 0.5초 넘게 보인다', t => {
    const run = play(t, { tank: { x: 0, z: 0 } }), { draw, strike, item: { root } } = run;
    const [{ model }] = draw.crafts, body = root.getObjectByName('AS-03 body');
    const camera = new T.PerspectiveCamera(44, width / height, .5, 9500), aim = new T.Vector3(2.2, 3.2, .2), seen = new T.Vector3();
    orbit(camera.position, aim, behind(0), .36, 34, () => 0);
    camera.lookAt(aim); view.look(camera, height);
    t.after(() => view.rest());
    assert.ok(strike.run({ x: 0, z: 28 }));
    let now = 0, longest = 0;
    fly(run, 1 / 60, () => {
      draw.arrange({ put: nothing }, camera);
      model.frame.getWorldPosition(seen);
      if (root.visible) {
        // 그림은 실제 자리에 있다. 남는 차이는 제자리의 위아래 흔들림(0.2m 이하)이다.
        assert.ok(seen.distanceTo(root.position) <= .2);
        assert.deepEqual([model.frame.scale.x, model.frame.quaternion.w], [1, 1]);
      }
      seen.project(camera);
      now = root.visible && !root.unseen && body.visible && Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1 && Math.abs(seen.z) < 1 ? now + 1 / 60 : 0;
      longest = Math.max(longest, now);
    });
    assert.ok(longest >= .5, String(longest));
  });
}

test('카메라가 동체 안에 들어온 걸음은 그리지 않는다', t => {
  const draw = openPrecisionDraw({ clock: () => 0 }), { root } = draw.craft();
  t.after(draw.dispose);
  const camera = new T.PerspectiveCamera(44, 1, .5, 9500), cards = { put: nothing };
  camera.updateMatrixWorld();
  root.visible = true; root.position.set(0, 0, 0); root.rotation.set(.3, 1, 0, 'YXZ');
  draw.arrange(cards, camera);
  assert.equal(root.unseen, true);
  root.position.set(0, 0, -60);
  draw.arrange(cards, camera);
  assert.equal(root.unseen, false);
});

test('정밀공습은 적 전투기의 모듈을 가져오지 않고 축소 투영이 남아 있지 않다', () => {
  const folder = new URL('./battle/', import.meta.url);
  for (const name of readdirSync(folder).filter(name => name.startsWith('precision-'))) {
    const source = readFileSync(new URL(name, folder), 'utf8');
    assert.doesNotMatch(source, /from '[^']*enemies\/|flyby|\.project\b|scale\.setScalar/, name);
  }
});
