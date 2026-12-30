// 정본: [만든 코스와 새 장소](../../design/BATTLE-CANON.md#만든-코스와-새-장소) · [지도 코스 조절](../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
// 이 파일의 시험은 코스가 셋으로 정해져 있던 b40510f8b 에서 모두 실패한다. own.mjs 가 없고, 게임은 받은 courses·places 칸을 버린다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { courseFrom as baseFrom, defaults as base, planIds } from '../../src/shared/argos-course/contract.mjs';
import { blankCourse, blankPlace, courseErrors, courseFrom, defaults, limits, openCourses, placeNames, placeSituation, placeSlot, storedCourse, withoutCourses } from '../../src/shared/argos-course/own.mjs';
import { situationOf, situations } from '../../src/shared/argos-copy/contract.mjs';
import { knowPlaces } from '../../src/shared/argos-copy/own-places.mjs';
import { applyTalk, fullTalk, slotOf, slots } from '../../src/shared/argos-copy/talk.mjs';
import sites from './battle/argos-places.json' with { type: 'json' };
import siteRows from '../../src/shared/argos-course/sites.json' with { type: 'json' };
import index from '../public/cities/seoul/tiles/index.json' with { type: 'json' };
import { argosPlans, autoPlan } from './battle/argos-plans.js';
import { course, courseReady } from './battle/argos-course.js';
import { readNavigationProgress } from './battle/argos-run.js';
import { createArgos } from './battle/argos/state.js';
import { addChoices } from './battle/command/choices.js';
import { argosCopy } from './battle/copy/argos.js';
import { loadTickerCopy, tickerPlan } from './battle/copy/ticker.js';
import { measured } from './battle/course-measure.js';
import { decodeRoads } from './battle/navigation-data.js';
import { dongGrid } from './battle/navigation-dongs.js';
import { cityGraph, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { routeDraft } from './battle/operation/draft.js';
import { defaultOrigin, operationStops, readOperation, restoreStops, stopToRoad } from './battle/operation-plan.js';
import { placeName, speak } from './shared/copy/index.js';

const hook = registerHooks({ load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context) });
await import('./shared/copy/language.fixture.js');
const { courseRoads } = await import('./battle/course-editor.js');
const { newDepartures } = await import('./battle/on-page/course-tiles.js');
const { operationFrame } = await import('./battle/operation.js');
hook.deregister();

const [euljiro, hongdae, daeheung, sillim] = ['euljiro_3ga', 'hongdae_daeheung', 'daeheung_dong', 'sillim_dong'];
const read = path => gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/' + path, import.meta.url)));
const net = cityGraph(decodeRoads(read('roads.bin.gz'))), dongs = dongGrid(JSON.parse(read('dongs.json.gz')), [0, 0]), frame = operationFrame(index);
/** 게임의 도로망 스레드(navigation-worker.js)와 같은 답. */
const network = { dongs: async () => dongs, async request({ from, plans }) { const snapped = roadOrigin(net, from); return { snapped, routes: plans.map(stops => routeLegs(net, snapped, stops)) }; } };
const roads = courseRoads({ roads: network, frame });

const halt = { id: 'own_place001', name: '시험 역', words: { en: 'Test Station' }, tier: 'CORE', coords: { lat: 37.5547, lng: 126.9707 }, radiusM: 300, scanSec: 4 };
const pass = { id: 'own_place002', name: '시험 다리', tier: 'PASS_THROUGH', coords: { lat: 37.5219, lng: 126.9245 }, radiusM: 300 };
for (const place of [halt, pass]) place.roadM = (await roads.spot([place.coords.lat, place.coords.lng])).roadM;
const stops = [euljiro, halt.id, hongdae, daeheung, pass.id, sillim];
const measuredLegs = (await roads.route({ origin: euljiro, stops, places: [halt, pass] })).legs;
const made = { id: 'own_course01', name: '시험 코스', words: { ja: '試験' }, shown: true, stops };
const given = (edit = () => {}) => { const content = structuredClone({ ...base, places: [halt, pass], courses: [made], hidden: [], legs: { [made.id]: measuredLegs } }); edit(content); return content; };
const sent = content => JSON.parse(JSON.stringify(storedCourse(content)));
const fields = edit => courseErrors(given(edit)).map(({ field }) => field);

test('운영 화면이 거리를 견주는 장소의 자리와 반경은 게임의 장소 목록과 같다', () => {
  assert.deepEqual(siteRows, sites.map(({ id, coords, radiusM }) => ({ id, coords, radiusM })), 'src/shared/argos-course/sites.json 을 게임의 목록으로 다시 적는다');
});
test('앞 판본은 그대로 읽히고, 더한 것이 없으면 저장하는 모양도 앞 판본과 같다', () => {
  assert.deepEqual(courseFrom(undefined), defaults);
  assert.deepEqual(courseFrom(base), defaults);
  assert.deepEqual(courseErrors(base), []);
  assert.deepEqual(storedCourse(courseFrom(base)), base);
  // 앞 판본의 저장본을 그 판의 게임과 똑같이 읽는다.
  for (const old of [{ origin: 'itaewon', autoSeconds: 20 }, { autoPlan: 'long', plans: { middle: [euljiro, hongdae, 'itaewon', sillim] } }, { plans: { middle: base.plans.short } }, { waves: 'x' }, 'x', null]) {
    assert.deepEqual(courseFrom(old), { ...baseFrom(old), places: [], courses: [], hidden: [], legs: {} }, JSON.stringify(old));
  }
});

test('만든 코스와 새 장소는 저장하고 읽어도 같고, 앞 판의 게임은 그 내용을 세 길로 읽는다', () => {
  assert.deepEqual(courseErrors(given()), []);
  const content = given(row => { row.autoPlan = made.id; row.hidden = ['long']; row.later = 1; row.places[0].later = 1; row.courses[0].words.en = ''; }), kept = sent(content);
  assert.deepEqual(courseErrors(content), []);
  const { places, courses, hidden, legs, autoPlan: auto } = courseFrom(kept);
  assert.deepEqual({ places, courses, hidden, legs, auto }, { places: [halt, pass], courses: [made], hidden: ['long'], legs: { [made.id]: measuredLegs }, auto: made.id });
  assert.equal('later' in kept || 'later' in kept.places[0], false);
  assert.deepEqual(openCourses(courseFrom(kept)).map(({ id }) => id), ['short', 'middle', made.id]);
  assert.deepEqual(baseFrom(kept), base);
});

test('틀린 코스와 장소를 저장하지 않고 칸 이름을 알린다', () => {
  for (const [expected, edit] of [
    [['own_course01.name'], row => { row.courses[0].name = ''; }], [['own_course01.name'], row => { row.courses[0].name = '짧은 길'; }],
    [['own_course01.words'], row => { row.courses[0].words = { en: 'x'.repeat(41) }; }], [['own_course01.shown'], row => { row.courses[0].shown = 'yes'; }],
    [['own_place001.name'], row => { row.places[0].name = '신촌'; }], [['own_place001.tier'], row => { row.places[0].tier = 'STOP'; }],
    [['own_place001.radiusM'], row => { row.places[0].radiusM = 119; }], [['own_place001.scanSec'], row => { row.places[0].scanSec = 0; }],
    [['own_place001.coords'], row => { row.places[0].roadM = 281; }], [['own_place001.coords'], row => { delete row.places[0].roadM; }],
    // 서울 밖으로 옮긴 장소는 그 코스의 거리도 다시 재야 한다.
    [['own_place001.coords', 'own_course01.stops'], row => { row.places[0].coords = { lat: 35.1, lng: 129 }; }],
    [['own_course01.stops'], row => { row.courses[0].stops = [euljiro, halt.id, sillim]; }],
    [['own_course01.stops'], row => { row.courses[0].stops = [euljiro, hongdae, halt.id, daeheung, pass.id, sillim]; }],
    [['own_course01.stops'], row => { row.courses[0].stops = [halt.id, euljiro, hongdae, daeheung, pass.id, sillim]; }],
    [['own_course01.stops'], row => { row.courses[0].stops[1] = 'own_gone0001'; }],
    [['own_course01.stops'], row => { row.legs = {}; }], [['own_course01.stops'], row => { row.legs[made.id][1] = 10; }],
    [['own_course01.stops'], row => { row.courses[0].stops = [...base.plans.short]; }],
    [['origin'], row => { row.origin = halt.id; }],
  ]) assert.deepEqual(fields(edit), expected, String(edit));
  const most = Array.from({ length: limits.places + 1 }, (_, i) => ({ ...blankPlace('own_many' + String(i).padStart(4, '0')), name: '자리 ' + i, coords: pass.coords, roadM: 10 }));
  assert.deepEqual(fields(row => { row.places.push(...most); }), ['places']);
});

test('게임에 보이는 코스가 하나는 남아야 하고, 자동 투입이 고르는 코스는 지우거나 숨기지 못한다', () => {
  assert.deepEqual(fields(row => { row.hidden = [...planIds]; row.autoPlan = made.id; }), []);
  assert.deepEqual(fields(row => { row.hidden = [...planIds]; row.courses[0].shown = false; }), ['courses']);
  assert.deepEqual(fields(row => { row.hidden = ['middle']; }), ['autoPlan']);
  assert.deepEqual(fields(row => { row.autoPlan = made.id; row.courses[0].shown = false; }), ['autoPlan']);
  assert.deepEqual(fields(row => { row.autoPlan = made.id; row.courses = []; }), ['autoPlan']);
  assert.match(courseErrors(given(row => { row.hidden = ['middle']; }))[0].message, /자동 투입/);
});

test('틀린 코스나 없어진 장소 하나 때문에 나머지를 버리지 않는다', () => {
  const second = { ...made, id: 'own_course02', name: '' };
  assert.deepEqual(courseFrom(given(row => { row.courses.push(second); })).courses, [made]);
  const lost = courseFrom(given(row => { row.places[1].radiusM = 9000; }));
  assert.deepEqual([lost.places, lost.courses[0].stops, lost.legs], [[halt], stops.filter(id => id !== pass.id), {}]);
  assert.equal(courseFrom(given(row => { row.autoPlan = 'own_gone0001'; })).autoPlan, 'middle');
  assert.equal(courseFrom(given(row => { row.autoPlan = 'own_gone0001'; row.hidden = ['middle']; })).autoPlan, 'short');
  assert.deepEqual(courseFrom(given(row => { row.hidden = [...planIds]; row.courses = []; })).hidden, []);
  for (const wrong of ['x', 7, null, {}, [null, 3, { id: 'x' }]]) assert.deepEqual(courseFrom({ ...base, places: wrong, courses: wrong, hidden: wrong, legs: wrong }), defaults, JSON.stringify(wrong));
  // 도로망이 바뀌어 끊긴 코스만 빠진다.
  const cut = withoutCourses(courseFrom(given(row => { row.autoPlan = made.id; })), [made.id]);
  assert.deepEqual([cut.courses, cut.autoPlan, cut.plans], [[], 'middle', base.plans]);
});

test('코스와 장소를 끝까지 채운 판본도 저장 상한 안이다', () => {
  const many = (count, name) => Array.from({ length: count }, (_, i) => name + String(i).padStart(4, '0')), name = '가'.repeat(limits.name), words = { en: 'é'.repeat(40), ja: 'あ'.repeat(40), de: 'ü'.repeat(40) };
  const ids = many(limits.places, 'own_spot'), whole = [...base.plans.long.slice(0, -1), ...ids, sillim];
  const content = { ...base, autoPlan: 'own_line0000', plans: { short: whole, middle: whole, long: whole }, hidden: planIds.slice(0, 2),
    places: ids.map(id => ({ ...halt, id, name, words, coords: { lat: 37.554712, lng: 126.970712 } })), courses: many(limits.courses, 'own_line').map(id => ({ id, name, words, shown: false, stops: whole })) };
  content.legs = Object.fromEntries([...planIds, ...content.courses.map(({ id }) => id)].map(id => [id, whole.slice(1).map(() => 10_000)]));
  // DB는 쉼표와 쌍점 뒤에 빈칸을 둔 글로 센다.
  const text = JSON.stringify(storedCourse(content)), bytes = Buffer.byteLength(text) + text.match(/[,:]/g).length;
  assert.ok(bytes <= limits.bytes, bytes + '바이트');
});

test('찻길까지의 거리와 코스의 거리는 게임의 도로망으로 재고, 서울 밖과 끊긴 길을 가린다', async () => {
  for (const { roadM, radiusM } of [halt, pass]) assert.ok(roadM >= 0 && roadM <= radiusM - limits.roadGap, String(roadM));
  assert.deepEqual(await roads.spot([37.41, 126.71]), { reason: 'outside' });
  assert.deepEqual(await courseRoads({ frame, roads: { dongs: async () => null } }).spot([37.5547, 126.9707]), { reason: 'lost' });
  // 작전 지도가 그 출발지에서 재는 거리와 같다.
  const candidates = [...roads.known, ...[halt, pass].map(roads.standing)], byId = new Map(candidates.map(place => [place.id, place]));
  for (const origin of [euljiro, 'itaewon']) {
    const from = byId.get(origin), goals = operationStops(stops.map(id => byId.get(id)), from, { candidates, final: byId.get(sillim) });
    const { legs, metres } = await roads.route({ origin, stops, places: [halt, pass] });
    assert.ok(Math.abs(metres - routeLegs(net, roadOrigin(net, from.at), goals.map(stopToRoad)).metres) < goals.length, origin);
    assert.deepEqual(legs, measuredLegs, '저장하는 구간은 언제나 을지로3가부터다');
  }
  const line = [{ id: euljiro, at: [0, 0], radiusM: 200 }, { ...halt, at: [1000, 0] }, { id: sillim, at: [3000, 0], radiusM: 200 }];
  assert.deepEqual(measured(line, [0, 0], { paths: [[[0, 0], [1000, 0]], [[3000, 0]]] }), { legs: [1000, 2000], metres: 3000 });
  assert.deepEqual(measured(line, [0, 0], { paths: [[[1000, 0]]] }), { cut: [halt.id, sillim] });
  assert.deepEqual(measured(line, [0, 0], { paths: [[[700, 0]], [[3000, 0]]] }), { off: halt.id });
});

// 아래는 받은 코스로 도는 게임이다. 코스는 페이지를 닫을 때까지 한 번만 받는다.
const playing = sent(given(row => { row.autoPlan = made.id; row.hidden = ['long']; row.courses.push({ ...blankCourse('own_course02'), name: '숨긴 코스', shown: false, stops: [euljiro, 'itaewon', hongdae, daeheung, sillim] }); }));
await courseReady({ fetcher: async () => ({ ok: true, json: async () => ({ content: playing }) }) });
const argos = argosPlans(frame), ids = list => list.map(({ id }) => id);
const storage = (values = {}) => { const kept = new Map(Object.entries(values)); return { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) }; };
const send = (talks, items = []) => loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ v: 1, revision: 1, items, talks }) }) });
globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => {};

test('작전 지도, 자동 투입, 다음 회차가 만든 코스와 새 장소를 함께 쓴다', () => {
  assert.deepEqual(argos.plans.map(({ id, own }) => [id, own]), [['short', false], ['middle', false], [made.id, true]]);
  assert.deepEqual(ids(argos.candidates), [...sites.map(({ id }) => id), halt.id, pass.id]);
  assert.deepEqual([halt, pass].map(({ id }) => argos.candidates.find(place => place.id === id).scanDurationMs), [4000, 0]);
  const draft = routeDraft({ argos, initial: defaultOrigin(argos) });
  assert.deepEqual([ids(draft.choices), draft.at], [['short', 'middle', made.id, 'custom'], 2]);
  assert.deepEqual(ids(draft.plans()[2].stops), stops.slice(1));
  assert.equal(autoPlan(argos.plans, { count: 0 }).id, made.id);
  // 새 장소만 못 들렀으면 그곳을 지나는 코스가 다음 회차다.
  const visits = Object.fromEntries(sites.map(({ id }) => [id, 1]));
  assert.equal(autoPlan(argos.plans, { count: 1, visits, lastPlan: 'short' }).id, made.id);
  assert.equal(autoPlan(argos.plans, { count: 2, visits: { ...visits, [halt.id]: 1, [pass.id]: 1 }, lastPlan: made.id }).id, 'short');
  // 새 장소에서 떠나도 홍대입구 다음은 대흥동이고 끝은 신림동이다.
  const from = argos.candidates.find(({ id }) => id === halt.id);
  for (const { stops } of argos.plans) { const order = ids(operationStops(stops, from, argos)); assert.equal(order[order.indexOf(hongdae) + 1], daeheung); assert.equal(order.at(-1), sillim); }
});

test('저장한 작전과 진행이 지운 코스나 장소를 가리켜도 이어 간다', () => {
  const origin = { id: 'itaewon', name: '이태원', at: [3, 4] }, keep = value => storage({ 'lq:argos-operation': JSON.stringify({ version: 1, origin, ...value }) });
  for (const plan of ['long', 'own_course02', 'own_gone0001']) {
    assert.deepEqual(readOperation(keep({ plan, stops: [euljiro, sillim] })), { version: 1, origin, plan: made.id, stops }, plan);
  }
  for (const plan of ['short', made.id, 'custom']) assert.deepEqual(readOperation(keep({ plan, stops: [hongdae, daeheung, sillim] })).stops, [hongdae, daeheung, sillim], plan);
  assert.deepEqual(ids(restoreStops([euljiro, 'own_gone0002', halt.id, sillim], origin, argos)), [euljiro, halt.id, sillim]);
  const known = new Map(argos.candidates.map(place => [place.id, place]));
  const progress = lastPlan => readNavigationProgress(storage({ 'lq-battle-argos': JSON.stringify({ count: 3, lastPlan, visits: { [halt.id]: 2, own_gone0002: 5 }, paid: [halt.id, 'own_gone0002'] }) }), known);
  assert.deepEqual([progress(made.id).lastPlan, progress('short').lastPlan, progress('long').lastPlan, progress('own_gone0001').lastPlan], [made.id, 'short', undefined, undefined]);
  assert.deepEqual([progress('long').count, { ...progress('long').visits }, progress('long').paid], [3, { [halt.id]: 2 }, [halt.id]]);
});

function battle() {
  const bubbles = [], aired = [], logs = [];
  let time = 0;
  const view = { record() {}, logOpen() {}, logLine() { logs.push(''); }, logText(text) { logs[logs.length - 1] = text; }, logClose() {}, talkOpen(title, { text }) { bubbles.push(text); }, talkText() {}, talkClose() {},
    radioOpen(channel, text) { aired.push(text); }, radioText() {}, radioClose() {} };
  const run = createArgos({ storage: storage(), random: () => 0, view, reboot() {} });
  return { bubbles, aired, logs, run, until(end) { for (; time <= end; time += 100) run.step(time); } };
}
const visit = act => { const f = battle(); f.until(1000); act?.(f.run); f.until(120_000); return f; };

test('글을 넣지 않은 새 장소에서는 빈 칸을 띄우지 않고, 넣은 말풍선과 티커만 나온다', async t => {
  t.after(() => send([]));
  const arrive = run => { run.place({ id: halt.id, phase: 'enter' }); run.place({ id: halt.id, phase: 'scanned' }); };
  await send([]);
  assert.equal(argosCopy().places[halt.id], undefined, '기본 글은 없다');
  assert.equal(tickerPlan().choose(placeSituation(halt.id), () => 0, [null]), undefined);
  const quiet = visit(), empty = visit(arrive);
  assert.deepEqual([empty.bubbles, empty.aired, empty.logs], [quiet.bubbles, quiet.aired, quiet.logs]);
  const talk = { id: 't-own-check', slot: placeSlot(halt.id), blocks: [{ kind: 'line', text: { ko: '> 시험으로 넣은 줄' } }] };
  const item = { id: 'c-own-check', situation: placeSituation(halt.id), text: { ko: { channel: '시험 채널', text: '시험으로 넣은 방송' } } };
  const counts = f => [f.bubbles.filter(text => text.includes('시험으로 넣은 줄')).length, f.aired.filter(text => text.includes('시험으로 넣은 방송')).length];
  for (const [talks, items, expected] of [[[talk], [item], [1, 1]], [[talk], [], [1, 0]], [[], [item], [0, 1]]]) {
    await send(talks, items);
    const f = visit(arrive);
    assert.deepEqual(counts(f), expected);
    assert.ok([...f.bubbles, ...f.aired].every(text => text && !text.includes('undefined')), f.bubbles.join('/'));
  }
});

test('이름은 고른 언어로 적고, 비운 언어에는 한국어를 적는다', async t => {
  t.after(() => speak('ko'));
  const shown = [];
  for (const tongue of ['ko', 'en', 'ja', 'de']) { await speak(tongue); shown.push([halt, pass, made].map(({ name }) => placeName(name))); }
  assert.deepEqual(shown, [['시험 역', '시험 다리', '시험 코스'], ['Test Station', '시험 다리', '시험 코스'], ['시험 역', '시험 다리', '試験'], ['시험 역', '시험 다리', '시험 코스']]);
});

test('구워 두지 않은 앞길만 더 받고, 더한 것이 없으면 아무것도 더 받지 않는다', () => {
  const reach = index.grid.size * 2.5, byId = new Map(argos.candidates.map(place => [place.id, place]));
  const plain = { candidates: argos.candidates.filter(({ id }) => id in placeNames), final: argos.final, plans: planIds.map(id => ({ id, stops: base.plans[id].map(stop => byId.get(stop)) })) };
  assert.deepEqual(newDepartures(plain, reach), []);
  const added = new Map(newDepartures(argos, reach).map(({ from, plans }) => [from.id, plans]));
  assert.ok(added.has(halt.id) && added.has(pass.id), '새 장소에서 떠날 수 있다');
  assert.deepEqual(added.get(euljiro).map(list => list[0].id), [halt.id]);
  const source = readFileSync(new URL('./battle/on-page/course-tiles.js', import.meta.url), 'utf8');
  assert.match(source, /if \(!departures\.length\) return \[\];\n\s+const roads = roadSession\(/, '더한 것이 없으면 도로망도 읽지 않는다');
  assert.match(readFileSync(new URL('./mapped/explorer.js', import.meta.url), 'utf8'), /prefetch\.battle\(signal\), prefetch\.courses\(map\.index, signal\)/, '첫 화면의 로딩에서 받는다');
});

test('명령 메뉴에는 앞의 코스 셋과 큰 지도만 놓고, 만든 코스를 고르면 그 코스로 간다', () => {
  const added = new Map(), followed = [], plans = [...argos.plans, { id: 'own_course09', label: '넷째 코스', own: true, stops: [] }], none = () => {};
  const navigation = { presets: [], set: none, plans, activePlan: 'own_course09', follow: plan => followed.push(plan.id), open: () => followed.push('큰 지도') };
  addChoices({ add: (direction, option) => added.set(direction, option) }, { field: {}, navigation, setTargetMode: none, targetMode: () => 'both', restore: none, pause: none, paused: none, archive: none });
  const menu = added.get('up');
  assert.deepEqual([menu.value(), menu.own], ['넷째 코스', true]);
  assert.deepEqual(Object.entries(menu.choices).map(([direction, { label, own }]) => [direction, label, own]),
    [['up', '짧은 길', false], ['right', '중간 길', false], ['down', '시험 코스', true], ['left', '큰 지도', undefined]]);
  menu.choices.down.run(); menu.choices.left.run();
  assert.deepEqual(followed, [made.id, '큰 지도']);
});

test('문구 화면의 자리 목록에 새 장소가 글 없이 나오고, 장소를 지우면 빠진다', () => {
  const before = [slots.length, situations.length], added = at => [slots.length - before[0], situations.length - before[1], at.map(({ id }) => [slotOf(placeSlot(id))?.label, situationOf(placeSituation(id))?.group])];
  for (let i = 0; i < 2; i++) knowPlaces([halt, pass]);
  assert.deepEqual(added([halt, pass]), [2, 2, [['시험 역', '장소와 기억'], ['시험 다리', '장소와 기억']]]);
  assert.deepEqual(applyTalk(fullTalk(undefined), { slot: placeSlot(halt.id), blocks: [{ kind: 'line', text: { ko: '> 시험 줄' } }] }, undefined).errors, []);
  knowPlaces([{ ...pass, name: '고친 이름' }]);
  assert.deepEqual(added([halt, pass]), [1, 1, [[undefined, undefined], ['고친 이름', '장소와 기억']]]);
  knowPlaces([]);
  assert.deepEqual(added([]), [0, 0, []]);
  for (const id of [halt.id, pass.id]) assert.match(placeSituation(id) + placeSlot(id), /^[A-Za-z0-9_]{1,80}$/);
});

test('운영 화면이 적는 장소 이름은 게임의 장소와 같다', () => {
  assert.deepEqual(Object.keys(placeNames).sort(), sites.map(({ id }) => id).sort());
  const editor = readFileSync(new URL('../../src/features/manage-argos-course/ui/ArgosCourseEditor.tsx', import.meta.url), 'utf8');
  for (const [id, name] of Object.entries(placeNames)) assert.ok(editor.includes(`${id}: '${name}'`), id);
  assert.equal(course.autoPlan, made.id);
});
