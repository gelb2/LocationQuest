// 정본: [FPS 표시](../../design/BATTLE-CANON.md#fps-표시)
import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseMeter, meterChosen, openFrameMeter } from '../../game-mode/src/ui/frame-meter.js';
import { keepCounts, restoreCounts } from './shared/draw-counts.js';

function rig(autoReset = true) {
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  let writes = 0, resets = 0;
  const child = () => { let text = ''; return { get textContent() { return text; }, set textContent(value) { text = value; writes++; } }; };
  const rows = [], element = { hidden: true, appendChild: row => (rows.push(row), row), replaceChildren() {} };
  const info = { autoReset, render: { calls: 0, triangles: 0, points: 0, lines: 0 }, reset() { resets++; this.render.calls = this.render.triangles = 0; } };
  const flags = new Set(), body = { toggleAttribute: (name, on) => on ? flags.add(name) : flags.delete(name) };
  const page = Object.assign(new EventTarget(), { createElement: child });
  const meter = openFrameMeter({ renderer: { info, domElement: { width: 1440, height: 1040 } }, element, body, page, storage });
  const draw = (calls, triangles) => { info.render.calls += calls; info.render.triangles += triangles; };
  return { meter, info, element, rows, flags, page, storage, values, draw, get writes() { return writes; }, get resets() { return resets; } };
}
const texts = rows => rows.map(row => row.textContent);

test('처음에는 끔이고, 끈 동안에는 렌더러를 건드리지 않는다', () => {
  const at = rig();
  assert.equal(meterChosen(at.storage), false);
  at.meter.start();
  for (let now = 0; now < 2000; now += 16) { at.meter.begin(now); at.meter.end(); }
  assert.equal(at.info.autoReset, true);
  assert.equal(at.resets, 0);
  assert.equal(at.writes, 0);
  assert.equal(at.element.hidden, true);
});

test('켜면 한 장의 모든 그림을 더하고, 건카메라가 지운 수도 센다', () => {
  const at = rig();
  at.meter.start();
  chooseMeter(true, at.storage);
  assert.equal(at.info.autoReset, false);
  assert.equal(at.values.get('lq-battle-fps'), '1');
  assert.ok(at.flags.has('data-meter'));
  for (let now = 100; now <= 700; now += 20) {
    at.meter.begin(now);
    at.draw(100, 200000);           // 그림자·거울·본 화면
    const { calls, triangles } = at.info.render;
    at.draw(20, 30000);             // 건카메라
    restoreCounts(at.info, calls, triangles, 0, 0);
    assert.equal(at.info.render.calls, 100);
    at.meter.end();
  }
  assert.deepEqual(texts(at.rows), ['50 FPS', '20.0/20ms', '120·230K', '1440×1040']);
  chooseMeter(false, at.storage);
  assert.equal(at.info.autoReset, true);
  assert.equal(at.element.hidden, true);
});

test('멈춤·숨은 탭·그리지 않은 장 뒤의 첫 간격은 가장 긴 장이 아니다', () => {
  const at = rig();
  at.meter.start();
  chooseMeter(true, at.storage);
  let now = 0;
  const frame = gap => { now += gap; at.meter.begin(now); at.meter.end(); };
  for (let i = 0; i < 60; i++) frame(20);
  at.meter.pause(); frame(5000);
  at.page.dispatchEvent(new Event('visibilitychange')); frame(5000);
  at.meter.begin(now += 20); frame(5000);
  const written = at.writes;
  for (let i = 0; i < 40; i++) frame(20);
  assert.equal(at.rows[1].textContent, '20.0/20ms');
  assert.ok(at.writes - written <= 1, '같은 값은 다시 적지 않는다');
  chooseMeter(false, at.storage);
});

test('계측 도구가 먼저 끈 autoReset 은 끈 채로 돌려놓고, 전투를 나가면 원래 값이다', () => {
  const at = rig(false);
  at.meter.start();
  chooseMeter(true, at.storage);
  at.meter.stop();
  assert.equal(at.info.autoReset, false);
  const plain = rig();
  plain.meter.start();
  assert.equal(plain.info.autoReset, false);
  plain.meter.stop();
  assert.equal(plain.info.autoReset, true);
  chooseMeter(false, plain.storage);
});

test('측정 화면이 info 를 되돌리거나 준비 그림이 값을 되돌려도 센 수가 맞는다', () => {
  const at = rig(false);
  at.meter.start();
  chooseMeter(true, at.storage);
  for (let now = 100; now <= 700; now += 20) {
    at.meter.begin(now);
    at.draw(30, 40000);                                  // 그림자·거울
    keepCounts(at.info); at.info.reset();                // 측정 화면의 before()
    at.draw(70, 160000);                                 // 본 화면
    const { calls, triangles } = at.info.render;
    at.draw(500, 900000);                                // 준비 그림(unit-warm)은 값을 그대로 되돌린다
    at.info.render.calls = calls; at.info.render.triangles = triangles;
    at.meter.end();
  }
  assert.equal(at.rows[2].textContent, '100·200K');
  chooseMeter(false, at.storage);
});
