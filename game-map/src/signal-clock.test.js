// 정본: design/GRAPHICS-RENDERING-CANON.md#신호와-차량
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { amber, axisOf, cycle, green, red, settleAxes, signalAt } from './mapped/signal-clock.js';
import { signalOn, tickSignals } from './world-real/detail-range/look.js';
import { sceneOf, settingsOf } from '../tools/ads/real-shapes.mjs';

test('두 축은 한꺼번에 빨강이 아닌 때가 없고, 초록 26초·노랑 3초를 돈다', () => {
  const seen = [[0, 0, 0], [0, 0, 0]];
  for (let tenth = 0; tenth < cycle * 10; tenth++) {
    const lights = [signalAt(tenth / 10, 0), signalAt(tenth / 10, 1)];
    assert.ok(lights.includes(red), `${tenth / 10}초`);
    lights.forEach((light, axis) => seen[axis][light]++);
  }
  for (const counts of seen) assert.deepEqual([counts[green], counts[amber]], [260, 30]);
  assert.equal(signalAt(29.5, 0), red);
  assert.equal(signalAt(29.5, 1), red);
  assert.equal(signalAt(-1, 0), signalAt(cycle - 1, 0));
});

test('재질의 켜진 불은 시계를 따르고 축마다 하나다', () => {
  for (const seconds of [0, 27, 45, 57, 0]) {
    tickSignals(seconds);
    for (const axis of [0, 1]) {
      const light = signalAt(seconds, axis);
      assert.deepEqual(signalOn.value[axis].toArray(), [red, amber, green].map(each => Number(each === light)), `${seconds}초 축 ${axis}`);
    }
  }
});

const signal = (x, z, angle) => ({ point: [x, z], toRoad: [Math.sin(angle * Math.PI / 180), Math.cos(angle * Math.PI / 180)] });

test('45° 선 양쪽에 갈린 나란한 신호는 같은 축이 되고, 수직인 신호는 다른 축이다', () => {
  const rows = [signal(0, 0, 44), signal(10, 0, 47), signal(20, 0, 226), signal(12, 12, 134), { ...signal(0, 5, 10), role: 'subway_entrance' }];
  const out = settleAxes(rows), axes = out.slice(0, 4).map(row => axisOf(row.toRoad));
  assert.equal(new Set(axes.slice(0, 3)).size, 1);
  assert.notEqual(axes[3], axes[0]);
  assert.equal(out[4], rows[4], '역 입구는 그대로다');
  assert.equal(settleAxes(out), out, '두 번 맞춰도 같다');
  assert.deepEqual(rows[0], signal(0, 0, 44), '받은 행은 고치지 않는다');
});

test('을지로 조각에는 축이 갈린 나란한 신호가 남지 않는다', () => {
  const root = new URL('../public/cities/seoul', import.meta.url).pathname, index = JSON.parse(readFileSync(root + '/tiles/index.json', 'utf8'));
  const rows = settleAxes(sceneOf(root, index, settingsOf(root), '-12_-1').street.signals).filter(row => !row.role);
  assert.ok(rows.length > 10);
  const unit = ({ toRoad: [x, z] }) => { const length = Math.hypot(x, z); return [x / length, z / length]; };
  for (const [i, a] of rows.entries()) for (const b of rows.slice(i + 1)) {
    const [ax, az] = unit(a), [bx, bz] = unit(b);
    if (Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]) <= 45 && Math.abs(ax * bx + az * bz) > .95) assert.equal(axisOf(a.toRoad), axisOf(b.toRoad), `${a.point} ${b.point}`);
  }
});
