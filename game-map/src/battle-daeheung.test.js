// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지) · 전차 위 말풍선(game-mode/README.md#전차-위-말풍선)
// 홍대입구 다음은 언제나 대흥동이다. 길의 차례, 도로, 방문 판정, 말풍선과 티커를 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { daeheung, hongdae, hongdaeFirst } from '../../src/shared/argos-course/order.mjs';
import { argosPlans, editStops, withFinal } from './battle/argos-plans.js';
import { argosRun } from './battle/argos-run.js';
import { euljiro, sillim } from './battle/argos-order.js';
import { createArgos } from './battle/argos/state.js';
import { layPages } from './battle/argos/talk.js';
import more from './battle/copy/more/list.json' with { type: 'json' };
import { decodeRoads } from './battle/navigation-data.js';
import { dongGrid } from './battle/navigation-dongs.js';
import { cityGraph, cityRoute, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { overRing } from './battle/navigation-ring.js';
import avoid from './battle/navigation-avoid.json' with { type: 'json' };
import { operationStops, restoreStops, stopToRoad } from './battle/operation-plan.js';
import { routeDraft } from './battle/operation/draft.js';
import { epsg5186 } from './mapped/tile-index.js';
import { argos as de } from './shared/copy/de.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as ko } from './shared/copy/ko.js';

const read = path => gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/' + path, import.meta.url)));
const raw = decodeRoads(read('roads.bin.gz')), net = cityGraph(raw), [west, north] = raw.grid;
const argos = argosPlans({ point(lon, lat) { const [x, y] = epsg5186(lon, lat); return [x - west, north - y]; } });
const byId = new Map(argos.candidates.map(place => [place.id, place])), ids = stops => stops.map(stop => stop.id ?? stop.name);
const [H, D, E, F] = [hongdae, daeheung, euljiro, sillim].map(id => byId.get(id));
const spot = { at: [3, 4], name: '찍은 곳' };

/** 홍대입구가 있으면 바로 다음이 대흥동이고, 둘은 함께 있고, 끝은 신림동이다. */
function follows(stops, label) {
  const order = ids(stops), h = order.indexOf(hongdae), d = order.indexOf(daeheung);
  assert.equal(order.at(-1), sillim, label);
  assert.equal(new Set(order).size, order.length, label);
  assert.ok(h < 0 ? d < 1 : d === h + 1, `${label}: ${order}`);
  return order;
}

test('경유지를 찍고 빼고 끌어도 홍대입구 바로 다음은 대흥동이고 끝은 신림동이다', () => {
  for (const plan of argos.plans) follows(plan.stops, plan.id);
  let seed = 11;
  const random = n => (seed = seed * 16807 % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    let stops = withFinal(round % 3 ? argos.plans[round % 3].stops : [], argos);
    for (let i = 0; i < 25; i++) {
      const act = random(4), at = random(stops.length);
      stops = withFinal(act === 0 ? [...stops, argos.candidates[random(argos.candidates.length)]] : editStops(stops, at, act === 1 ? -1 : random(stops.length)), argos);
      follows(stops, `${round}-${i}`);
    }
  }
});

test('짝의 하나를 찍거나 빼거나 옮기면 다른 하나도 따라간다', () => {
  const itaewon = byId.get('itaewon'), order = [E, itaewon, H, D, F];
  assert.deepEqual(ids(withFinal([E, D], argos)), ids([E, H, D, F]));
  assert.deepEqual(ids(withFinal([E, H, itaewon], argos)), ids([E, H, D, itaewon, F]));
  for (const gone of [2, 3]) assert.deepEqual(ids(withFinal(editStops(order, gone, -1), argos)), ids([E, itaewon, F]));
  for (const moved of [2, 3]) assert.deepEqual(ids(withFinal(editStops(order, moved, 0), argos)), ids([H, D, E, itaewon, F]));
  // 홍대입구를 마친 뒤에는 무엇을 고쳐도 대흥동이 먼저다.
  for (const stops of [[], [itaewon], [itaewon, D]]) assert.equal(ids(withFinal(stops, argos, true))[0], daeheung);
});

test('작전 화면의 네 길과 저장한 옛 길도 같은 차례다', () => {
  for (const origin of argos.candidates) {
    const draft = routeDraft({ argos, initial: origin });
    const check = label => { for (const { id, stops } of draft.plans()) assert.ok(origin.id === hongdae ? ids(stops)[0] === daeheung : follows(stops, `${origin.id} ${id} ${label}`)); };
    check('처음');
    draft.select('custom');
    for (const place of argos.candidates) { draft.pick(place); check('+' + place.id); }
    for (const place of argos.candidates) { draft.pick(place); check('-' + place.id); }
  }
  // 대흥동이 없던 때 저장한 길, 모르는 이름이 든 길도 오류 없이 이어진다.
  assert.deepEqual(ids(restoreStops([hongdae, sillim], E, argos)), ids([H, D, F]));
  assert.deepEqual(ids(restoreStops(['busan', spot, hongdae, 'itaewon', sillim], E, argos)), ['찍은 곳', hongdae, daeheung, 'itaewon', sillim]);
  assert.deepEqual(ids(restoreStops([daeheung, sillim], { id: undefined, at: [0, 0] }, argos)), ids([D, F]));
  assert.deepEqual(hongdaeFirst([euljiro, 'itaewon', sillim]), [euljiro, 'itaewon', sillim]);
});

/** 두 점 사이를 20m보다 촘촘히 나눈다. */
const dense = path => path.flatMap((b, i) => { if (!i) return [b]; const a = path[i - 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20); return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n]); });
const near = (path, place) => dense(path).some(([x, z]) => Math.hypot(x - place.at[0], z - place.at[1]) <= place.radiusM);
const ring = avoid.daeheung.map(([x, y]) => [x - west, north - y]);
const enters = path => path.some((b, i) => i && overRing(path[i - 1], b, ring));

test('비켜 가는 경계는 법정동 대흥동과 같고 장소의 반경은 그 안이다', () => {
  const data = JSON.parse(read('dongs.json.gz')), id = data.names.indexOf('대흥동'), dongs = dongGrid(data, [0, 0]);
  let x = 0, z = 0;
  const border = data.borders[id][0].reduce((points, step, i) => { if (i % 2) { z += step; points.push([x, z]); } else x += step; return points; }, []);
  assert.deepEqual(avoid.daeheung, border.map(([x, z]) => [Math.round(x + west), Math.round(north - z)]));
  assert.ok(dongs.inside(...D.at, id, D.radiusM), '지도에 대흥동이라고 뜨는 곳에서만 들른다');
});

test('어디서 출발해도 홍대입구에 가기 전에는 대흥동을 지나지 않는다', () => {
  for (const origin of argos.candidates) if (origin !== H && origin !== D) {
    const from = roadOrigin(net, origin.at), path = [from, ...cityRoute(net, from, H.at)];
    assert.ok(!enters(path) && !near(path, D), origin.name);
  }
  for (const { id, stops } of argos.plans) {
    const from = roadOrigin(net, stops[0].at), { paths } = routeLegs(net, from, stops.slice(1).map(stopToRoad)), at = stops.indexOf(H);
    const before = [from, ...paths.slice(0, at).flat()];
    assert.ok(!enters(before) && !near(before, D), id);
    assert.ok(near([paths[at - 1].at(-1), ...paths[at]], D), id + ' 홍대입구 다음은 대흥동이다');
  }
});

test('대흥동에서 신림동은 홍대입구로 되돌아가지 않고 마포대교로 강을 건넌다', () => {
  const path = cityRoute(net, D.at, F.at), length = path.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0, 0);
  assert.ok(Math.max(...dense(path).map(([, z]) => D.at[1] - z)) < 400, '북쪽으로 되돌아가지 않는다');
  assert.ok(!near(path, H));
  assert.ok(Math.abs(length - 10562) < 60, String(length));
});

test('이번 회차에 홍대입구를 마쳐야 대흥동에 들른 것으로 센다', () => {
  const [h, d] = [H, D].map((place, i) => ({ ...place, at: [i * 5000, 0] })), end = { ...F, at: [9000, 0] };
  for (const manual of [false, true]) {
    const events = [], run = argosRun([h, d, end], undefined, (_, event) => events.push([event.id, event.phase]));
    const stand = (x, ms, goal) => run.update(x, 0, ms, goal, x === goal.at[0], x === goal.at[0], manual);
    stand(5000, 0, end); stand(5010, 500, end);
    assert.deepEqual(events, [], '먼저 들어서면 아무것도 나오지 않는다');
    assert.equal(run.scanned(daeheung), false);
    stand(0, 1000, h); stand(0, 9000, h); stand(2000, 9500, d);
    events.length = 0;
    stand(5000, 10000, d);
    assert.deepEqual(events, [[daeheung, 'enter'], [daeheung, 'scanned']]);
    assert.equal(run.progress.visits[daeheung], 1);
    // 다음 회차에는 다시 홍대입구부터다.
    stand(8000, 11000, end); run.lap('short'); events.length = 0;
    stand(5000, 20000, end);
    assert.deepEqual(events, []);
  }
});

const languages = Object.entries({ ko, en, ja, de }), situation = 'RADIO_DAEHEUNG_ARSENAL';
const told = [ko.radio[situation], ...more.filter(item => item.situation === situation).map(item => ko.radio[item.id])];

test('대흥동의 기록과 티커 셋, 뒤의 두 줄은 네 언어에 있고 두 줄은 머리줄 없이 한 장이다', () => {
  assert.equal(told.length, 3);
  for (const [lang, copy] of languages) {
    assert.equal(copy.places[daeheung].length, 6, lang);
    for (const room of [60, 150, 240]) {
      const pages = layPages(copy.echoes[daeheung], copy.who, { bare: true, whole: true }, room);
      if (room === 60 && pages.length > 1) continue;
      assert.equal(pages.length, 1, `${lang} ${room}`);
      const [{ title, line }] = pages;
      assert.equal(title, '');
      assert.deepEqual(line.speakers, [copy.who.user, copy.who.sys], lang);
      assert.equal(line.text.split('\n').length, 2, lang);
    }
    for (const id of [situation, ...more.filter(item => item.situation === situation).map(item => item.id)]) assert.ok(copy.radio[id].channel && copy.radio[id].text, lang + id);
  }
});

/** 전투 하나. 말풍선 장과 티커가 열리고 닫힌 시각을 적는다. */
function battle() {
  const pages = [], tickers = [];
  let time = -20, signal;
  const game = createArgos({ storage: undefined, random: () => .4, view: {
    record() {}, logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkText() {}, radioText() {}, talkSignal(level) { if (level >= 0) signal ??= time; },
    talkOpen(title, line, index) { if (index < 0) return; pages.push({ at: signal ?? time, title, ...line }); signal = undefined; }, talkClose() { if (pages.length) pages.at(-1).end ??= time; },
    radioOpen(channel, text) { tickers.push({ at: time, channel, text }); }, radioClose() { tickers.at(-1).end = time; },
  } });
  game.start([]); game.deploy([], true);
  return { game, pages, tickers, until(end) { for (time += 20; time <= end; time += 20) game.step(time); time -= 20; }, now: () => time };
}
const lines = ko.echoes[daeheung][0].lines.map(([, text]) => text).join('\n');

test('대흥동에 들어서면 기록과 티커가 함께 나오고, 기록이 끝나면 티커가 흐르는 동안 두 줄이 잇따른다', () => {
  const f = battle(), aired = [];
  f.until(150_000);
  for (let round = 1; round <= 6; round++) {
    const from = f.now();
    f.game.place({ id: daeheung, phase: 'enter' }); f.game.place({ id: daeheung, phase: 'scanned' });
    // 급한 전투 무전이 줄지어 있어도 밀리지 않는다.
    for (let i = 0; i < 160; i++) { f.game.combat(['TANK_CRUSH', 'HELI_DOWN', 'AIR_KILL'][i % 3], 'USA'); f.until(f.now() + 1000); }
    const own = f.tickers.filter(item => item.at >= from && told.some(({ text }) => text === item.text));
    assert.equal(own.length, 1, `${round}회차 티커`);
    const [ticker] = own, echo = f.pages.find(page => page.at >= from && page.text === lines), log = f.pages.filter(page => page.at >= ticker.at && page.at < echo.at);
    assert.ok(Math.abs(log[0].at - ticker.at) <= 40, '기록의 첫 장이 티커와 함께 열린다');
    assert.ok(echo.at - log.at(-1).end <= 60, `기록이 끝난 직후다: ${echo.at - log.at(-1).end}ms`);
    assert.equal(echo.title, '');
    assert.ok(ticker.end >= echo.end && ticker.end - echo.end <= 60, `티커가 두 줄까지 흐른다: ${ticker.end - echo.end}`);
    aired.push(ticker.text);
    f.game.place({ id: daeheung, phase: 'leave' });
  }
  for (let i = 0; i < 4; i++) assert.equal(new Set(aired.slice(i, i + 3)).size, 3, `세 회차마다 셋이 한 번씩 나온다 ${aired.map(text => told.findIndex(item => item.text === text))}`);
});

test('전투를 멈추면 기다리던 티커도 닫힌다', () => {
  const f = battle();
  f.until(150_000);
  f.game.place({ id: daeheung, phase: 'enter' });
  f.until(170_000);
  assert.ok(told.some(({ text }) => text === f.tickers.at(-1).text) && f.tickers.at(-1).end === undefined);
  f.game.hush();
  f.until(200_000);
  assert.ok(f.tickers.find(({ text }) => told.some(item => item.text === text)).end < 200_000);
});
