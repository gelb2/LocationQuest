// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { serveKept } from '../../verification/kept-build.mjs';
import { allowedLate, journeys, lateRequests } from '../../verification/late-requests.mjs';

test('막이 걷힌 뒤의 요청 가운데 지도 조각과 탭 아이콘, 서버에 알리는 것만 봐준다', () => {
  for (const path of ['/api/failures', '/icon.svg', '/game-map/cities/seoul/tiles/3_-2/roads-0a1b2c3d4e5f.bin.gz', '/game-map/cities/seoul/buildings/meshes/-3_4-0a1b2c3d4e5f.bin.gz', ...['flight', 'wide', 'rest'].map(pack => `/game-map/cities/seoul/${pack}/-1_-10-ae5370a3930b.bin`)]) assert.ok(allowedLate(path), path);
  for (const path of ['/game-map/assets/music-player-ab.js', '/game-map/cities/seoul/data/mapo/manifest.json', '/game-map/cities/seoul/tiles/index.json', '/game-map/cities/seoul/navigation/roads.bin.gz', '/game-map/cities/seoul/starts/1_1-0a1b2c3d4e5f.bin']) assert.ok(!allowedLate(path), path);
});

test('덮인 동안의 요청은 옮기는 단추에서만 봐주고, 투입하면서 다시 덮은 막은 봐주지 않는다', () => {
  const veils = [[0, true], [100, false], [210, true], [250, false], [310, true], [350, false]];
  const stages = [{ name: '여는 로딩 뒤', at: 0, behind: true }, { name: '동네 단추', at: 200, behind: true }, { name: '투입', at: 300, behind: false }];
  const sent = [[50, '/a.js'], [150, '/music.js'], [220, '/mapo.json'], [260, '/late.json'], [320, '/battle.js']].map(([at, path]) => ({ at, path }));
  assert.deepEqual(lateRequests(sent, veils, stages), [['여는 로딩 뒤', '/music.js'], ['동네 단추', '/late.json'], ['투입', '/battle.js']]);
});

test('전투에서 나온 뒤 다시 투입하는 길을 전투 주소와 첫 화면에서 모두 돈다', async () => {
  for (const name of ['전투 주소', '나왔다 다시 투입']) {
    const steps = [];
    await journeys[name](new Proxy({}, { get: (_, step) => async (...args) => { steps.push([step, ...args]); } }));
    assert.deepEqual(steps.slice(-2), [['leave'], ['deploy', '다시 투입']], name);
  }
  assert.equal(Object.keys(journeys).length, 7);
});

test('검사 서버는 운영의 캐시 규칙으로 답하고 본문을 보낸 것만 적는다', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-kept-')), put = (path, text) => { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); };
  put('game-map/home.html', '첫 화면'); put('game-map/assets/surfaces/land.ktx.gz', '땅'); put('game-map/cities/seoul/starts/1_1-0a1b2c3d4e5f.bin', '묶음');
  const { origin, sent, close } = await serveKept(folder);
  t.after(async () => { await close(); rmSync(folder, { recursive: true }); });
  const ask = async (path, headers) => { const answer = await fetch(origin + path, { headers }); return [answer.status, answer.headers.get('cache-control'), answer.headers.get('etag'), await answer.text()]; };
  const [status, keeping, etag, text] = await ask('/game-map/assets/surfaces/land.ktx.gz');
  assert.deepEqual([status, keeping, text], [200, 'public, no-cache', '땅']);
  assert.deepEqual((await ask('/game-map/assets/surfaces/land.ktx.gz', { 'if-none-match': etag })).filter((_, i) => i !== 2), [304, 'public, no-cache', '']);
  assert.match((await ask('/game-map/cities/seoul/starts/1_1-0a1b2c3d4e5f.bin'))[1], /immutable/);
  assert.match((await ask('/'))[1], /no-store/);
  assert.equal((await ask('/game-map/none.json'))[0], 404);
  assert.deepEqual(sent.map(({ path, bytes }) => [path, bytes]), [['/game-map/assets/surfaces/land.ktx.gz', 3], ['/game-map/cities/seoul/starts/1_1-0a1b2c3d4e5f.bin', 6], ['/', 10]]);
  assert.deepEqual(lateRequests(sent, [[0, false]], [{ name: '투입', at: 0 }]).map(([, path, bytes]) => [path, bytes])[0], ['/game-map/assets/surfaces/land.ktx.gz', 3]);
});
