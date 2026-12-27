import assert from 'node:assert/strict';
import { test } from 'node:test';
import { solve } from './cheat/parts/fit.js';
import { cutLap, events, lapFaults, lapSeconds, legs, phaseNames, viewAt } from './cheat/parts/route.js';

test('한 바퀴의 줌은 9~185m, 각은 .08~1.4를 끊김 없이 지나고 한 번 돈다', () => {
  let was = viewAt(0), near = Infinity, far = 0, low = Infinity, high = 0;
  for (let t = 0; t <= lapSeconds; t += 1 / 60) {
    const now = viewAt(t);
    assert.ok(Math.abs(Math.log(now.dist / was.dist)) < .05 && Math.abs(now.pitch - was.pitch) < .03 && now.turn - was.turn < .06, '튐 ' + t);
    near = Math.min(near, now.dist); far = Math.max(far, now.dist); low = Math.min(low, now.pitch); high = Math.max(high, now.pitch);
    was = now;
  }
  assert.deepEqual([near, far, low, high].map(n => +n.toFixed(1)), [9, 185, .1, 1.4]);
  assert.equal(viewAt(lapSeconds).turn, Math.PI * 2);
  assert.deepEqual(phaseNames, ['줌 미는 중', '멀리', '줌 당기는 중', '가까이', '도는 중', '메뉴를 연 중']);
  assert.deepEqual(events.map(([at]) => at), events.map(([at]) => at).toSorted((a, b) => a - b));
  // 메뉴는 메뉴 구간 안에서만 여닫는다.
  const [from, to] = [legs.at(-2)[1], lapSeconds];
  assert.ok(events.filter(([, name]) => /Open$|Shut$/.test(name)).every(([at]) => at > from && at < to));
});
test('하나라도 빠진 바퀴는 까닭을 적고 버린다', () => {
  const done = { metres: 90, near: 9, far: 183, turned: 358, main: 6, guns: { a: 0, b: 3 }, skills: ['cruiseSalvo', 'iffSpoof'], fell: 2, menus: ['a', 'b', 'c', 'd'], meter: true };
  assert.deepEqual(lapFaults(done), []);
  for (const [key, value] of Object.entries({ metres: 3, near: 40, far: 90, turned: 100, main: 0, guns: { a: 0 }, skills: [], fell: 1, menus: ['a'], meter: false })) assert.equal(lapFaults({ ...done, [key]: value }).length, 1, key);
  assert.deepEqual(lapFaults({ ...done, menus: [], meter: false }, { hud: true }), []);
});
test('장을 초에 맞춰 나누고, 긴 한 장이 덮은 칸에도 그 장의 값을 넣는다', () => {
  const marks = [], gaps = [], busies = [];
  // 10ms 씩 가다가 5초부터 7초까지 한 장이 걸린다.
  for (let t = 0; t < lapSeconds;) { const long = t >= 5 && t < 5.01, gap = long ? 2000 : 10; marks.push([t, gaps.length]); gaps.push(gap); busies.push(long ? 7 : 1); t = +(t + gap / 1000).toFixed(3); }
  const taken = { gaps: Float64Array.from(gaps), busies: Float64Array.from(busies), works: Float64Array.from(busies, n => n + 3), calls: new Uint32Array(gaps.length).fill(5), triangles: new Uint32Array(gaps.length).fill(9), size: gaps.length }, { whole, phases, bins } = cutLap(taken, marks);
  assert.equal(bins.length, lapSeconds * 2);
  assert.deepEqual([phases.멀리.mean > 10, phases['줌 당기는 중'].mean > 10, phases.가까이.mean, whole.calls, whole.triangles], [true, true, 10, 5, 9]);
  assert.equal(bins[11], 2000);
});
test('바퀴마다 다른 잔해의 수를 식에 넣으면 항목의 몫과 갈린다', () => {
  const spans = Array.from({ length: 24 }, (_, i) => { const off = i % 3 === 1 ? ['a'] : [], wrecks = 80 + (i * 37 + i % 3 * 20) % 60; return { kind: off.length ? 'one' : 'base', off, at: i * 16, frames: 400, mean: 40 + .1 * wrecks - (off.length ? 3 : 0), wrecks, foes: 20 }; });
  const { parts, beside } = solve(spans, ['a'], 'mean', [], false, ['wrecks', 'foes']);
  assert.ok(Math.abs(parts.a.value - 3) < 1e-6 && Math.abs(beside.wrecks.value - .1) < 1e-6);
  assert.deepEqual(Object.keys(beside), ['wrecks'], '늘 같은 수는 식에 넣지 않는다');
});
