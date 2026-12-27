// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { battleStart } from '../../game-map/src/battle/entry.js';
import { isLasting } from '../../game-map/src/battle/strip-shape.js';
import { tileFrame } from '../../game-map/src/mapped/tile-index.js';
import { address, assertScenario, exercise } from './scenario.mjs';

test('실제 서울 출발점 같은 조각에 파괴 가능한 봉림교와 일반 건물이 있다', () => {
  const { pathname, searchParams: query } = new URL(address, 'http://localhost');
  assert.equal(pathname, '/game-map/index.html');
  assert.equal(query.get('city'), 'seoul');
  assert.equal(query.get('battle'), '1');
  assert.equal(query.get('view'), '3d');
  assert.equal(query.get('seed'), '2');
  assert.ok(query.has('debug'));
  const root = new URL('../../game-map/public/cities/seoul/tiles/', import.meta.url);
  const index = JSON.parse(readFileSync(new URL('index.json', root)));
  const region = query.get('region'), frame = tileFrame(index, region);
  const [lat, lon] = query.get('at').split(',').map(Number);
  const { at } = battleStart(frame, { city: { id: 'seoul' }, region, center: frame.point(lon, lat) });
  const id = frame.at(...at), [ox, oz] = frame.middle(id);
  assert.equal(id, '-18_8');
  const distance = ({ point: [x, z] }) => Math.hypot(x + ox - at[0], z + oz - at[1]);
  function load(layer) {
    const hash = index.tiles[id].layers[layer][0].slice(0, 12);
    return JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + layer + '-' + hash + '.json.gz', root)))).data;
  }
  const official = load('mobility').bridges.filter(b => b.crossesWater && !b.stones &&
    b.role === 'official_deck_outline' && b.ring.length > 3 && !isLasting(b)).sort((a, b) => distance(a) - distance(b));
  assert.equal(official[0].sourceId, 'bridges/370');
  assert.equal(official[0].name, '봉림교');
  assert.ok(distance(official[0]) < 90);
  assert.ok(load('structures').buildings.some(b => b.heightM > 0 && b.ring?.length > 3 && distance(b) <= 145));
});

test('30초를 줄여 실행할 수 없다', async () => {
  for (const seconds of [29.99, NaN, Infinity]) await assert.rejects(exercise(null, seconds), RangeError);
});

// 판정기 입력만 검사한다. 실전 증거는 브라우저의 원본 수치로만 만든다.
test('시간·연사·격파·건물·경간 낙하 중 한 조건만 빠져도 실패한다', () => {
  const tickets = {
    house: { before: 'intact', after: 'ruined', fallen: true },
    deck: { before: 'intact', after: 'ruined', split: true, landed: 2 },
    enemies: Array.from({ length: 10 }, (_, id) => ({ id })),
  };
  const row = { durationMs: 32000, seconds: 31, frames: 1200, ticks: 1200, shots: 125, main: 120, missiles: 5,
    fired: 120, firstShot: .05, lastShot: 30.8, longestGap: .3, kills: 10, direct: 10, buildings: 1, decks: 1, tickets };
  assertScenario(row);
  for (const key of ['durationMs', 'seconds', 'frames', 'ticks', 'shots', 'main', 'missiles', 'fired', 'firstShot',
    'lastShot', 'longestGap', 'direct', 'kills', 'buildings', 'decks']) assert.throws(() => assertScenario({ ...row, [key]: undefined }));
  for (const change of [{ durationMs: 29999 }, { seconds: 29.9 }, { frames: 0 }, { ticks: 0 }, { fired: 0 },
    { kills: 9 }, { longestGap: .6 }, { buildings: 0 }, { decks: 0 }]) assert.throws(() => assertScenario({ ...row, ...change }));
  for (const change of [{ house: { ...tickets.house, fallen: false } }, { house: { ...tickets.house, after: 'collapsing' } },
    { deck: { ...tickets.deck, split: false } }, { deck: { ...tickets.deck, landed: 1 } },
    { enemies: Array(10).fill({ id: 1 }) }]) assert.throws(() => assertScenario({ ...row, tickets: { ...tickets, ...change } }));
});
