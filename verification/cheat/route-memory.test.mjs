import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectRoad, judgeMemory, routeMemory, watchRoad } from './route-memory.mjs';

test('게임 시각만 흐를 때 현재 조각·18m 앞 조각·잔해를 보존한 자리와 실제 관찰 시각을 남긴다', async t => {
  const held = { id: '-16_8' }, current = { id: '-8_2', state: 'built' };
  const tiles = new Map([held, current].map(tile => [tile.id, tile]));
  const tank = { x: 3782.244, z: -1436.095 };
  const at = (_x, z) => z > -1436.094 ? '-8_3' : '-8_2';
  const battle = { view: { tank }, world: { frame: { at } }, field: {
    travelYaw: () => 0, navigation: { planning: false, holding: false, remaining: 7603 }, driven: () => false,
    ready2: (x, z) => tiles.has(at(x, z)), keepRuins: t => t === held, tiles,
  } };
  const road = watchRoad();
  const inspect = t.mock.fn(() => inspectRoad(battle));
  const rows = [];
  for (const clock of [1, 20, 21, 35, 141, 145]) {
    const row = { ...tank, clock };
    if (clock === 145) row.x += 3;
    await road(row, inspect);
    rows.push(row);
  }
  assert.equal(inspect.mock.callCount(), 2);
  assert.deepEqual(rows.map(r => r.road?.clock), [undefined, undefined, 21, 21, 141, undefined]);
  assert.deepEqual(rows[2].road.kept, ['-16_8']);
  assert.deepEqual(rows[2].road.here, { id: '-8_2', ready: true, state: 'built' });
  assert.deepEqual(rows[2].road.ahead, { id: '-8_3', ready: false, state: null });
  assert.equal(rows[4].road.since, 1);
});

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

const drive = web => web.map((mib, i) => ({ game: { driven: i * 900 }, pids: [{ role: 'web', footprintBytes: mib * 2 ** 20 }, { role: 'gpu', footprintBytes: 9e9 }] }));

test('주행 중 계속 늘어나는 페이지 메모리를 실패로 적고 오르내리는 메모리는 통과시킨다', () => {
  const steady = judgeMemory(drive(Array.from({ length: 40 }, (_, i) => 2600 + i % 5 * 200)));
  assert.deepEqual(steady.problems, []);
  // 2026-12-22 WebKit 짧은 길 기록과 같은 기울기
  const grown = judgeMemory(drive(Array.from({ length: 44 }, (_, i) => 2921 + i * 140)));
  assert.equal(grown.peakMiB, 8941);
  assert.equal(grown.problems.length, 2);
});

test('출발 전 표본은 빼고, 측정하지 못한 주행을 통과로 적지 않는다', () => {
  const loading = Array.from({ length: 30 }, () => ({ game: null, pids: [{ role: 'web', footprintBytes: 9e9 }] }));
  assert.equal(judgeMemory([...loading, ...drive([2, 2, 2])]).problems.length, 1);
  assert.deepEqual(judgeMemory([...loading, ...drive(Array(12).fill(2800))]).problems, []);
});

test('도중에 켜졌다 꺼진 다른 검사의 페이지는 세지 않고, 페이지가 다시 열린 주행은 모두 센다', () => {
  const page = (pid, mib) => ({ role: 'web', pid, footprintBytes: mib * 2 ** 20 });
  const beside = Array.from({ length: 20 }, (_, i) => ({ game: { driven: 1 + i }, pids: [page(1, 2000), ...(i > 5 && i < 12 ? [page(2, 6000)] : [])] }));
  assert.deepEqual(judgeMemory(beside).problems, []);
  assert.equal(judgeMemory(beside).peakMiB, 2000);
  const reopened = Array.from({ length: 20 }, (_, i) => ({ game: { driven: 1 + i }, pids: [i < 10 ? page(1, 6000) : page(2, 2000)] }));
  assert.equal(judgeMemory(reopened).peakMiB, 6000);
});
