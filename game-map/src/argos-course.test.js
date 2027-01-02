import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { courseErrors, courseFrom, defaults, limits, storedCourse } from '../../src/shared/argos-course/contract.mjs';
import { kilometres, planLengths, planMetres } from '../../src/shared/argos-course/lengths.mjs';
import { publishedContent } from '../../src/shared/published.mjs';
import { argosPlans, autoPlan, routeDistance } from './battle/argos-plans.js';
import { roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { defaultOrigin, operationClock, operationStops, stopToRoad } from './battle/operation-plan.js';
import { kinds, waveLevel } from './battle/course-waves.js';
import { argosLegs, argosRoads, legsFile, legsText } from '../tools/battle-argos-legs.mjs';

const count = group => kinds.map(kind => group.filter(unit => unit === kind).length);
const changed = edit => { const course = structuredClone(defaults); edit(course); return course; };

test('기본값이 게임이 쓰는 길·대기 시간·웨이브와 같다', () => {
  const argos = argosPlans({ point: (x, z) => [x, z] });
  assert.deepEqual(defaults.plans, Object.fromEntries(argos.plans.map(plan => [plan.id, plan.stops.map(stop => stop.id)])));
  assert.equal(defaultOrigin(argos).id, defaults.origin);
  assert.equal(autoPlan(argos.plans, { count: 0 }).id, defaults.autoPlan);
  assert.equal(operationClock(0).read(0), defaults.autoSeconds);
  assert.deepEqual(defaults.waves, [1, 2, 3, 4, 5, 6].map(number => {
    const { groups: [first, second], slots, health } = waveLevel(number);
    return { first: count(first), second: count(second), slots, health };
  }));
  // 게임이 준비하는 사본은 마지막 난이도의 편성만큼이다.
  assert.deepEqual(limits.kinds, defaults.waves.at(-1).first.map((n, i) => n + defaults.waves.at(-1).second[i]));
  assert.deepEqual(courseErrors(defaults), []);
});

test('틀린 칸을 저장하지 않고 칸 이름을 알린다', () => {
  for (const [field, edit] of [
    ['origin', course => { course.origin = 'sillim_dong'; }], ['autoPlan', course => { course.autoPlan = 'custom'; }],
    ['autoSeconds', course => { course.autoSeconds = 4; }], ['autoSeconds', course => { course.autoSeconds = 10.5; }],
    ['plans.short', course => { course.plans.short = ['euljiro_3ga', 'sillim_dong']; }],
    ['plans.short', course => { course.plans.short = ['euljiro_3ga', 'itaewon', 'sillim_dong']; }],
    ['plans.long', course => { course.plans.long.reverse(); }],
    ['plans.middle', course => { course.plans.middle.splice(1, 0, 'hongdae_daeheung'); }],
    ['plans.middle', course => { course.plans.middle.splice(1, 0, 'busan'); }],
    ['plans.middle', course => { course.plans.middle = [...course.plans.short]; }],
    ['origin', course => { course.origin = 'daeheung_dong'; }],
    ['plans.short', course => { course.plans.short = ['euljiro_3ga', 'hongdae_daeheung', 'itaewon', 'sillim_dong']; }],
    ['plans.short', course => { course.plans.short = ['euljiro_3ga', 'daeheung_dong', 'hongdae_daeheung', 'sillim_dong']; }],
    ['plans.middle', course => { course.plans.middle = ['euljiro_3ga', 'hongdae_daeheung', 'itaewon', 'daeheung_dong', 'sillim_dong']; }],
    ['waves', course => { course.waves.pop(); }],
    ['waves.0', course => { course.waves[0].first = [0, 0, 0, 0]; }], ['waves.5', course => { course.waves[5].first[0] = 5; }],
    ['waves.1', course => { course.waves[1].second[1] = -1; }], ['waves.2', course => { course.waves[2].slots = 4; }],
    ['waves.3', course => { course.waves[3].health = 0; }],
  ]) assert.deepEqual(courseErrors(changed(edit)).map(error => error.field), [field], String(edit));
  for (const nothing of [undefined, null, 'x', [], {}]) assert.ok(courseErrors(nothing).length);
  assert.deepEqual(storedCourse({ ...changed(() => {}), later: 1 }), defaults);
});

test('게임은 맞는 칸을 쓰고 모르거나 틀린 칸은 기본값으로 둔다', () => {
  assert.deepEqual(courseFrom(undefined), defaults);
  const mixed = courseFrom({ origin: 'itaewon', autoSeconds: 'soon', later: { a: 1 }, plans: { short: ['x'], middle: ['euljiro_3ga', 'hongdae_daeheung', 'itaewon', 'sillim_dong'] },
    waves: [{ first: [1, 0, 0, 0], second: [1, 0, 0, 0], slots: 1, health: 2 }, { first: 'x' }] });
  assert.equal(mixed.origin, 'itaewon');
  assert.equal(mixed.autoSeconds, 10);
  // 대흥동이 없던 때 저장한 길에는 홍대입구 바로 다음에 대흥동이 들어간다.
  assert.deepEqual(mixed.plans, { ...defaults.plans, middle: ['euljiro_3ga', 'hongdae_daeheung', 'daeheung_dong', 'itaewon', 'sillim_dong'] });
  assert.deepEqual(mixed.waves[0].first, [1, 0, 0, 0]);
  assert.deepEqual(mixed.waves.slice(1), defaults.waves.slice(1));
  assert.deepEqual(courseFrom({ plans: { middle: defaults.plans.short } }).plans, defaults.plans, '길이 서로 같으면 세 길 모두 기본값이다');
});

test('받지 못하거나 늦거나 모양이 틀리면 없는 것으로 본다', async () => {
  const answer = (body, ok = true) => async () => ({ ok, json: async () => JSON.parse(body) });
  assert.deepEqual(await publishedContent('/x', { fetcher: answer('{"v":1,"content":{"origin":"itaewon"}}') }), { origin: 'itaewon' });
  // 노드의 AbortSignal.timeout 은 혼자서 프로세스를 붙들지 않는다.
  const hold = setTimeout(() => {}, 5000);
  for (const fetcher of [answer('{}', false), answer('<html>'), answer('null'), answer('{"content":"x"}'), async () => { throw new Error('끊김'); },
    (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))]) assert.equal(await publishedContent('/x', { fetcher, most: 20 }), undefined);
  clearTimeout(hold);
});

test('값을 받는 모듈은 한 번만 묻는다', async () => {
  const { course, courseReady } = await import('./battle/argos-course.js');
  let asked = 0;
  const fetcher = async () => { asked++; return { ok: true, json: async () => ({ content: { autoSeconds: 20 } }) }; };
  await Promise.all([courseReady({ fetcher }), courseReady({ fetcher })]);
  await courseReady({ fetcher });
  assert.equal(asked, 1);
  assert.equal(course.autoSeconds, 20);
  assert.doesNotMatch(readFileSync(new URL('./battle/argos-course.js', import.meta.url), 'utf8'), /setInterval|requestAnimationFrame/);
});

test('운영 화면의 길 거리가 게임의 작전 지도와 같다', () => {
  const roads = argosRoads(), { net, stops } = roads, byId = new Map(stops.map(stop => [stop.id, stop])), final = byId.get('sillim_dong');
  const ids = stops.map(stop => stop.id), argos = { candidates: stops, final }, origins = ids.filter(id => id !== final.id);
  assert.equal(legsText(argosLegs(roads)), readFileSync(legsFile, 'utf8'), 'node game-map/tools/battle-argos-legs.mjs 로 다시 만든다');
  let seed = 7;
  const random = n => (seed = seed * 16807 % 2147483647) % n;
  const orders = Object.values(defaults.plans).map(plan => [defaults.origin, plan]);
  for (let i = 0; i < 120; i++) {
    const rest = ids.filter(id => id !== 'euljiro_3ga' && id !== final.id).sort(() => random(2) - 0.5).slice(0, 1 + random(origins.length - 1));
    orders.push([origins[random(origins.length)], ['euljiro_3ga', ...rest, final.id]]);
  }
  for (const [origin, plan] of orders) {
    const from = byId.get(origin), game = routeLegs(net, roadOrigin(net, from.at), operationStops(plan.map(id => byId.get(id)), from, argos).map(stopToRoad)).metres, shown = planMetres(origin, plan);
    assert.ok(Math.abs(game - shown) < 1, `${origin} ${plan}: 게임 ${game}, 화면 ${shown}`);
  }
  assert.equal(kilometres(23456), routeDistance(23456));
});

test('다음 길보다 긴 길을 알린다', () => {
  assert.deepEqual(planLengths(defaults).map(({ over }) => over), [0, 0, 0]);
  const flipped = changed(course => { course.origin = 'seongsu_dong'; course.plans.short = ['euljiro_3ga', 'hongdae_daeheung', 'daeheung_dong', 'itaewon', 'sillim_dong']; });
  // 긴 길은 2027-01-03 마곡→신림동 구간의 3.9m 턱이 없어져 83.6km에서 83.4km가 됐다(battle-argos-navigation.test.js).
  assert.deepEqual(planLengths(flipped).map(({ id, metres, over }) => [id, kilometres(metres), over > 0]), [['short', '36.9km', true], ['middle', '32.4km', false], ['long', '83.4km', false]]);
  assert.deepEqual(courseErrors(flipped), []);
});
