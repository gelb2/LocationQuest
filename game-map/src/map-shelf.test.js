// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { whileLoading } from './battle/loading.js';
import { mapPacks, mapShelf, splitPack } from './mapped/map-shelf.js';
import { tileBundles } from './mapped/tile-bundles.js';

const base = 'https://lq.test/cities/seoul/';
function pack(name, files, tiles) {
  const head = Buffer.from(JSON.stringify(files.map(([file, data]) => [file, data.length]))), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const body = Buffer.concat([size, head, ...files.map(([, data]) => Buffer.from(data))]);
  return { file: name, bytes: body.length, tiles, body };
}
/** 브라우저 저장소를 흉내 낸다. */
function memory() {
  const kept = new Map(), key = each => new URL(each.url ?? each, base).pathname;
  return { kept, async open() { return {
    async match(path) { return kept.get(key(path))?.clone(); }, async put(path, response) { kept.set(key(path), response); },
    async keys() { return [...kept.keys()].map(path => ({ url: base.slice(0, -14) + path })); }, async delete(request) { return kept.delete(key(request)); },
  }; } };
}
const roads = ['tiles/1_1/roads-aaaaaaaaaaaa.bin.gz', 'road'.repeat(300)], mesh = ['buildings/meshes/2_1-bbbbbbbbbbbb.bin.gz', 'mesh'];
const one = pack('flight/0-111111111111.bin', [roads], ['1_1']), two = pack('flight/1-222222222222.bin', [mesh], ['2_1']);
/** 묶음을 잘게 나눠 보내는 서버. */
const server = (asked, before = () => {}) => async url => {
  asked.push(url.replace(base, ''));
  const found = [one, two].find(each => url.endsWith(each.file)), failed = await before(url);
  if (failed) return failed;
  if (!found) return new Response('서버');
  let at = 0;
  return new Response(new ReadableStream({ pull(control) { if (at >= found.body.length) control.close(); else control.enqueue(new Uint8Array(found.body.subarray(at, at += 7))); } }));
};

test('묶음에서 나눈 파일을 저장소에서 꺼내고, 다시 온 방문은 아무것도 받지 않는다', async () => {
  const store = memory(), asked = [], counts = [], shelf = mapShelf({ store, fetcher: server(asked) });
  shelf.watch(count => counts.push(count));
  // 받기 전에 부른 조각도 묶음을 기다린다. 따로 받지 않는다.
  const done = shelf.receive(base, [one, two]), early = shelf.fetch(base + mesh[0]);
  await done;
  assert.equal(await (await early).text(), 'mesh');
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(asked, [one.file, two.file]);
  assert.deepEqual(counts.at(-1), { done: 1, total: 1 });
  const again = [], next = mapShelf({ store, fetcher: server(again) });
  await next.receive(base, [one, two]);
  assert.equal(await (await next.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(again, []);
});

test('새 배포에서 묶음이 바뀌면 그 묶음만 받고 옛 파일을 지운다', async () => {
  const store = memory(), asked = [];
  await mapShelf({ store, fetcher: server([]) }).receive(base, [one]);
  await mapShelf({ store, fetcher: server(asked) }).receive(base, [two]);
  assert.deepEqual(asked, [two.file]);
  assert.deepEqual([...store.kept.keys()].sort(), ['/cities/seoul/' + mesh[0], '/cities/seoul/' + two.file]);
});

test('저장소를 막은 브라우저도 이 페이지에서는 다시 받지 않는다', async () => {
  const asked = [], shelf = mapShelf({ store: { open: async () => { throw new Error('막힘'); } }, fetcher: server(asked) });
  await shelf.receive(base, [one]);
  for (let i = 0; i < 2; i++) assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(asked, [one.file]);
});

test('끊긴 묶음은 다시 받고, 끝내 못 받으면 알리고 조각을 하나씩 받는다', async () => {
  let failures = 2;
  const asked = [], store = memory(), broken = () => failures-- > 0 && new Response(new ReadableStream({ start(control) { control.enqueue(new Uint8Array(one.body.subarray(0, 40))); control.close(); } }));
  const shelf = mapShelf({ store, fetcher: server(asked, broken), wait: async () => {} });
  await shelf.receive(base, [one]);
  assert.equal(asked.length, 3);
  assert.ok(store.kept.has('/cities/seoul/' + one.file));
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  const lost = [], away = mapShelf({ store: memory(), fetcher: server(lost, url => url.endsWith('.bin') && new Response('', { status: 404 })), wait: async () => {} });
  await assert.rejects(away.receive(base, [one]));
  assert.equal(await (await away.fetch(base + roads[0])).text(), '서버');
});

test('받다가 닫힌 묶음은 다음 방문에 처음부터 다시 받는다', async () => {
  const store = memory(), big = pack('flight/2-333333333333.bin', [mesh, roads], ['1_1']);
  const cut = async () => new Response(new Uint8Array(big.body.subarray(0, big.body.length - 4)));
  await assert.rejects(mapShelf({ store, fetcher: cut, wait: async () => {} }).receive(base, [big]));
  assert.ok(store.kept.has('/cities/seoul/' + mesh[0]) && !store.kept.has('/cities/seoul/' + big.file));
  let asked = 0;
  const shelf = mapShelf({ store, fetcher: async () => { asked++; return new Response(new Uint8Array(big.body)); } });
  await shelf.receive(base, [big]);
  assert.equal(asked, 1);
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
});

test('저장 공간이 모자라면 이 페이지에서만 쓰고, 다음 방문에 다시 받는다', async () => {
  const store = memory(), open = store.open, asked = [];
  store.open = async () => { const shelf = await open.call(store), put = shelf.put; shelf.put = async (path, response) => { if (path.includes('roads')) throw new DOMException('가득 참', 'QuotaExceededError'); return put(path, response); }; return shelf; };
  const both = pack('flight/3-444444444444.bin', [mesh, roads], ['1_1']), send = async url => { asked.push(url); return new Response(new Uint8Array(both.body)); };
  const shelf = mapShelf({ store, fetcher: send });
  await shelf.receive(base, [both]);
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  assert.equal(await (await shelf.fetch(base + mesh[0])).text(), 'mesh');
  assert.equal(asked.length, 1);
  assert.ok(!store.kept.has('/cities/seoul/' + both.file));
  await mapShelf({ store, fetcher: send }).receive(base, [both]);
  assert.equal(asked.length, 2);
});

test('브라우저가 저장분 일부만 지웠으면 그 묶음을 로딩에서 다시 받는다', async () => {
  const store = memory(), asked = [];
  await mapShelf({ store, fetcher: server([]) }).receive(base, [one, two]);
  store.kept.delete('/cities/seoul/' + roads[0]);
  const shelf = mapShelf({ store, fetcher: server(asked) });
  await shelf.receive(base, [one, two]);
  assert.deepEqual(asked, [one.file]);
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
});

test('저장한 파일이 잘렸거나 해시가 틀리면 버리고 서버에서 받는다', async () => {
  const store = memory(), asked = [], shelf = mapShelf({ store, fetcher: server(asked) });
  await shelf.receive(base, [one, two]);
  store.kept.set('/cities/seoul/' + roads[0], new Response('잘림'));
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), '서버');
  // 크기는 같고 내용이 다른 파일은 조각을 여는 쪽이 해시로 알아보고 알린다.
  await shelf.forget('2_1');
  assert.equal(await (await shelf.fetch(base + mesh[0])).text(), '서버');
  assert.deepEqual(asked, [one.file, two.file, roads[0], mesh[0]]);
});

test('조각을 다시 받을 때는 저장분을 버리고, 묶음을 못 받으면 하나씩 받는다', () => {
  const source = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(source, /wait: async signal => \{ await shelf\.forget\(id\); await beforeMapRetry\(signal\); \}/);
  assert.match(source, /if \(!packed\) await receiveTiles\(base, index, ids/);
});

test('묶음을 다 받기 전에도 먼저 온 조각은 바로 꺼낸다', async () => {
  const both = pack('flight/0-555555555555.bin', [mesh, roads], ['1_1', '2_1']), asked = [];
  let finish;
  const held = new Promise(resolve => { finish = resolve; }), size = both.body.length - 100;
  const shelf = mapShelf({ store: memory(), fetcher: async url => {
    asked.push(url.replace(base, ''));
    if (!url.endsWith(both.file)) return server([])(url);
    let step = 0;
    return new Response(new ReadableStream({ async pull(control) {
      if (step++ === 0) return control.enqueue(new Uint8Array(both.body.subarray(0, size)));
      await held;
      control.enqueue(new Uint8Array(both.body.subarray(size)));
      control.close();
    } }));
  } });
  const done = shelf.receive(base, [both]);
  assert.equal(await (await shelf.fetch(base + mesh[0])).text(), 'mesh');
  finish();
  await done;
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(asked, [both.file]);
});

test('묶음은 차례대로 넷씩 받는다. 앞의 것이 끝나야 다음 것을 부른다', async () => {
  const packs = Array.from({ length: 7 }, (_, at) => pack(`flight/${at}_0-${String(at).repeat(12)}.bin`, [[`tiles/${at}_0/roads-${String(at).repeat(12)}.bin.gz`, 'road']], [at + '_0']));
  const asked = [], ends = [], shelf = mapShelf({ store: memory(), fetcher: async url => {
    asked.push(packs.findIndex(({ file }) => url.endsWith(file)));
    await new Promise(resolve => ends.push(resolve));
    return new Response(new Uint8Array(packs.find(({ file }) => url.endsWith(file)).body));
  } });
  const done = shelf.receive(base, packs), settled = () => new Promise(resolve => setTimeout(resolve, 10));
  await settled();
  assert.deepEqual(asked, [0, 1, 2, 3]);
  ends[1]();
  await settled();
  assert.deepEqual(asked, [0, 1, 2, 3, 4]);
  for (let at = 0; at < packs.length; at++) { ends[at](); await settled(); }
  await done;
  assert.deepEqual(asked, [0, 1, 2, 3, 4, 5, 6]);
});

test('같은 묶음을 두 화면이 불러도 한 번만 받고, 다른 화면이 쓰는 묶음은 지우지 않는다', async () => {
  const store = memory(), asked = [];
  const first = mapShelf({ store, fetcher: server(asked) });
  await Promise.all([first.receive(base, [one], { known: [one, two] }), first.receive(base, [one], { known: [one, two] })]);
  assert.deepEqual(asked, [one.file]);
  // 다음 페이지는 둘째 묶음만 쓴다. 첫 묶음은 그대로 남는다.
  await mapShelf({ store, fetcher: server(asked) }).receive(base, [two], { known: [one, two] });
  assert.ok(store.kept.has('/cities/seoul/' + roads[0]) && store.kept.has('/cities/seoul/' + mesh[0]));
  const again = [], page = mapShelf({ store, fetcher: server(again) });
  await page.receive(base, [one, two], { known: [one, two] });
  assert.deepEqual(again, []);
});

test('첫 화면은 비행의 첫 시야와 기본 출발지를 먼저, 나머지 출발지를 맨 뒤에 받는다', () => {
  const index = { flight: { first: 2, packs: ['f0', 'f1', 'f2'] }, starts: { first: 1, packs: ['s0', 's1', 's2'] } };
  assert.deepEqual(mapPacks(index, true, false).packs, ['f0', 'f1', 's0', 'f2', 's1', 's2']);
  assert.deepEqual(mapPacks({}, true, true), { packs: [], known: [] });
});

test('전투 주소로 바로 연 페이지도 첫 화면에 드는 조각까지 로딩에서 받아, 을지로3가에서 시청으로 달려도 새로 받지 않는다', () => {
  const index = { flight: { first: 2, packs: ['f0', 'f1', 'f2'] }, starts: { first: 1, packs: ['s0', 's1', 's2'] } }, known = ['f0', 'f1', 'f2', 's0', 's1', 's2'];
  assert.deepEqual(mapPacks(index, false, false), { packs: ['s0', 's1', 's2', 'f0', 'f1', 'f2'], known }, '짓는 출발지를 먼저 받는다');
});

test('데스크톱은 넓은 둘레의 묶음까지 받고, 휴대폰은 받지 않되 저장분을 지우지 않는다', () => {
  const index = { flight: { first: 1, packs: ['f0', 'f1'] }, starts: { first: 1, packs: ['s0', 's1'] }, wide: { first: 1, packs: ['w0', 'w1'] } }, known = ['f0', 'f1', 's0', 's1', 'w0', 'w1'];
  assert.deepEqual(mapPacks(index, true, true), { packs: ['f0', 's0', 'w0', 'f1', 's1', 'w1'], known });
  assert.deepEqual(mapPacks(index, false, true).packs, ['s0', 'w0', 's1', 'w1', 'f0', 'f1']);
  assert.deepEqual(mapPacks(index, true, false), { packs: ['f0', 's0', 'f1', 's1'], known });
});

test('묶음을 받는 로딩에서 나머지 조각의 묶음 이름도 받아, 막이 걷힌 뒤 처음 만난 조각은 그 조각의 묶음만 받는다', async () => {
  const asked = [], rest = pack('rest/9_9-999999999999.bin', [['tiles/9_9/roads-999999999999.bin.gz', 'far']], ['9_9']);
  const answer = async url => {
    const name = url.replace(base, '');
    asked.push(name);
    if (name === 'tiles/bundles.json') return Response.json({ v: 1, tiles: { '9_9': rest.file } });
    return new Response(name === rest.file ? rest.body : one.body);
  };
  const shelf = mapShelf({ store: memory(), fetcher: tileBundles({ fetcher: answer, split: splitPack }) });
  await shelf.receive(base, [one]);
  assert.deepEqual(asked.toSorted(), [one.file, 'tiles/bundles.json']);
  asked.length = 0;
  assert.equal(await (await shelf.fetch(base + 'tiles/9_9/roads-999999999999.bin.gz')).text(), 'far');
  assert.deepEqual(asked, [rest.file]);
});

// `more` 가 없던 때에는 묶음 목록에 없는 조각을 로딩에서 받을 길이 없고, 받아도 다음 방문이 지웠다.
test('운영 화면에서 더한 코스의 조각은 다음 방문에 다시 받지 않고, 코스를 지우면 저장소에서 지운다', async () => {
  const store = memory(), asked = [], rest = pack('rest/9_9-999999999999.bin', [['tiles/9_9/roads-999999999999.bin.gz', 'far']], ['9_9']);
  const answer = async url => {
    const name = url.replace(base, '');
    asked.push(name);
    if (name === 'tiles/bundles.json') return Response.json({ v: 1, tiles: { '9_9': rest.file } });
    return new Response(name === rest.file ? rest.body : one.body);
  };
  /** 한 번의 방문. 더 받은 묶음을 센다. */
  async function visit(ids) {
    asked.length = 0;
    const shelf = mapShelf({ store, fetcher: tileBundles({ fetcher: answer, split: splitPack }) });
    await shelf.receive(base, [one]);
    await shelf.more(base, ids);
    const got = asked.filter(name => name === rest.file).length;
    if (ids.includes('9_9')) assert.equal(await (await shelf.fetch(base + 'tiles/9_9/roads-999999999999.bin.gz')).text(), 'far');
    return [got, store.kept.has('/cities/seoul/' + rest.file)];
  }
  assert.deepEqual(await visit([]), [0, false]);
  assert.equal(store.kept.has('/cities/seoul/tiles/more.json'), false, '더한 것이 없으면 적지 않는다');
  assert.deepEqual(await visit(['9_9', '없는 조각']), [1, true]);
  assert.deepEqual(await visit(['9_9']), [0, true]);
  await visit([]);
  assert.deepEqual(await visit([]), [0, false]);
});

test('모든 구역의 목록은 어느 주소로 열어도 먼저 지을 조각 바로 뒤에 받는다', () => {
  const index = { flight: { first: 1, packs: ['f0', 'f1'] }, starts: { first: 1, packs: ['s0', 's1'] }, lists: { first: 0, packs: ['l0'] } };
  assert.deepEqual(mapPacks(index, true, false).packs, ['f0', 's0', 'l0', 'f1', 's1']);
  assert.deepEqual(mapPacks(index, false, false).packs, ['s0', 'l0', 's1', 'f0', 'f1']);
  assert.ok(mapPacks(index, false, false).known.includes('l0'), '저장분을 옛 판으로 지우지 않는다');
});

test('느린 통신에서 뒤쪽 묶음의 조각을 기다리는 준비는 묶음이 오는 동안 끊기지 않고, 묶음도 멈추면 끊긴다', async () => {
  const page = Object.assign(new EventTarget(), { hidden: false }), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  // 앞선 네 묶음이 자리를 다 차지해 `two` 는 차례를 기다린다.
  const ahead = [1, 2, 3, 4].map(at => ({ ...one, file: `flight/${at}_9-111111111111.bin` }));
  /** 앞선 묶음을 조금씩 40ms마다 보낸다. `stuck` 이면 셋째 조각부터 보내지 않는다. */
  const slow = stuck => mapShelf({ store: memory(), fetcher: async url => {
    if (url.endsWith(two.file)) return server([])(url);
    let step = 0;
    return new Response(new ReadableStream({ async pull(control) {
      if (stuck && step === 2) return new Promise(() => {});
      await pause(40);
      const size = Math.ceil(one.body.length / 10), at = step++ * size;
      control.enqueue(new Uint8Array(one.body.subarray(at, at + size)));
      if (at + size >= one.body.length) control.close();
    } }));
  } });
  async function wait(shelf, wrap) {
    shelf.receive(base, [...ahead, two]).catch(() => {});
    return whileLoading(wrap(async () => (await shelf.fetch(base + mesh[0])).text()), undefined, page, 200);
  }
  const going = slow();
  assert.equal(await wait(going, going.heard), 'mesh');
  await assert.rejects(wait(slow(), work => work), /멈췄습니다/, '소식을 잇지 않으면 받는 중에도 끊긴다');
  const stuck = slow(true);
  await assert.rejects(wait(stuck, stuck.heard), /멈췄습니다/);
});

test('첫 로딩의 준비는 모두 묶음이 오는 소식을 듣는다', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  for (const name of ['battle/on-map/stage', 'battle/on-map/warm', 'battle/on-page/prefetch', 'world-real/map/flight-entry']) {
    const source = read(`./${name}.js`);
    assert.match(source, /untilReady = waitWithShelf\(/, name);
    assert.doesNotMatch(source, /whileLoading\(/, name);
  }
});

test('저장소가 막힌 환경에서도 held Blob은 상한을 넘지 않고 clear로 비워진다', async () => {
  const broken = { open() { throw new Error('SecurityError'); } };
  const bigA = ['tiles/1_1/roads-aaaaaaaaaaaa.bin.gz', 'a'.repeat(500)];
  const bigB = ['tiles/2_1/roads-bbbbbbbbbbbb.bin.gz', 'b'.repeat(500)];
  const bigC = ['tiles/3_1/roads-cccccccccccc.bin.gz', 'c'.repeat(500)];
  const p = pack('flight/0-111111111111.bin', [bigA, bigB, bigC], ['1_1', '2_1', '3_1']);
  const asked = [];
  let cleared = false;
  const fetcher = Object.assign(async url => {
    asked.push(url.replace(base, ''));
    return url.endsWith(p.file) ? new Response(p.body) : new Response('다시받음');
  }, { clear() { cleared = true; } });
  const shelf = mapShelf({ store: broken, fetcher, blobLimit: 1100 });
  await shelf.receive(base, [p]);
  const stats = shelf.stats();
  assert.ok(stats.blobBytes <= 1100, `blobBytes ${stats.blobBytes}`);
  assert.equal(stats.held, 2);
  // 밀려난 첫 파일은 fetcher로 다시 받는다.
  assert.equal(await (await shelf.fetch(base + bigA[0])).text(), '다시받음');
  assert.equal(await (await shelf.fetch(base + bigC[0])).text(), bigC[1]);
  shelf.clear();
  assert.deepEqual(shelf.stats(), { held: 0, blobs: 0, blobBytes: 0, blobLimit: 1100, persistent: false, local: false, bundles: undefined });
  assert.equal(cleared, true);
});

test('로컬 앱에서는 저장소 없는 일괄 묶음 적재를 건너뛰고 bundles 목록으로 필요 조각만 받는다', async () => {
  const broken = { open() { throw new Error('SecurityError'); } };
  const asked = [];
  const bundle = pack('rest/1_1-111111111111.bin', [roads], ['1_1']);
  const fetcher = tileBundles({
    fetcher: async url => {
      asked.push(url.replace(base, ''));
      if (url.endsWith('tiles/bundles.json')) return Response.json({ v: 1, tiles: { '1_1': bundle.file } });
      if (url.endsWith(bundle.file)) return new Response(bundle.body);
      return new Response('없음', { status: 404 });
    },
    split: splitPack,
    limit: 8e6,
  });
  const shelf = mapShelf({ store: broken, fetcher, local: true });
  await shelf.receive(base, [one, two]);
  assert.deepEqual(asked, ['tiles/bundles.json']);
  assert.equal(shelf.stats().held, 0);
  assert.equal(shelf.stats().blobBytes, 0);
  assert.equal(await (await shelf.fetch(base + roads[0])).text(), roads[1]);
  assert.deepEqual(asked, ['tiles/bundles.json', bundle.file]);
  shelf.clear();
  assert.deepEqual(shelf.stats().bundles, { bundles: 0, bytes: 0, limit: 8e6, models: 0 });
});
