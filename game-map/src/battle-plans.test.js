// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = name => readFile(new URL(`./world-real/${name}.js`, import.meta.url), 'utf8');
const world = await read('tile-world'), map = await read('map');
const piece = (source, from, to) => { const start = source.indexOf(from); assert.ok(start >= 0, from); return source.slice(start, source.indexOf(to, start)); };

/** tile-world.js의 평면도 준비 코드를 그대로 떼어, 조각 여덟 장(960m)과 고운 칸 넷만 있는 지도에서 돌린다. */
function plans() {
  const limits = piece(world, 'const fineSlots', '\n'), body = piece(world, '  let refining, battlePlans', '\n  let building');
  const ids = [-1, 0, 1, 2].flatMap(a => [0, 1].map(b => `${a}_${b}`)), drawn = [];
  const tiles = new Map(ids.map(id => [id, { id, planned: true, state: 'built', arriving: false, tasks: [], offset: id.split('_').map(n => n * 960), names: {}, controller: new AbortController(), slot: { near: { texture: {}, paved: {}, plan: {}, planTexel: {} } } }]));
  const away = (id, x, z) => { const [a, b] = id.split('_').map(n => n * 960); return Math.hypot(Math.max(0, Math.abs(x - a) - 480), Math.max(0, Math.abs(z - b) - 480)); };
  const given = {
    tiles, half: 480, landmarks: [], nearSummit: () => false, closed: false, signal: undefined,
    fines: Array.from({ length: 4 }, () => ({ textures: { texture: {}, paved: {}, plan: {} }, tile: null })),
    frame: { around: (x, z, reach) => ids.map(id => ({ id, away: away(id, x, z) })).filter(each => each.away <= reach).sort((a, b) => a.away - b.away) },
    coarse(tile) { given.fines.find(fine => fine.tile === tile).tile = null; },
    named: async (id, load) => load({}), loadNamed: async id => { drawn.push(id); return { bytes: {} }; }, drawTilePlan: async () => ({}),
    sendPlan() {}, enqueue: (tile, part) => part.run(), arrive() {}, closeEnough: () => true, inView: () => false,
  };
  const make = new Function(...Object.keys(given), `${limits}\n${body}\nreturn { prepareBattlePlans, refine };`)(...Object.values(given));
  return { ...make, drawn, fine: () => given.fines.map(fine => fine.tile?.id).filter(Boolean).sort(), tiles };
}
const at = (x, z) => ({ isPerspectiveCamera: true, position: { x, z } }), schedule = async work => work();

test('로딩에서 출발지의 고운 평면도를 모두 올리면 투입할 때는 조각을 다시 받지 않는다', async () => {
  const { prepareBattlePlans, drawn, fine } = plans(), sky = at(5000, 5000), tank = { x: 420, z: 420 };
  await prepareBattlePlans(sky, undefined, schedule, undefined, tank);
  assert.deepEqual(fine(), ['0_0', '0_1', '1_0', '1_1']);
  assert.equal(drawn.length, 4);
  for (let turn = 0; turn < 8; turn++) await prepareBattlePlans(at(tank.x + 68 * Math.cos(turn), tank.z + 68 * Math.sin(turn)), undefined, schedule);
  assert.equal(drawn.length, 4, '카메라가 전차 둘레 어디에 서도 새로 받는 조각이 없다');
});

test('조각 가운데에서는 한 장만 올리고, 다른 출발지를 고르면 그 자리로 옮긴다', async () => {
  const { prepareBattlePlans, drawn, fine } = plans();
  await prepareBattlePlans(at(9000, 0), undefined, schedule, undefined, { x: 0, z: 0 });
  assert.deepEqual(fine(), ['0_0']);
  await prepareBattlePlans(at(1920, 0), undefined, schedule);
  assert.deepEqual([fine(), drawn], [['2_0'], ['0_0', '2_0']]);
});

test('평면도를 그리지 못하면 준비가 끝난 것으로 넘기지 않는다', async () => {
  const { prepareBattlePlans, tiles } = plans();
  tiles.get('0_0').state = 'gone';
  await assert.rejects(prepareBattlePlans(at(0, 0), undefined, schedule), /근거리 지면/);
});

test('첫 화면의 로딩, 투입, 주소로 바로 연 전투가 모두 전투 셰이더를 엮기 전에 평면도를 올린다', () => {
  const order = (text, ...calls) => calls.reduce((last, call) => { const next = text.indexOf(call, last); assert.ok(next >= last && next >= 0, call); return next; }, 0);
  order(piece(map, 'function prepareFlightEntry', "performance.mark('서울 진입 준비 완료'"), 'await prepareFlightTile(', 'await world.prepareBattlePlans(', 'await world.warmBattleScene(');
  order(piece(map, 'stageBattle(center, progress', 'get recoveryStart'), 'await beforeDescent(focus, true)', 'prepared.position(start, pose)', 'await world.prepareBattlePlans(', 'world.warmBattleScene(', 'await descend(');
  order(piece(map, 'await battle.prepareGpu();', 'battle.opened();'), 'world.prepareBattleView(', 'world.warmBattleScene(');
  order(piece(world, 'async prepareBattleView(', '\n    },'), 'await this.prepareBattleDetails(', 'await prepareBattlePlans(');
});
