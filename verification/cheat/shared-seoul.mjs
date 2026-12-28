// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { splitPack } from '../../game-map/src/mapped/map-shelf.js';
import { tileLayers } from '../../game-map/src/mapped/load-tiles.js';
import { checkedLayer } from '../../game-map/tools/factory/run/publication.mjs';
import { leaveBattle } from '../leave-battle.mjs';
import { chooseBattle, daylight, goHome, homeReady, openPlace, turnClock } from '../mode-entry.mjs';

const root = new URL('../../game-map/public/cities/seoul/', import.meta.url);
const prefix = '/game-map/cities/seoul/';
const web = 'public/game-map/cities/seoul';
const tile = '-19_5'; // 신길동
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = path => readFileSync(new URL(path, root));

// 빌드에서 추가한 네 목록만 허용한다. 조각 이름과 실제 파일의 크기·해시까지 확인한 뒤 원본과 대조한다.
function checkPacks(index, published, directory) {
  const seen = new Set();
  for (const name of ['flight', 'starts', 'wide', 'lists']) {
    if (Object.hasOwn(index, name) || !Object.hasOwn(published, name)) continue;
    const { first, packs } = published[name];
    assert.ok(Array.isArray(packs) && Number.isInteger(first) && first >= 0 && first <= packs.length, name);
    const list = name === 'lists';
    if (list) assert.ok(first === 0 && packs.length <= 1);
    if (name === 'flight') assert.equal(first, packs.length);
    index[name] = { first, packs: packs.map(({ file, tiles }) => {
      const id = list ? 'all' : tiles[0];
      assert.deepEqual(tiles, list ? [] : [id]);
      if (!list) {
        assert.ok(/^-?\d+_-?\d+$/.test(id) && Object.hasOwn(index.tiles, id) && !seen.has(id), id);
        seen.add(id);
      }
      assert.match(file, new RegExp('^' + name + '/' + id + '-[a-f0-9]{12}\\.bin$'));
      const data = readFileSync(join(directory, '..', file));
      return { file: name + '/' + id + '-' + hash(data).slice(0, 12) + '.bin', bytes: data.length, tiles };
    }) };
  }
}

// packTileCoordinates may append a binary key. Verify those files against the original
// digest, length and restored JSON even for tiles outside the two camera views.
export function verifyTileIndex(original, built, directory) {
  const index = JSON.parse(original), published = JSON.parse(built);
  const added = new Set();
  for (const [id, { layers }] of Object.entries(index.tiles)) {
    for (const [name, layer] of Object.entries(layers)) {
      const next = published.tiles?.[id]?.layers?.[name];
      if (layer.length !== 2 || !Array.isArray(next) || next.length !== 3) continue;
      assert.deepEqual(next.slice(0, 2), layer, id + '/' + name + ' 원본 변경');
      checkedLayer(directory, id, name, next);
      layer.push(next[2]);
      added.add(id + '/' + name);
    }
  }
  checkPacks(index, published, directory);
  assert.ok(isDeepStrictEqual(index, published), '공용 지도 조각 목록 변경');
  return { index, added };
}

// 같은 조각의 일곱 층과 건물 설정을 낱개 원본과 비교한다. 네트워크에서는 묶음 전체 해시를 다시 대조한다.
export async function checkTileBody(body, expected) {
  const entries = {};
  await splitPack(new Response(body).body, { file(name, data) {
    const path = prefix + name;
    if (!Object.hasOwn(expected, path)) return;
    assert.ok(!Object.hasOwn(entries, path), path + ' 중복');
    entries[path] = hash(data);
  } });
  assert.deepEqual(entries, expected, '공용 조각 묶음의 파일 누락 또는 변경');
}

export async function sharedSeoulSource() {
  const published = readFileSync(join(web, 'tiles/index.json'));
  const { index, added } = verifyTileIndex(bytes('tiles/index.json'), published, join(web, 'tiles'));
  for (const name of ['flight', 'starts', 'wide', 'lists']) assert.ok(index[name], name + ' 묶음 목록 누락');
  const { center: [lon, lat], layers } = index.tiles[tile];
  const current = JSON.parse(bytes('buildings/current.json'));
  const settings = current.tiles[tile];
  assert.ok(settings);
  const envelope = 'buildings/tiles/' + tile + '-' + settings + '.json.gz';
  const layersOfTile = { [prefix + envelope]: hash(bytes(envelope)) };
  for (const name of tileLayers) {
    const [digest, , packed] = layers[name];
    const file = packed ? packed + '.bin.gz' : digest.slice(0, 12) + '.json.gz';
    const path = 'tiles/' + tile + '/' + name + '-' + file;
    layersOfTile[prefix + path] = hash(added.has(tile + '/' + name) ? readFileSync(join(web, path)) : bytes(path));
  }
  // bake-landmarks adds the prebuilt mesh table to the shared manifest during the web build.
  const manifest = readFileSync(join(web, 'buildings/current.json'));
  const { meshes, ...built } = JSON.parse(manifest);
  assert.deepEqual(built, current, '빌드가 공용 외벽 설정을 바꿨습니다.');
  assert.ok(meshes && Object.keys(meshes).length, '모형 명세 누락');
  const list = readFileSync(join(web, 'tiles/bundles.json'));
  const { v, tiles } = JSON.parse(list);
  assert.equal(v, 1);
  assert.deepEqual(Object.keys(tiles).sort(), Object.keys(index.tiles).sort());
  const file = tiles[tile];
  assert.match(file, new RegExp('^(flight|starts|wide|rest)/' + tile + '-[a-f0-9]{12}\\.bin$'));
  const body = readFileSync(join(web, file)), digest = hash(body);
  assert.ok(file.endsWith('-' + digest.slice(0, 12) + '.bin'), file);
  assert.equal(Object.keys(layersOfTile).length, 8);
  await checkTileBody(body, layersOfTile);
  const expected = { [prefix + 'tiles/index.json']: hash(published), [prefix + 'buildings/current.json']: hash(manifest),
    [prefix + 'tiles/bundles.json']: hash(list), [prefix + file]: digest };
  return { at: lat + ',' + lon, expected };
}

/** 브라우저 안에서 돈다. `id`와 맞닿은 조각을 [본 수, 숨은 조각 번호]로 돌려준다.
 * `__buildings()`는 자료 목록이라 숨은 조각도 들어 있다. 조각이 꺼졌거나 셰이더나 버퍼를 기다리며 숨은 부분이 있으면 숨은 것으로 센다. 멀어서 끈 차는 세지 않는다. */
export function neighboursShown(id) {
  const place = key => key.split('_').map(Number), [x, z] = place(id), hidden = [];
  let seen = 0;
  for (const [key, { state, group }] of window.__battle?.field.tiles ?? []) {
    const [column, row] = place(key);
    if (key === id || state !== 'built' || Math.abs(column - x) > 1 || Math.abs(row - z) > 1) continue;
    seen++;
    if (!group.visible || group.children.some(({ userData: { held } }) => held?.size && [...held].some(why => why !== 'far'))) hidden.push(key);
  }
  return [seen, hidden];
}

// Read actual responses for each navigation. Loading a second copy in the test could hide a bad URL in the game.
// `enter(forget)` 은 사용자의 길로 모드에 들어간다. `forget` 은 그 모드의 페이지가 새로 열리기 앞서 앞 페이지가 받은 파일을 목록에서 지운다.
// `same` 이면 이미 연 페이지에서 모드만 바꾼 것이라 새로 받는 파일이 없어도 된다. 받은 파일은 똑같이 대조한다.
async function visit({ page, capture, record }, enter, expected, battle, { label = battle ? 'battle' : 'map', name = battle ? '신길동 게임' : '신길동 탐색', same = false } = {}) {
  const requests = [];
  // Chrome이 묶음의 끝에서 reader.cancel() 뒤에 응답 본문을 없앨 수 있다.
  // 게임이 요청한 파일을 한 번만 받아 그대로 전달하고, 해당 요청의 응답이 도착할 때만 해시를 기록한다.
  const hashes = new WeakMap();
  const wanted = url => Object.hasOwn(expected, url.pathname) && url.origin === new URL(page.url()).origin;
  const forward = async route => {
    const reply = await route.fetch({ maxRedirects: 0 });
    try {
      hashes.set(route.request(), hash(await reply.body()));
      await route.fulfill({ response: reply });
    } finally {
      await reply.dispose();
    }
  };
  const receive = response => {
    const url = new URL(response.url());
    if (wanted(url)) requests.push({ path: url.pathname + url.search, status: response.status(), sha256: hashes.get(response.request()) });
  };
  await page.route(wanted, forward);
  page.on('response', receive);
  try {
    await enter(() => { requests.length = 0; });
    await page.waitForFunction(({ tile, battle }) => {
      const b = window.__battle;
      // 탐색도 로딩에서 전투를 미리 준비한다. 전투가 있는지가 아니라 시작했는지로 가른다.
      if (!document.querySelector('#overlay')?.hidden || !window.__scene || Boolean(document.body.dataset.battle) !== battle || battle && !b) return false;
      if (battle && !(b.field.ready && b.field.clock > 1 && b.field.tiles.get(tile)?.group.visible)) return false;
      return window.__buildings?.().some(row => row.tile === tile);
    }, { tile, battle }, { timeout: 90000 });
    // The overview streams its neighbours after the first frame. Don't close it on that frame.
    if (!battle) {
      await page.waitForFunction(id => window.__buildings().some(row => row.tile !== id), tile, { timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 30000 });
    }
    // 지어진 이웃 조각이 모두 보일 때까지 기다린다. 끝내 숨은 조각은 번호를 적고 실패한다.
    let neighbours;
    for (const end = Date.now() + 30000; ; await page.waitForTimeout(500)) {
      neighbours = await page.evaluate(neighboursShown, tile);
      if (neighbours[0] && !neighbours[1].length || Date.now() > end) break;
    }
    const { buildings, meshes, active } = await page.evaluate(tile => {
      const b = window.__battle, scene = window.__scene;
      let meshes = 0;
      scene.traverseVisible(obj => { if (obj.isMesh && obj.geometry?.attributes.position?.count) meshes++; });
      const buildings = window.__buildings().filter(row => row.tile === tile)
        .map(({ key, kind, model, settings, fallback }) => JSON.stringify([key, kind, model, settings, fallback])).sort();
      const active = !document.body.dataset.battle || (scene === b.world.scene && b.world.frame.at(b.view.tank.x, b.view.tank.z) === tile
        && b.field.tiles.get(tile)?.state === 'built' && b.field.tiles.get(tile).group.children.some(obj => obj.visible));
      return { buildings, meshes, active };
    }, tile);
    // run.py 는 새로 연 두 화면의 사진만 받는다. 같은 페이지의 투입은 기록으로 남긴다.
    if (!same) await capture(label);
    const drawn = { count: buildings.length, sha256: hash(JSON.stringify(buildings)) };
    record(name, { tile, requests, meshes, active, drawn, neighbours });
    assert.ok(neighbours[0], label + ' 이웃 조각이 하나도 지어지지 않음');
    assert.deepEqual(neighbours[1], [], label + ' 이웃 조각이 지어졌으나 화면에서 숨음');
    assert.ok(active && meshes > 0 && drawn.count > 0, '공용 지도 표시 실패');
    const received = {};
    for (const request of requests) {
      assert.equal(request.status, 200, request.error ?? request.path);
      assert.equal(request.sha256, expected[request.path], request.path);
      received[request.path] = request.sha256;
    }
    if (!same) assert.deepEqual(received, expected, label + ' 공용 지도 파일 누락 또는 변경');
    return drawn;
  } finally {
    page.off('response', receive);
    await page.unroute(wanted, forward);
  }
}

export async function sharedSeoul(ctx) {
  const { at, expected } = await sharedSeoulSource(), { page, start } = ctx, origin = at.split(',').map(Number);
  const link = 'city=seoul&view=3d&region=yeongdeungpo&at=' + at + '&measure=1&debug&seed=1221&light=day';
  // 링크의 둘러보기는 새 페이지로 열린다. 첫 화면이 먼저 받은 파일은 세지 않는다.
  const map = await visit(ctx, forget => openPlace(page, undefined, link, { open: start, press: async target => { forget(); await target.click(); } }), expected, false);
  // 같은 페이지에서 첫 화면을 거쳐 투입한다. 지도를 다시 열지 않아도 건물이 같아야 한다.
  const moved = await visit(ctx, async () => {
    await page.mouse.move(620, 390);
    await goHome(page);
    await chooseBattle(page, { origin });
  }, expected, true, { label: 'battle-same-page', name: '둘러보기에서 나와 투입한 신길동', same: true });
  assert.deepEqual(moved, map, '첫 화면을 거쳐 투입한 뒤 건물 식별자·모형·설정이 바뀜');
  await leaveBattle(page);
  // 새로 연 첫 화면에서 바로 투입한다. 게임이 부른 지도 파일도 모두 대조한다.
  const battle = await visit(ctx, async () => {
    await start('/?measure=1&debug&seed=1221');
    await homeReady(page);
    await chooseBattle(page, { origin });
    await turnClock(page, daylight);
  }, expected, true);
  assert.deepEqual(battle, map, '같은 조각의 건물 식별자·모형·설정 불일치');
}
