import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeMemory } from './route-memory.mjs';

test('멈춘 화면의 시각과 새 메모리 표본의 시각을 구분하고 표본 수집을 겹치지 않는다', async () => {
  let ms = 1000;
  const out = [], monitor = { async sample() { return { pids: [{ pid: 1, footprintBytes: 5 }] }; } };
  const watch = routeMemory(monitor, row => out.push(row), () => ms);
  watch.position({ frame: 1, tick: 9, memory: { textures: 15 }, trail: '생략' });
  ms += 4000;
  const first = watch.sample();
  assert.equal(first, watch.sample());
  ms += 300;
  watch.position({ frame: 2 });
  await first;
  ms += 8100;
  await watch.stop();
  assert.equal(out.length, 2);
  assert.deepEqual(out.map(row => [row.ms, row.game.ms, row.game.frame]), [[4000, 0, 1], [12400, 4300, 2]]);
  assert.equal(out[0].game.memory.textures, 15);
  assert.equal('trail' in out[0].game, false);
  assert.equal(out[1].pids[0].footprintBytes, 5);
});

test('모니터 오류와 검사 전 상태는 미측정으로 남기고 기록 실패는 알린다', async () => {
  const out = [], monitor = { async sample() { throw Error('ps'); } };
  const watch = routeMemory(monitor, row => out.push(row));
  watch.start();
  await watch.stop();
  assert.ok(out.length && out.every(row => row.pids === null && row.game === null));
  const failed = routeMemory(monitor, () => { throw Error('쓰기 실패'); });
  failed.start();
  await assert.rejects(failed.stop(), /쓰기 실패/);
});
