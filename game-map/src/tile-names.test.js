// 정본: [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { loadTile, loadTileIndex, tileLayers, tileNames } from './mapped/load-tiles.js';
import { fetchTileInputs } from './world-real/tile-stream.js';

const base = 'https://map.test/', digest = text => createHash('sha256').update(text).digest('hex');
/** 배포 한 번. 층 파일은 내용의 해시가 이름이고, 지금 배포에 없는 이름은 404다. */
function release(texts, changed = {}) {
  const files = new Map(), tiles = {};
  for (const id of ['0_0', '1_0']) {
    const layers = {};
    for (const name of tileLayers) {
      const text = JSON.stringify([id, name, changed[id]?.[name] ?? texts]), hash = digest(text);
      layers[name] = [hash, Buffer.byteLength(text)];
      files.set(`tiles/${id}/${name}-${hash.slice(0, 12)}.json`, text);
    }
    tiles[id] = { center: [127, 37], waterY: 40, layers };
  }
  const index = { schemaVersion: 1, grid: { projection: 'EPSG:5186', size: 960, west: 0, north: 0 }, regions: {}, tiles };
  files.set('tiles/index.json', JSON.stringify(index));
  return files;
}
function server(files) {
  const site = { files, asked: [], lists: [] };
  site.fetcher = async (url, options = {}) => {
    const path = url.slice(base.length), text = site.files.get(path);
    if (path === 'tiles/index.json') site.lists.push(options.cache); else site.asked.push(path);
    return text === undefined ? new Response(null, { status: 404 }) : new Response(text);
  };
  return site;
}
const settings = { tileSettings: async () => ({}) };
const loading = id => { const slot = {}, tile = { id, slot, controller: new AbortController(), state: 'fetching' }; slot.tile = tile; return tile; };
async function opened(site, signal) {
  const index = await loadTileIndex(base, { fetcher: site.fetcher });
  const names = tileNames(base, index, { signal, fetcher: site.fetcher });
  const layers = tile => names(tile.id, entry => loadTile(base, { tiles: { [tile.id]: entry } }, tile.id, { fetcher: site.fetcher, signal: tile.controller.signal }));
  return { index, names, open: id => { const tile = loading(id); return fetchTileInputs(tile, { layers, settings, wait: async () => {} }).then(inputs => ({ tile, inputs })); } };
}
const text = bytes => new TextDecoder().decode(bytes);

test('지도를 연 채 새 배포가 나가면 목록을 서버에 한 번만 다시 묻고 새 이름으로 조각을 받는다', async () => {
  const site = server(release('옛')), map = await opened(site);
  site.files = release('새');
  const [a, b] = await Promise.all([map.open('0_0'), map.open('1_0')]);
  assert.deepEqual(site.lists, [undefined, 'no-cache']);
  for (const { tile, inputs } of [a, b]) {
    assert.equal(tile.state, 'fetching');
    assert.match(text(inputs.bytes.street), /새/);
    assert.equal(tile.names, map.index.tiles[tile.id]);
  }
});

test('목록을 다시 받아도 이름이 같으면 404를 그대로 알리고, 다음에 다시 묻는다', async () => {
  const site = server(release('옛')), map = await opened(site);
  const [missing] = [...site.files.keys()].filter(path => path.startsWith('tiles/0_0/street'));
  const kept = site.files.get(missing);
  site.files.delete(missing);
  await assert.rejects(map.names('0_0', entry => loadTile(base, { tiles: { '0_0': entry } }, '0_0', { fetcher: site.fetcher })), { status: 404 });
  assert.equal(site.lists.length, 2);
  site.files.set(missing, kept);
  assert.match(text((await map.open('0_0')).inputs.bytes.street), /옛/);
});

test('끊긴 전송과 떠난 조각은 목록을 다시 묻지 않는다', async () => {
  const site = server(release('옛')), map = await opened(site), gone = new AbortController();
  await assert.rejects(map.names('0_0', async () => { throw new TypeError('network'); }), /network/);
  const leaving = await opened(site, gone.signal);
  gone.abort();
  const lists = site.lists.length;
  await assert.rejects(leaving.names('0_0', async () => { throw Object.assign(new Error('없음'), { status: 404 }); }), /없음/);
  assert.equal(site.lists.length, lists);
});

test('이미 연 조각은 받을 때의 이름을 이어 쓰고, 격자가 다른 목록은 쓰지 않는다', async () => {
  const site = server(release('옛')), map = await opened(site), { tile } = await map.open('0_0');
  const old = tile.names;
  site.files = release('새');
  await map.open('1_0');
  assert.notEqual(map.index.tiles['0_0'], old);
  const seen = [];
  await map.names('0_0', async entry => { seen.push(entry); return {}; }, tile.names);
  assert.deepEqual(seen, [old]);
  const other = JSON.parse(site.files.get('tiles/index.json'));
  other.grid.size = 480;
  site.files = new Map([['tiles/index.json', JSON.stringify(other)]]);
  const before = map.index.tiles['0_0'];
  await assert.rejects(map.names('0_0', entry => loadTile(base, { tiles: { '0_0': entry } }, '0_0', { fetcher: site.fetcher })), { status: 404 });
  assert.equal(map.index.tiles['0_0'], before);
});
