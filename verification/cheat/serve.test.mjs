import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { serveCheat, visitorAnswer } from './serve.mjs';

test('치트 서버는 지도가 부르는 운영 주소에 저장된 것이 없을 때의 답을 준다', () => {
  for (const city of ['seoul', 'gwangju']) assert.deepEqual(JSON.parse(visitorAnswer(`/api/map/buildings/${city}/edits`)), { v: 1, city, revision: 0, edits: {} });
  assert.deepEqual(JSON.parse(visitorAnswer('/api/me/places')), { places: [] });
  assert.ok(Object.keys(JSON.parse(visitorAnswer('/api/map/argos-copy'))).length);
  for (const course of ['argos-course', 'tours']) assert.deepEqual(JSON.parse(visitorAnswer('/api/map/' + course)), { v: 1, revision: 0, content: {} });
  assert.equal(visitorAnswer('/api/failures'), undefined);
  assert.equal(visitorAnswer('/game-map/index.html'), undefined);
});

test('치트 서버의 첫 주소는 전투가 아니라 첫 화면을 열고 검사 값을 남긴다', async () => {
  const from = mkdtempSync(join(tmpdir(), 'lq-cheat-serve-'));
  let server;
  try {
    mkdirSync(join(from, 'game-map'));
    writeFileSync(join(from, 'game-map/index.html'), '지도');
    writeFileSync(join(from, 'game-map/home.html'), '첫 화면');
    const opened = await serveCheat({ from });
    server = opened.server;
    const origin = 'http://127.0.0.1:' + opened.port;
    for (const query of ['', '?debug&seed=2']) {
      const answer = await fetch(origin + '/' + query);
      assert.equal(answer.url, origin + '/game-map/home.html' + query);
      assert.equal(await answer.text(), '첫 화면');
    }
  } finally {
    server?.closeAllConnections();
    server?.close();
    rmSync(from, { recursive: true, force: true });
  }
});
