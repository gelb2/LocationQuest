// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 웨이브 모의가 게임처럼 적 객체를 다시 쓰고, 다시 나온 적이 걸리는 것을 잡는지 본다.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const file = fileURLToPath(new URL('./route-waves-sim.mjs', import.meta.url)), run = promisify(execFile);
const stand = async (...more) => JSON.parse((await run(process.execPath, ['--max-old-space-size=1536', file, '--stand=-301,1375', '--until=300', '--seed=7', '--limit=600', ...more])).stdout);

test('한곳에 서서 300초를 버티는 동안 다시 나온 적이 10초 넘게 서지 않고, 옛 길을 남기면 걸린 시간을 잡는다', async () => {
  const [now, kept] = await Promise.all([stand(), stand('--keep=1')]);
  for (const each of [now, kept]) {
    assert.ok(each.rows[0].seconds >= 300, each.rows[0].seconds + '초에서 멈춤');
    assert.ok(each.reused > 20, '다시 쓴 적 ' + each.reused);
  }
  // 앞차가 막으면 6초를 기다렸다가 비켜선다. 그보다 오래 선 적이 없어야 한다.
  assert.ok(now.jam.longest < 10 && now.jam.seconds < 20, JSON.stringify(now.jam));
  assert.equal(now.stats.stuck, 0);
  assert.ok(kept.jam.seconds > 60, JSON.stringify(kept.jam));
});

test('도로에서 떨어진 건물 사이로 몰고 들어가 300초를 버텨도 적이 전차까지 와서 웨이브가 넘어간다', async () => {
  const { wave, rows: [{ ground }], jam } = JSON.parse((await run(process.execPath, ['--max-old-space-size=1536', file, '--stand=-3040,1950', '--drive=1', '--until=300', '--seed=7', '--limit=600'])).stdout);
  assert.ok(wave >= 6 && ground.killed > 50, `웨이브 ${wave}, 지상 격파 ${ground.killed}`);
  assert.ok(jam.longest < 15, JSON.stringify(jam));
});
