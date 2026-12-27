// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { finePlans } from './world-real/tile-fine.js';

const read = name => readFile(new URL(`./${name}.js`, import.meta.url), 'utf8');
const piece = (source, from, to) => { const start = source.indexOf(from); assert.ok(start >= 0, from); return source.slice(start, source.indexOf(to, start)); };

/** 조각 여덟 장(960m)이 있는 지도에서 진짜 평면도 칸(tile-fine.js)을 돌린다. */
function plans(answer = async () => ({})) {
  const ids = [-1, 0, 1, 2].flatMap(a => [0, 1].map(b => `${a}_${b}`)), drawn = [], plan = () => ({ texture: {}, paved: {}, plan: {}, planTexel: {} });
  const tiles = new Map(ids.map(id => [id, { id, planned: true, state: 'built', arriving: false, controller: new AbortController(), slot: { near: plan(), textures: plan() } }]));
  const away = (id, x, z) => { const [a, b] = id.split('_').map(n => n * 960); return Math.hypot(Math.max(0, Math.abs(x - a) - 480), Math.max(0, Math.abs(z - b) - 480)); };
  const fines = finePlans({
    anisotropy: 1, size: 960, texels: 1024, inView: () => false, letGo() {}, stopped: () => false, signal: undefined,
    near: (x, z, reach) => ids.map(id => ({ id, away: away(id, x, z) })).filter(each => each.away <= reach).sort((a, b) => a.away - b.away).map(({ id }) => tiles.get(id)),
    draw: tile => { drawn.push(tile.id); return answer(tile); }, send: (tile, textures, use) => use(),
  });
  return {
    prepareBattlePlans: (camera, target, schedule, progress, from) => fines.prepare(camera, target, schedule, () => {}, progress, from), drawn, tiles,
    /** 고운 평면도를 그려 보이는 조각. */
    fine: () => [...tiles.values()].filter(({ slot }) => slot.near.planTexel.value === 960 / 2048).map(tile => tile.id).sort(),
  };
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

test('출발지에서 230m 떨어진 조각도 로딩에서 올린다. 카메라가 그쪽으로 물러서면 쓴다', async () => {
  const { prepareBattlePlans, drawn } = plans();
  await prepareBattlePlans(at(9000, 0), undefined, schedule, undefined, { x: 250, z: 0 });
  assert.deepEqual([...drawn].sort(), ['0_0', '1_0']);
  await prepareBattlePlans(at(318, 0), undefined, schedule);
  assert.equal(drawn.length, 2);
});

test('조각 가운데에서는 한 장만 올리고, 다른 출발지를 고르면 그 자리로 옮긴다', async () => {
  const { prepareBattlePlans, drawn, fine } = plans();
  await prepareBattlePlans(at(9000, 0), undefined, schedule, undefined, { x: 0, z: 0 });
  assert.deepEqual(fine(), ['0_0']);
  await prepareBattlePlans(at(1920, 0), undefined, schedule);
  assert.deepEqual([fine(), drawn], [['2_0'], ['0_0', '2_0']]);
});

test('고운 평면도는 작업자의 수만큼 겹쳐 준비하고, 실패하면 맡은 장을 마친 뒤에 알린다', async t => {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 4);
  const wait = () => new Promise(setImmediate), tank = { x: 420, z: 420 };
  for (const broken of [false, true]) {
    const answers = [], { prepareBattlePlans, drawn } = plans(tile => new Promise((resolve, reject) => answers.push(broken && tile.id === '0_0' ? () => reject(new Error('그리지 못함')) : () => resolve({}))));
    let ended;
    const done = prepareBattlePlans(at(9000, 0), undefined, schedule, undefined, tank).then(() => { ended = '끝'; }, error => { ended = error.message; });
    await wait();
    assert.equal(drawn.length, 2, '첫 장을 그리는 동안 둘째 장도 맡긴다');
    answers[0](); await wait();
    assert.deepEqual([drawn.length, ended], [broken ? 2 : 3, undefined]);
    for (let i = 1; i < answers.length; i++) { answers[i](); await wait(); }
    await done;
    assert.deepEqual([drawn.length, ended], broken ? [2, '그리지 못함'] : [4, '끝']);
  }
});

test('평면도를 그리지 못하면 준비가 끝난 것으로 넘기지 않는다', async () => {
  const { prepareBattlePlans, tiles } = plans();
  tiles.get('0_0').state = 'gone';
  await assert.rejects(prepareBattlePlans(at(0, 0), undefined, schedule), /근거리 지면/);
});

test('첫 화면의 로딩, 투입, 주소로 바로 연 전투가 모두 전투 셰이더를 엮기 전에 평면도를 올린다', async () => {
  const order = (text, ...calls) => calls.reduce((last, call) => { const next = text.indexOf(call, last); assert.ok(next >= last && next >= 0, call); return next; }, 0);
  const [entry, stage, warm, world] = await Promise.all(['battle/on-map/entry', 'battle/on-map/stage', 'battle/on-map/warm', 'world-real/tile-staging'].map(read));
  order(entry, 'await world.prepareBattlePlans(', 'await world.warmBattleScene(');
  order(piece(stage, 'async function arrive(', '\n  }\n'), 'flight.end()', 'warmth.stand()', 'await warmth.staged(');
  order(piece(warm, 'async staged(', '\n    },'), 'await world.prepareBattleView(', 'world.warmBattleScene(', 'world.film.render(');
  order(piece(stage, 'session.prepared.position(start, pose)', '\n  }'), 'await arrive(', 'else await warmth.staged(');
  order(warm.slice(warm.indexOf('world.prepareBattleView(first')), 'world.prepareBattleView(', 'world.warmBattleScene(');
  order(piece(world, 'async view(', '\n    },'), 'await ground.details(', 'await ground.plans(');
});
