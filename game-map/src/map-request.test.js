// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchLayer } from './mapped/load-scene.js';
import { lostFile } from './mapped/open-failure.js';
import { loadBuildingSettings } from './mapped/building-settings.js';

for (const [type, url, load] of [
  ['조각', '/layer.gz', (fetcher, signal) => fetchLayer('/layer', fetcher, signal, 32)],
  ['건물 설정', '/buildings/current.json', (fetcher, signal) => loadBuildingSettings({ fetcher, signal })],
]) {
  test(type + ' 요청이 취소된 직후 페이지가 닫히면 이전 문서에서 다시 받지 않는다', async () => {
    const controller = new AbortController();
    const calls = [];
    const fetcher = async path => {
      calls.push(path);
      setTimeout(() => controller.abort(), 0);
      throw new TypeError('Load failed');
    };
    await assert.rejects(load(fetcher, controller.signal), /Load failed/);
    assert.deepEqual(calls, [url]);
  });
}

test('압축본만 없으면 원래 조각을 읽는다', async () => {
  const calls = [];
  const bytes = await fetchLayer('/layer', async path => {
    calls.push(path);
    return path.endsWith('.gz') ? new Response(null, { status: 404 }) : new Response('raw');
  }, new AbortController().signal, 32);
  assert.equal(new TextDecoder().decode(bytes), 'raw');
  assert.deepEqual(calls, ['/layer.gz', '/layer']);
});

for (const status of [403, 429, 503]) {
  test('압축본이 ' + status + '로 실패하면 없는 파일로 바꾸어 알리지 않는다', async () => {
    const calls = [];
    const failed = await fetchLayer('/layer', async path => {
      calls.push(path);
      return new Response(null, { status: path.endsWith('.gz') ? status : 404 });
    }, new AbortController().signal, 32).catch(error => error);
    assert.equal(failed.status, status);
    assert.equal(lostFile(failed), false);
    assert.deepEqual(calls, ['/layer.gz']);
  });
}

test('압축본이 크기 제한을 넘으면 원래 조각을 읽는다', async () => {
  const bytes = await fetchLayer('/layer', async path => new Response(path.endsWith('.gz') ? 'packed' : 'raw'), new AbortController().signal, 3);
  assert.equal(new TextDecoder().decode(bytes), 'raw');
});

test('압축본의 전송이 끊기면 압축본을 한 번 더 받는다', async () => {
  const calls = [];
  const bytes = await fetchLayer('/layer', async path => {
    calls.push(path);
    if (calls.length === 1) throw new TypeError('Load failed');
    return path.endsWith('.gz') ? new Response('packed') : new Response(null, { status: 404 });
  }, new AbortController().signal, 32);
  assert.equal(new TextDecoder().decode(bytes), 'packed');
  assert.deepEqual(calls, ['/layer.gz', '/layer.gz']);
});

test('화면이 남아 있으면 전송 오류가 난 건물 설정을 다시 받는다', async () => {
  let n = 0;
  const settings = await loadBuildingSettings({
    signal: new AbortController().signal,
    fetcher: async () => {
      if (!n++) throw new TypeError('Load failed');
      return Response.json({ v: 1, revision: 42, tiles: {} });
    },
  });
  assert.equal(n, 2);
  assert.equal(settings.revision, 42);
});
