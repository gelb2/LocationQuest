// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { layerFile, tileLayers } from './mapped/load-tiles.js';
import { farFiles, loadFarGround } from './world-real/far-ground.js';
import { launchTiles, receiveModules, receiveTiles } from './world-real/launch-files.js';

const layers = Object.fromEntries(tileLayers.map((name, i) => [name, [String(i).repeat(64), 400, i % 2 ? 'ab'.repeat(6) : undefined]]));
const grid = { size: 960, west: 190000, north: 560000 };
const tiles = {};
for (let e = 0; e < 8; e++) for (let s = 0; s < 8; s++) tiles[e + '_' + s] = { center: [127, 37], waterY: 0, layers };
const index = { grid, tiles, regions: { here: [190000 + 2 * 960, 560000 - 3 * 960] } };

test('기본 출발지 둘레와 세 길의 앞 2.5칸을 고르고 목록에 없는 조각은 뺀다', () => {
  // 3_3 칸의 가운데에서 동쪽으로 곧게 간다.
  const at = [3.5 * 960, 3.5 * 960], east = [...Array(5)].map((_, i) => [at[0] + i * 960, at[1]]);
  const operation = { origin: at, defaults: { snapped: at, routes: [{ paths: [east] }, { paths: [east] }] } };
  const ids = launchTiles(index, 'here', operation, 440);
  assert.deepEqual([...ids].sort(), ['3_3', '4_3', '5_3', '6_3']);
  const { '5_3': gone, ...rest } = tiles;
  assert.ok(!launchTiles({ ...index, tiles: rest }, 'here', operation, 440).includes('5_3'));
});

test('카메라가 전차에서 비켜난 만큼 둘레를 넓혀 고른다', () => {
  // 이태원에서 821m 떨어진 조각이 묶음에 빠져, 출발한 뒤에 받았다.
  const at = [3.5 * 960, 3.5 * 960], ids = away => launchTiles(index, 'here', { origin: at, defaults: { snapped: at, routes: [] } }, 480 - away);
  assert.ok(ids(1).includes('4_3'));
  assert.ok(!ids(30).includes('4_3'));
});

test('조각마다 3D 지도가 부르는 이름의 압축본을 모두 받고, 하나라도 못 받으면 알린다', async () => {
  const asked = [];
  const fetcher = async url => { asked.push(url); return new Response(gzipSync('{}')); };
  let steps = 0;
  await receiveTiles('/seoul/', index, ['3_3', '4_3'], { fetcher, progress: () => steps++ });
  assert.equal(steps, 2);
  assert.deepEqual(asked.sort(), ['3_3', '4_3'].flatMap(id => tileLayers.map(name => '/seoul/tiles/' + id + '/' + name + '-' + layerFile(layers[name]) + '.gz')).sort());
  await assert.rejects(receiveTiles('/seoul/', index, ['3_3'], { fetcher: async () => new Response('', { status: 503 }) }));
});

test('전투 스크립트는 다 받은 뒤에 끝나고, 하나라도 못 받으면 실패로 끝난다', async () => {
  const fetcher = async () => new Response(JSON.stringify(['assets/a.js', 'assets/b.js']));
  const links = [], page = { createElement: () => ({ relList: { supports: () => true } }), head: { append: link => links.push(link) } };
  let done = false;
  const ready = receiveModules('/game-map/', { fetcher, page }).then(() => { done = true; });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(links.map(link => link.href), ['/game-map/assets/a.js', '/game-map/assets/b.js']);
  links[0].onload();
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(done, false);
  links[1].onload();
  await ready;
  const failing = receiveModules('/game-map/', { fetcher, page: { ...page, head: { append: link => link.onerror() } } });
  await assert.rejects(failing);
});

test('미리 받기를 모르는 브라우저도 전투 스크립트를 받아 둔다', async () => {
  const asked = [];
  const fetcher = async url => { asked.push(url); return new Response(url.endsWith('.json') ? '["assets/a.js"]' : 'a'); };
  await receiveModules('/', { fetcher, page: { createElement: () => ({}) } });
  assert.deepEqual(asked, ['/battle-prefetch.json', '/assets/a.js']);
});

test('작업 스레드의 파일과 스타일은 스크립트로 열지 않고 받아만 둔다', async () => {
  const asked = [], fetcher = async url => { asked.push(url); return new Response(url.endsWith('.json') ? '["assets/plan-worker-ab.js", "assets/battle-ab.css"]' : 'a'); };
  await receiveModules('/', { fetcher, page: { createElement: () => ({ relList: { supports: () => true } }), head: { append: () => assert.fail('스크립트로 열었다') } } });
  assert.deepEqual(asked, ['/battle-prefetch.json', '/assets/plan-worker-ab.js', '/assets/battle-ab.css']);
});

test('출발지의 먼 땅 파일은 지도가 여는 것과 같다', async () => {
  const meta = JSON.parse(readFileSync(new URL('../public/cities/seoul/far/ground.json', import.meta.url), 'utf8')), origin = [198000, 552000];
  const answer = async url => new Response(url.endsWith('ground.json') ? JSON.stringify(meta) : ''), files = await farFiles('/seoul/', { fetcher: answer });
  const asked = [], stop = new Error('여기까지');
  await loadFarGround('/seoul/', origin, { fetcher: async url => { asked.push(url); if (url.endsWith('ground.json')) return answer(url); throw stop; } }).catch(() => {});
  for (const url of asked.filter(url => !url.endsWith('ground.json'))) assert.ok(files.includes(url), url);
  assert.ok(asked.length > 2);
});

test('전투 준비는 전투 문서가 지도와 함께 시작하고 탐색 2D 뒤에서 시작하지 않는다', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  const explore = read('./explore/page.js'), battle = read('./battle/on-page/page.js'), prefetch = read('./battle/on-page/prefetch.js');
  assert.doesNotMatch(explore, /battlePrefetch|flatSoon|openFlat|prepareBattle/);
  assert.match(explore, /return map\.choose\(next\)/);
  assert.doesNotMatch(battle + prefetch, /files\.keep|pixel-real|prepareExtra|saveData/);
  const opening = read('./mapped/opening/index.js'), at = text => { assert.ok(opening.includes(text), text); return opening.indexOf(text); };
  assert.ok(at('page.coming?.({') < at('await page.make('));
  assert.ok(at('await work;') < at('page.shown?.('));
  assert.match(battle, /await Promise\.all\(\[preparing, !direct && candidate\.mode\.prepareBattle\(\)\]\)/);
  assert.match(battle, /prefetch\.starts\(signal\), music\.ready/);
});
