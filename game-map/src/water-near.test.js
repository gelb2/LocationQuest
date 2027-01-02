// 정본: design/UI-CANON.md#소리와-진동
import assert from 'node:assert/strict';
import test from 'node:test';
import { watchWater, waterNear } from './explore/places/water.js';
import { hanRiver } from './mapped/water-level.js';

/** 북쪽(z < -100)은 한강, 동쪽(x > 500)은 개천이다. */
const wet = (x, z) => z < -100 ? { sourceId: hanRiver } : x > 500 ? { sourceId: 'streams/water/1' } : undefined;

test('가까운 물이 한강인지 개천인지, 없는지 가린다', () => {
  assert.equal(waterNear(wet, 0, 0), 'river');
  assert.equal(waterNear(wet, 450, 300), 'stream');
  assert.equal(waterNear(wet, 0, 300), '');
  assert.equal(waterNear(wet, 450, -20), 'river', '둘 다 닿으면 한강이다');
});

test('120m 안에서 들리기 시작하고 160m까지 남는다', () => {
  assert.equal(waterNear(wet, 0, 40), '');
  assert.equal(waterNear(wet, 0, 40, 'river'), 'river');
  assert.equal(waterNear(wet, 0, 80, 'river'), '');
});

test('두 번 같은 값을 읽어야 적고, 바뀌지 않으면 쓰지 않는다', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let writes = 0, at = [0, 0], shown = true;
  const data = {}, host = { dataset: new Proxy(data, { set(target, key, value) { writes++; target[key] = value; return true; }, deleteProperty(target, key) { writes++; delete target[key]; return true; } }) };
  const stop = new AbortController();
  watchWater({ wet, looking: () => at, showing: () => shown, host, signal: stop.signal });
  t.mock.timers.tick(500);
  assert.equal(data.water, undefined, '한 번 읽고는 적지 않는다');
  t.mock.timers.tick(2000);
  assert.deepEqual([data.water, writes], ['river', 1]);
  at = [0, 300];
  t.mock.timers.tick(500);
  assert.equal(data.water, 'river');
  t.mock.timers.tick(500);
  assert.deepEqual([data.water, writes], [undefined, 2]);
  at = [0, 0];
  t.mock.timers.tick(1000);
  shown = false;
  t.mock.timers.tick(1500);
  assert.deepEqual([data.water, writes], [undefined, 4], '다른 지도를 보면 한 번 지운다');
  stop.abort();
});

test('물을 모르는 지도(2D)의 지켜보기는 다른 지도가 적은 값을 지우지 않는다', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const host = { dataset: { water: 'river' } }, stop = new AbortController();
  watchWater({ looking: () => [0, 0], showing: () => true, host, signal: stop.signal });
  t.mock.timers.tick(2000);
  stop.abort();
  assert.equal(host.dataset.water, 'river');
});
