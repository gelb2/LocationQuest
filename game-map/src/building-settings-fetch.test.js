import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBuildingSettings, publishedBuildingTiles } from './mapped/building-settings.js';
import seoulZones from '../geodata/cities/seoul/zone-tiles.json' with { type: 'json' };

const list = { v: 1, revision: 1, tiles: { '1_1': 'aaaaaaaaaaaa' } }, tile = { v: 1, tile: '1_1', buildings: { 'gis_buildings/1': { v: 1 } } };
const model = { v: 1, ops: [] }, answer = body => new Response(JSON.stringify(body));
const published = { ...list, city: 'seoul' }, requiredTiles = { '1_1': {}, '1_2': {} };
const missing = () => new Response(null, { status: 404 });
/** 이름에 `fails`의 글자가 든 파일은 적힌 횟수만큼 통신이 끊긴다. */
function network(fails) {
  const asked = [];
  return { asked, fetcher: async url => {
    asked.push(url);
    const key = Object.keys(fails).find(part => url.includes(part) && fails[part] > 0);
    if (key) { fails[key]--; throw new TypeError('Failed to fetch'); }
    return answer(url.endsWith('current.json') ? list : url.includes('models/') ? model : tile);
  } };
}

test('건물 설정은 통신이 한 번 끊겨도 다시 받는다', async () => {
  const { fetcher } = network({ 'current.json': 1, 'tiles/': 1 }), settings = await loadBuildingSettings({ fetcher });
  assert.equal(settings.has, true);
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
});

test('받지 못한 조각과 모형은 기억하지 않고 다음에 다시 받는다', async () => {
  const { fetcher } = network({ 'tiles/': 2, 'models/': 2 }), settings = await loadBuildingSettings({ fetcher });
  await assert.rejects(settings.tileSettings('1_1'), /Failed to fetch/);
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
  await assert.rejects(settings.model('bbbbbbbbbbbb'));
  assert.deepEqual(await settings.model('bbbbbbbbbbbb'), model);
});

test('발행 목록에 있는 조각의 404는 한 번만 묻고 실패를 알린다', async () => {
  const asked = [], settings = await loadBuildingSettings({ fetcher: async url => { asked.push(url); return url.endsWith('current.json') ? answer(list) : new Response('', { status: 404 }); } });
  await assert.rejects(settings.tileSettings('1_1'), /404/);
  assert.equal(asked.filter(url => url.includes('tiles/')).length, 1);
});

test('발행 목록이 없거나 조각이 목록에 없거나 건물이 실제로 0건이면 빈 설정이다', async () => {
  const none = await loadBuildingSettings({ fetcher: async () => new Response(null, { status: 404 }) });
  assert.equal(none.has, false);
  assert.deepEqual(await none.tileSettings('1_1'), {});
  let asked = 0;
  const settings = await loadBuildingSettings({ fetcher: async url => {
    if (url.endsWith('current.json')) return answer(list);
    asked++;
    return answer({ ...tile, buildings: {} });
  } });
  assert.deepEqual(await settings.tileSettings('1_2'), {});
  assert.equal(asked, 0);
  assert.deepEqual(await settings.tileSettings('1_1'), {});
  assert.equal(asked, 1);
});

test('발행 목록 전송 실패나 잘못된 목록은 빈 도시로 열지 않는다', async () => {
  const { fetcher, asked } = network({ 'current.json': 2 });
  await assert.rejects(loadBuildingSettings({ fetcher }), /Failed to fetch/);
  assert.equal(asked.length, 2);
  for (const data of [null, { v: 2, tiles: {} }, { v: 1, tiles: [] }]) {
    await assert.rejects(loadBuildingSettings({ fetcher: async () => answer(data) }), /목록/);
  }
});

test('조각 설정의 버전·번호·건물 목록이 잘못되면 성공으로 기억하지 않는다', async () => {
  const data = [{ ...tile, v: 2 }, { ...tile, tile: '1_2' }, { ...tile, buildings: [] }, { v: 1, tile: '1_1' }];
  const settings = await loadBuildingSettings({ fetcher: async url => answer(url.endsWith('current.json') ? list : data.shift() ?? tile) });
  for (let i = 0; i < 4; i++) await assert.rejects(settings.tileSettings('1_1'), /형식/);
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
});

test('한번 내린 조각의 늦은 실패가 다시 연 조각의 설정을 지우지 않는다', async () => {
  const pending = Promise.withResolvers();
  let requested = 0;
  const settings = await loadBuildingSettings({ fetcher: async url => {
    if (url.endsWith('current.json')) return answer(list);
    return ++requested === 1 ? pending.promise : answer(tile);
  } });
  const old = settings.tileSettings('1_1');
  settings.release('1_1');
  const next = settings.tileSettings('1_1');
  assert.deepEqual(await next, tile.buildings);
  pending.resolve(new Response('', { status: 404 }));
  await assert.rejects(old, { name: 'AbortError' });
  assert.equal(settings.tileSettings('1_1'), next);
  assert.equal(requested, 2);
});

test('5xx 후 재시도 대기 중 조각을 내리면 같은 번호로 다시 연 요청만 남는다', async () => {
  let count = 0;
  const settings = await loadBuildingSettings({ fetcher: async url => {
    if (url.endsWith('current.json')) return answer(list);
    return ++count === 1 ? new Response(null, { status: 503 }) : answer(tile);
  } });
  const first = settings.tileSettings('1_1');
  assert.equal(settings.tileSettings('1_1'), first);
  await Promise.resolve();
  settings.release('1_1');
  const next = settings.tileSettings('1_1');
  await assert.rejects(first);
  assert.deepEqual(await next, tile.buildings);
  assert.equal(settings.tileSettings('1_1'), next);
  assert.equal(count, 2);
});

test('지도를 닫으면 진행 중인 설정 요청을 취소하고 뒤늦은 성공도 적용하지 않는다', async () => {
  const controller = new AbortController(), pending = Promise.withResolvers();
  let local;
  const settings = await loadBuildingSettings({ signal: controller.signal, fetcher: async (url, { signal }) => {
    if (url.endsWith('current.json')) return answer(list);
    local = signal;
    return pending.promise;
  } });
  const request = settings.tileSettings('1_1');
  controller.abort();
  assert.equal(local.aborted, true);
  pending.resolve(answer(tile));
  await assert.rejects(request, { name: 'AbortError' });
  await assert.rejects(settings.tileSettings('1_1'), { name: 'AbortError' });
});

test('서울 분할표를 모두 실은 지도만 설정을 요구한다. 편집기·부분 지도·다른 도시는 제외한다', () => {
  const city = { id: 'seoul' }, tiles = Object.fromEntries(Object.values(seoulZones).flat().map(id => [id, {}]));
  assert.equal(publishedBuildingTiles(city, { tiles }, false), tiles);
  assert.equal(publishedBuildingTiles(city, { tiles }, true), undefined);
  assert.equal(publishedBuildingTiles({ id: 'gwangju' }, { tiles }, false), undefined);
  const partial = { ...tiles };
  delete partial[Object.keys(tiles)[0]];
  partial['1000_1000'] = {};
  assert.equal(publishedBuildingTiles(city, { tiles: partial }, false), undefined);
});

test('서울 운영 목록이 잠시 404여도 다시 받아 같은 조각의 건물 설정을 적용한다', async () => {
  const calls = [];
  const settings = await loadBuildingSettings({ requiredTiles, fetcher: async (url, options) => {
    if (!url.endsWith('current.json')) return answer(tile);
    calls.push(options.cache);
    return calls.length === 1 ? missing() : answer(published);
  } });
  assert.deepEqual(calls, ['no-cache', 'no-cache']);
  assert.equal(settings.revision, 1);
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
});

test('서울 목록의 시작 요청이 모두 실패해도 필요한 두 조각이 목록을 한 번만 다시 받아 복구한다', async () => {
  let attempts = 0;
  const settings = await loadBuildingSettings({ requiredTiles, fetcher: async url => {
    if (url.endsWith('current.json')) {
      if (++attempts <= 2) return missing();
      return answer({ ...published, revision: 2, tiles: { ...list.tiles, '1_2': 'bb' } });
    }
    return answer(url.includes('1_2-') ? { ...tile, tile: '1_2' } : tile);
  } });
  assert.equal(settings.revision, null);
  assert.equal(settings.has, true);
  assert.equal(attempts, 2);
  const results = await Promise.all([settings.tileSettings('1_1'), settings.tileSettings('1_2')]);
  assert.deepEqual(results, [tile.buildings, tile.buildings]);
  assert.equal(settings.revision, 2);
  assert.equal(attempts, 3);
});

test('서울 목록의 키 하나가 계속 빠져도 정상 조각을 막지 않고 빠진 조각만 실패한다', async () => {
  let lists = 0;
  const settings = await loadBuildingSettings({ requiredTiles, fetcher: async url => {
    if (url.endsWith('current.json')) { lists++; return answer(published); }
    return answer(tile);
  } });
  const absent = settings.tileSettings('1_2');
  const good = settings.tileSettings('1_1');
  assert.deepEqual(await good, tile.buildings);
  await assert.rejects(absent, /1_2/);
  await assert.rejects(settings.tileSettings('1_2'), /1_2/);
  assert.equal(lists, 2);
  assert.equal(settings.tileSettings('1_1'), good);
});

test('갱신한 서울 목록에서 정상 키가 사라지면 기존 목록을 보존한다', async () => {
  let lists = 0;
  const settings = await loadBuildingSettings({ requiredTiles, fetcher: async url => {
    if (!url.endsWith('current.json')) return answer(tile);
    return answer(++lists === 1 ? published : { ...published, revision: 2, tiles: {} });
  } });
  await assert.rejects(settings.tileSettings('1_2'), /기존 조각/);
  assert.equal(settings.revision, 1);
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
  assert.equal(lists, 2);
});

test('명소 모형만 실은 목록은 나머지 조각의 설정이나 마감이 없어도 정상이다', async () => {
  let lists = 0;
  const settings = await loadBuildingSettings({ requiredTiles, fetcher: async url => {
    if (url.endsWith('current.json')) { lists++; return answer({ ...published, finishes: false }); }
    return answer(tile);
  } });
  assert.equal(settings.has, false);
  assert.deepEqual(await settings.tileSettings('1_2'), {});
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
  assert.equal(lists, 1);
});

/** 가짜 시계를 `ms` 만큼 1초씩 넘긴다. 그 사이 끝난 약속도 처리한다. */
async function pass(t, ms) {
  for (let at = 0; at < ms; at += 1000) { t.mock.timers.tick(1000); await new Promise(setImmediate); }
}
const slowReply = (ms, reply) => new Promise(resolve => setTimeout(() => resolve(reply()), ms));

test('서울 목록이 늦게 와도 기다렸다 쓴다. 실패로 세거나 다시 묻지 않는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const late of [3000, 12000]) {
    let lists = 0;
    const opening = loadBuildingSettings({ requiredTiles: { '1_1': {} }, fetcher: async url => {
      if (!url.endsWith('current.json')) return answer(tile);
      lists++;
      return slowReply(late, () => answer(published));
    } });
    await pass(t, late);
    const settings = await opening;
    assert.equal(settings.revision, 1);
    assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
    assert.equal(lists, 1);
  }
});

test('서울 목록이 조금씩 이어서 오는 동안에는 얼마가 걸려도 끊지 않는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const bytes = new TextEncoder().encode(JSON.stringify(published)), parts = 5, size = Math.ceil(bytes.length / parts);
  let lists = 0;
  const opening = loadBuildingSettings({ requiredTiles, fetcher: async () => {
    lists++;
    let at = 0;
    return new Response(new ReadableStream({ async pull(stream) {
      if (at >= bytes.length) return stream.close();
      await slowReply(15000, () => {});
      stream.enqueue(bytes.slice(at, at += size));
    } }));
  } });
  await pass(t, 15000 * (parts + 1));
  assert.equal((await opening).revision, 1);
  assert.equal(lists, 1);
});

test('아무것도 오지 않는 서울 목록 연결은 끊고 바로 다시 받는다. 뒤늦은 목록은 받은 판을 바꾸지 않는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hung = Promise.withResolvers();
  let first, lists = 0;
  const opening = loadBuildingSettings({ requiredTiles, fetcher: async (url, { signal }) => {
    if (!url.endsWith('current.json')) return answer(tile);
    lists++;
    if (!first) { first = signal; return hung.promise; }
    return answer({ ...published, revision: 3 });
  } });
  await pass(t, 19000);
  assert.equal(first.aborted, false);
  await pass(t, 2000);
  const settings = await opening;
  assert.equal(first.aborted, true);
  assert.equal(lists, 2);
  assert.equal(settings.revision, 3);
  hung.resolve(answer(published));
  await new Promise(setImmediate);
  assert.equal(settings.revision, 3);
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
});

test('서울 목록을 다시 받는 동안 지도를 닫으면 추가 요청 없이 취소한다', async () => {
  const controller = new AbortController();
  let calls = 0;
  const settings = await loadBuildingSettings({ requiredTiles, signal: controller.signal, fetcher: async () => { calls++; return answer(published); } });
  const request = settings.tileSettings('1_2');
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
  assert.equal(calls, 1);
});
