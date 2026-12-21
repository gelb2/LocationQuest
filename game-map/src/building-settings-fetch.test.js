import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBuildingSettings } from './mapped/building-settings.js';

const list = { v: 1, revision: 1, tiles: { '1_1': 'aaaaaaaaaaaa' } }, tile = { v: 1, tile: '1_1', buildings: { 'gis_buildings/1': { v: 1 } } };
const model = { v: 1, ops: [] }, answer = body => new Response(JSON.stringify(body));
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
  assert.deepEqual(await settings.tileSettings('1_1'), {});
  assert.deepEqual(await settings.tileSettings('1_1'), tile.buildings);
  await assert.rejects(settings.model('bbbbbbbbbbbb'));
  assert.deepEqual(await settings.model('bbbbbbbbbbbb'), model);
});

test('없는 파일은 한 번만 묻는다', async () => {
  const asked = [], settings = await loadBuildingSettings({ fetcher: async url => { asked.push(url); return url.endsWith('current.json') ? answer(list) : new Response('', { status: 404 }); } });
  assert.deepEqual(await settings.tileSettings('1_1'), {});
  assert.equal(asked.filter(url => url.includes('tiles/')).length, 1);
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
  assert.deepEqual(await old, {});
  assert.equal(settings.tileSettings('1_1'), next);
  assert.equal(requested, 2);
});
