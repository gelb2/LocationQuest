// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { canKeepTileInputs, canRetireFlight, dropEarly, farTasks, fetchTileInputs, flightSpare, openingRoads, roadDeadline, routeTiles, streamOrder, streamRequests, tileReach, trimLaunch, outOfReach } from './world-real/tile-stream.js';
import { loadBuildingSettings } from './mapped/building-settings.js';
import { tileFrame } from './mapped/tile-index.js';
import { hooks } from './battle/hooks.js';
import { drawRules } from './shared/draw-rules.js';

const frame = { size: 960, at: (x, z) => Math.floor(x / 960) + '_' + Math.floor(z / 960) };
const tile = (id, x, visible = false) => ({ id, offset: [x, 0], group: { visible }, flightWarmed: true });

function loading(id = '-19_4', slot = {}) {
  const item = { id, slot, controller: new AbortController(), packedLayers: new Map(), state: 'fetching' };
  slot.tile = item;
  return item;
}
const settings = { tileSettings: async () => ({}) };

test('조각이 원본을 받거나 읽으면 같은 입력을 이어 쓰고 조립 자료가 생기면 다시 짓는다', () => {
  const item = loading();
  assert.equal(canKeepTileInputs(item), true);
  item.state = 'reading';
  item.bytes = { terrain: [1] };
  assert.equal(canKeepTileInputs(item), true);
  item.data = { structures: {} };
  assert.equal(canKeepTileInputs(item), false);
});

test('파괴 기록을 적용할 때 실패·재시도·조립·초안 상태는 기존 입력을 넘기지 않는다', () => {
  for (const state of ['failed', 'building', 'built', 'gone']) {
    const item = Object.assign(loading(), { state });
    assert.equal(canKeepTileInputs(item), false, state);
  }
  for (const fields of [{ retryDelay: 500 }, { broken: true }, { backstage: [] }]) {
    const item = Object.assign(loading(), fields);
    assert.equal(canKeepTileInputs(item), false, Object.keys(fields)[0]);
  }
});

test('취소된 조각과 슬롯이 다른 세대에 넘어간 조각의 입력은 잇지 않는다', () => {
  const cancelled = loading();
  cancelled.controller.abort();
  assert.equal(canKeepTileInputs(cancelled), false);

  const old = loading();
  const current = loading(old.id, old.slot);
  assert.equal(canKeepTileInputs(old), false);
  assert.equal(canKeepTileInputs(current), true);
});

test('차도 전송 실패 후 대기하고 같은 슬롯에서 다시 받는다. 이전 압축 자료는 섞이지 않는다', async () => {
  const item = loading(), old = item.packedLayers, pause = Promise.withResolvers();
  const bytes = { street: new Uint8Array([1]) };
  let calls = 0;
  const request = fetchTileInputs(item, {
    layers: async current => {
      calls++;
      if (calls === 1) throw new TypeError('street');
      assert.equal(current, item);
      assert.equal(current.packedLayers.size, 0);
      return { bytes };
    },
    settings, wait: () => pause.promise,
  });
  await Promise.resolve();
  old.set('street', 'late');
  assert.equal(calls, 1);
  assert.equal(item.state, 'fetching');
  pause.resolve();
  assert.deepEqual(await request, { bytes, entries: {} });
  assert.equal(calls, 2);
});

test('미리 받은 조각에서 설정 요청이 두 번 실패해도 빈 설정으로 짓거나 차도를 다시 받지 않는다', async () => {
  const item = loading(), bytes = { street: [3] }, entries = { house: { v: 1 } };
  let calls = 0, waits = 0;
  const published = await loadBuildingSettings({ fetcher: async url => {
    if (url.endsWith('current.json')) return Response.json({ v: 1, tiles: { [item.id]: 'abc' } });
    if (++calls <= 2) return new Response(null, { status: 503 });
    return Response.json({ v: 1, tile: item.id, buildings: entries });
  } });
  const inputs = await fetchTileInputs(item, { first: Promise.resolve({ bytes }), layers: assert.fail, settings: published, wait: async () => { waits++; } });
  assert.deepEqual(inputs, { bytes, entries });
  assert.equal(calls, 3);
  assert.equal(waits, 1);
});

test('서울 목록 전송 실패와 키 누락은 완성으로 세지 않고 같은 슬롯에서 목록이 복구될 때 다시 읽는다', async t => {
  let now = 0, lists = 0, files = 0;
  t.mock.method(performance, 'now', () => now);
  const item = loading(), tiles = new Map([[item.id, item]]), entries = { house: { v: 1 } };
  const published = await loadBuildingSettings({ requiredTiles: { [item.id]: {} }, fetcher: async url => {
    if (url.endsWith('current.json')) {
      if (++lists <= 4) return new Response(null, { status: 404 });
      return Response.json({ v: 1, city: 'seoul', revision: lists, tiles: lists === 5 ? {} : { [item.id]: 'abc' } });
    }
    files++;
    return Response.json({ v: 1, tile: item.id, buildings: entries });
  } });
  let request;
  const load = current => {
    request = fetchTileInputs(current, { layers: async () => ({ bytes: { street: [1] } }), settings: published, wait: async () => {} });
  };
  load(item);
  await assert.rejects(request, /404/);
  assert.equal(item.state, 'failed');
  assert.equal(files, 0);
  now = item.retryAt;
  streamRequests(tiles, [item.id], 3, assert.fail, load, now);
  await assert.rejects(request, /-19_4/);
  assert.equal(item.state, 'failed');
  assert.equal(files, 0);
  now = item.retryAt;
  streamRequests(tiles, [item.id], 3, assert.fail, load, now);
  assert.deepEqual((await request).entries, entries);
  assert.equal(item.slot.tile, item);
  assert.equal(lists, 6);
  assert.equal(files, 1);
});

test('한 번에 요청할 수를 정하면 남은 조각은 다음 장에 요청한다', () => {
  const tiles = new Map(), opened = [];
  const open = id => { if (id === '막힌 곳') return false; opened.push(id); tiles.set(id, { state: 'fetching' }); return true; };
  const frame = () => streamRequests(tiles, ['막힌 곳', 'a', 'b', 'c', 'd'], 3, open, assert.fail, 0, 1);
  frame();
  assert.deepEqual(opened, ['a']);
  frame(); frame(); frame();
  assert.deepEqual(opened, ['a', 'b', 'c']);
});

test('슬롯을 반납하거나 대기 중 취소하면 재요청과 늦은 설정 적용을 막는다', async () => {
  for (const drop of [item => item.controller.abort(), item => loading(item.id, item.slot)]) {
    const item = loading();
    let calls = 0;
    const inputs = await fetchTileInputs(item, {
      layers: async () => { calls++; throw new TypeError('street'); },
      settings, wait: async () => drop(item),
    });
    assert.equal(inputs, undefined);
    assert.equal(calls, 1);
    const stale = loading();
    const late = await fetchTileInputs(stale, {
      layers: async () => ({ bytes: {} }),
      settings: { tileSettings: async () => { drop(stale); return { old: {} }; } },
      wait: assert.fail,
    });
    assert.equal(late, undefined);
  }
});

test('연속 실패한 경유 조각은 다시 필요할 때만 대기 후 새 요청과 합쳐 최대 세 조각까지 받는다', async () => {
  const item = loading(), tiles = new Map([[item.id, item]]);
  const options = { layers: async () => { throw new TypeError('street'); }, settings, wait: async () => {} };
  await assert.rejects(fetchTileInputs(item, options), /street/);
  assert.equal(item.state, 'failed');
  assert.equal(item.retryDelay, 500);
  const opened = [], retried = [];
  const open = id => { opened.push(id); tiles.set(id, loading(id)); return true; };
  const retry = current => { retried.push(current); current.state = 'fetching'; };
  const stream = (wanted, now = item.retryAt) => streamRequests(tiles, wanted, 3, open, retry, now);
  stream([item.id], item.retryAt - 1);
  stream(['a', 'b', 'c', 'd']);
  stream([item.id]);
  assert.deepEqual(retried, []);
  assert.deepEqual(opened, ['a', 'b', 'c']);
  tiles.get('a').state = 'built';
  stream([item.id, 'd']);
  stream([item.id, 'd']);
  assert.deepEqual(retried, [item]);
  assert.deepEqual(opened, ['a', 'b', 'c']);
  await assert.rejects(fetchTileInputs(item, options), /street/);
  assert.equal(item.retryDelay, 1000);
  item.controller.abort();
  stream([item.id, 'd']);
  assert.deepEqual(retried, [item]);
  assert.deepEqual(opened, ['a', 'b', 'c', 'd']);
});

test('미리 읽기부터 계속 끊겨도 대기 상한은 8초이고 전송 복구 후 한 번만 이어 받는다', async () => {
  const item = loading(), tiles = new Map([[item.id, item]]), bytes = { street: [1] };
  const failed = async () => { throw new TypeError('street'); };
  const options = { layers: failed, settings, wait: async () => {} };
  await assert.rejects(fetchTileInputs(item, { ...options, first: failed() }), /street/);
  let pending, retries = 0;
  const retry = current => { retries++; pending = fetchTileInputs(current, options); };
  for (const delay of [1000, 2000, 4000, 8000, 8000]) {
    streamRequests(tiles, [item.id], 3, assert.fail, retry, item.retryAt);
    await assert.rejects(pending, /street/);
    assert.equal(item.retryDelay, delay);
    assert.equal(outOfReach(item), delay === 8000, '다섯 번 못 받기 전에는 꼭 필요한 조각도 기다린다');
  }
  options.layers = async () => ({ bytes });
  streamRequests(tiles, [item.id], 3, assert.fail, retry, item.retryAt);
  streamRequests(tiles, [item.id], 3, assert.fail, retry, item.retryAt + 1);
  assert.deepEqual(await pending, { bytes, entries: {} });
  assert.equal(retries, 6);
  assert.equal(item.slot.tile, item);
});

test('두 프레임 연속 여유가 없고 다음 길이 아직 준비 중이면 짧게 이어서 그린다', () => {
  assert.equal(roadDeadline(30, 25, 1, true), 25);
  assert.equal(roadDeadline(30, 25, 2, true), 31.25);
  assert.equal(roadDeadline(30, 25, 3, false), 25);
  assert.equal(roadDeadline(30, 34, 2, true), 34);
});

test('전투가 시작되면 준비 목록은 열어 둔 조각을 한 번만 넘긴다', () => {
  const queue = { ...hooks, tiles: new Map() };
  const first = tile('-19_5', 0), next = tile('-19_4', 960);
  queue.opened(first);
  queue.opened(next);
  queue.closed(next);
  assert.deepEqual(queue.takeTiles(), [first]);
  assert.equal(queue.tiles.size, 0);
  assert.deepEqual(queue.takeTiles(), []);
});

test('비행 중에 하강·진입·사용 중인 조각을 빼고 화면 밖의 먼 칸부터 돌려쓴다', () => {
  const target = { x: 0, z: 0 };
  const pick = entries => flightSpare(entries, target, 'landing', 'prepare', t => t.id === 'active');
  const used = [tile('landing', 5100), tile('prepare', 5300), tile('active', 6000)];
  assert.equal(pick(used), undefined);
  const next = tile('unseen', 2700);
  assert.equal(pick([...used, tile('near', 1100), tile('visible', 3100, true), next]), next);
});

test('마지막 하강 도중과 착지 뒤까지 계속 시야 밖인 비행 조각만 반납한다', () => {
  const range = 2500 + frame.size / 2;
  const start = { x: -4200, z: 300 }, end = { x: 4100, z: 500 };
  const item = { ...tile('flight', 0), state: 'built' };
  const allowed = (offset, patch) => canRetireFlight({ ...item, offset, ...patch }, start, end, range);
  assert.equal(allowed([0, 300]), false); // 양 끝에서 안 보여도 지나가는 길에 있다.
  assert.equal(allowed([-4200, 0]), false);
  assert.equal(allowed([4100, 0]), false);
  assert.equal(allowed([0, end.z + range - 1]), false);
  for (const offset of [[0, start.z - range - 1], [0, end.z + range + 1], [start.x - range - 1, 0], [end.x + range + 1, 0]]) {
    assert.equal(allowed(offset), true);
    assert.equal(canRetireFlight({ ...item, offset }, end, start, range), true);
    for (const busy of [{ state: 'building' }, { arriving: true }, { warming: true }, { flightWarmed: false }, { group: { visible: true } }]) {
      assert.equal(allowed(offset, busy), false);
    }
  }
});

test('이동 경로에서 직선의 중간 조각과 굽은 길 양쪽을 읽고 갔던 칸은 넘긴다', () => {
  const path = [[-100, 400], [50, 400], [50, 400], [50, 1100], [2300, 1100]];
  assert.deepEqual(routeTiles(frame, path, 0), ['-1_0', '0_0', '0_1']);
  assert.deepEqual(routeTiles(frame, path, 3), ['0_1', '1_1']);
  assert.deepEqual(routeTiles(frame, [[850, 0], [4100, 0]], 0), ['0_0', '1_0', '2_0']);
  assert.deepEqual(routeTiles(frame, undefined, 0), []);
});

test('서울 도로망 61471번의 98m 경유 조각 1_7을 양방향에서 읽는다', () => {
  const shifted = tileFrame({ grid: { size: 960, west: 100, north: 1000 }, tiles: {}, regions: { here: [329, 556] } }, 'here');
  const path = [[1889, 7680], [1920, 7587]].map(([x, z]) => [x - 229, z - 444]);
  assert.deepEqual(routeTiles(shifted, path, 0), ['1_8', '1_7', '2_7']);
  assert.deepEqual(routeTiles(shifted, path.reverse(), 0), ['2_7', '1_7', '1_8']);
});

test('격자 꼭짓점을 스치기만 하는 칸은 빼고 짧게 통과한 칸은 포함하며 네 칸에서 멈춘다', () => {
  assert.deepEqual(routeTiles(frame, [[900, 1020], [1020, 900]], 0), ['0_1', '1_0']);
  assert.deepEqual(routeTiles(frame, [[900, 1020], [1020, 901]], 0), ['0_1', '1_1', '1_0']);
  assert.deepEqual(routeTiles(frame, [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1000, 1]], 0), ['-1_-1', '0_-1', '0_0', '-1_0']);
});

test('다음 길의 지면과 건물이 먼 곳의 자료 처리 및 세부보다 먼저 선다', () => {
  const rank = (key, x, kind) => streamOrder(tile(key, x), kind, { x: 0, z: 0 }, null, '0_0', ['0_0', '1_0', '1_1']);
  assert.ok(rank('0_0', 0, 1) < rank('1_0', 960, 0));
  assert.ok(rank('1_0', 960, 1) < rank('-1_0', -950, 0));
  assert.ok(rank('1_0', 960, 1) < rank('0_0', 0, 2));
});

test('경유지 전후 길을 건너 읽되 거리와 네 조각 한도를 한 번만 적용한다', () => {
  const from = [[700, 100], [900, 100]];
  const next = [[900, 100], [1200, 100], [3000, 100]];
  assert.deepEqual(routeTiles(frame, from, 0, { following: next }), ['0_0', '1_0', '2_0']);
  assert.deepEqual(routeTiles(frame, [[0, 100], [900, 100]], 0, { following: next }), ['0_0', '1_0']);
  assert.deepEqual(routeTiles(frame, from, 0, { following: [[900, 100], [980, 100], [980, -20], [880, -20], [-1, -20]] }),
    ['0_0', '1_0', '1_-1', '0_-1']);
});

test('마지막 정차 지점의 실제 주변 칸을 남은 거리 안에서만 요청한다', () => {
  const stop = [500, 130];
  const near = { ...frame, around(x, z, r) {
    assert.deepEqual([x, z, r], [500, 130, 320]);
    return ['0_0', '0_-1', '1_0', '1_-1'].map(id => ({ id }));
  } };
  assert.deepEqual(routeTiles(near, [[1300, 130], stop], 0, { stopReach: 320 }), ['1_0', '0_0', '0_-1', '1_-1']);
  assert.deepEqual(routeTiles(near, [[2500, 130], stop], 0, { stopReach: 320 }), ['2_0', '1_0']);
  assert.deepEqual(routeTiles(near, [[0, 130], stop], 0), ['0_0']);
});

test('작전 지도 경로를 장면 좌표로 바꿔 출발 직후 밟을 조각만 중복 없이 고른다', () => {
  const routes = [
    { paths: [[[100, 100]], [[100, 100], [-1100, 100]]] },
    { paths: [[], [[100, 100], [1800, 100]]] },
    { paths: [[[100, 100], [140, 100], [160, -1100]]] },
  ];
  const before = structuredClone(routes);
  assert.deepEqual(openingRoads(frame, [100, 100], routes, [400, 400], 820), ['0_0', '-1_0', '1_0', '0_-1']);
  assert.deepEqual(openingRoads(frame, [100, 100], routes, [400, 400], 150), ['0_0']);
  assert.deepEqual(routes, before);
});

test('주행 중에는 도로를 열 일곱 묶음을 먼저 만들고 선로와 나머지 묶음을 원래 순서로 잇는다', () => {
  const runs = Array.from({ length: 12 }, (_, n) => () => n);
  const before = farTasks(runs, false);
  const ordered = farTasks(runs, true);
  assert.deepEqual(before.map(t => t.run), runs);
  assert.deepEqual(ordered.map(t => t.run()), [0, 1, 2, 5, 6, 7, 8, 3, 4, 9, 10, 11]);
  for (const { run, label, klass } of ordered) {
    assert.equal(label, 'far ' + run());
    assert.equal(klass, 1);
  }
  const rank = (id, d, label) => streamOrder({ id, offset: [d, 0], streamSurface: true },
    1, { x: 0, z: 0 }, null, 'here', ['here', 'a', 'b', 'c'], label);
  assert.ok(rank('here', 0, 'far 6') < rank('a', 960, 'far 6'));
  assert.ok(rank('c', 3050, 'far 6') < rank('here', 0, 'far 3'));
  assert.ok(rank('here', 0, 'far 3') < rank('side', 750, 'far 3'));
});

test('조각을 여는 거리는 조건표의 값이다. 터치 기기는 탐색에서 위에서 볼 때만 데스크톱만큼 연다', () => {
  const { reach: phone } = drawRules({ touch: true }), { reach: fought } = drawRules({ touch: true, battle: true }), { reach: desk } = drawRules();
  assert.ok(phone.open < phone.openAbove && phone.open < fought.keep && fought.keep < phone.keep && phone.keep < desk.keep);
  assert.deepEqual(tileReach(true, { above: true }), { open: phone.openAbove, keep: phone.keep });
  assert.deepEqual(tileReach(true, { above: false }), { open: phone.open, keep: phone.keep });
  assert.deepEqual(tileReach(true, { above: true, staging: true }), { open: phone.open, keep: phone.keep }, '출발지의 조각이 쓸 칸을 넓힌 조각이 다시 채운다');
  for (const above of [false, true]) assert.deepEqual(tileReach(true, { above, battle: true }), { open: fought.open, keep: fought.keep });
  for (const above of [false, true]) for (const battle of [false, true]) assert.deepEqual(tileReach(false, { above, battle }), { open: desk.open, keep: desk.keep });
});

test('위에서 볼 때 여는 조각은 어디를 보아도 터치 기기의 칸 11개에 출발지 조각 하나까지 들어간다', () => {
  const size = 960, { open } = tileReach(true, { above: true });
  const across = at => { const near = at % size; return 1 + (near < open) + (size - near < open); };
  let most = 0;
  for (let x = 0; x < size; x += 20) for (let z = 0; z < size; z += 20) most = Math.max(most, across(x) * across(z));
  assert.equal(most, 9);
  assert.ok(most + 1 <= 11);
});

test('미리 받다 버린 조각은 받은 압축본을 풀로 돌려주고, 앞길에 남은 조각만 길에서 빠질 때까지 둔다', () => {
  const loads = new Map(), returned = [], released = [];
  for (const id of ['a', 'b', 'c']) loads.set(id, { controller: new AbortController(), packedLayers: new Map([['roads', id + '1'], ['water', id + '2']]) });
  const kept = [...loads.values()], waiting = new Set(loads.keys());
  const drop = id => dropEarly(loads, id, { settings: { release: each => released.push(each) }, recycle: packed => returned.push(packed) });
  trimLaunch(waiting, loads, ['b', 'c'], drop);
  assert.deepEqual([[...waiting], [...loads.keys()]], [['b', 'c'], ['b', 'c']]);
  assert.deepEqual([returned, released], [['a1', 'a2'], ['a']]);
  assert.ok(kept[0].controller.signal.aborted && !kept[0].packedLayers.size);
  // 전투가 b를 짓기 시작했다. 넘겨준 압축본은 조각의 것이다.
  loads.delete('b');
  trimLaunch(waiting, loads, ['b'], drop);
  assert.deepEqual([waiting.size, loads.size], [0, 0]);
  assert.deepEqual([returned, released], [['a1', 'a2', 'c1', 'c2'], ['a', 'c']]);
  assert.ok(!kept[1].controller.signal.aborted && kept[1].packedLayers.size === 2);
});
