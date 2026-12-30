// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지) · 전차 위 말풍선(game-mode/README.md#전차-위-말풍선)
// 홍대입구 다음은 언제나 대흥동이다. 길의 차례, 도로, 방문 판정, 말풍선과 티커를 본다.
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import original from '../../verification/battle-argos/daeheung.ko.json' with { type: 'json' };
import { speak } from './shared/copy/index.js';
import { isOwn } from './shared/copy/own.js';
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
  assert.deepEqual(argos.plans.map(plan => plan.stops.length), [4, 6, 13]);
  for (const plan of argos.plans) assert.ok(follows(plan.stops, plan.id).includes(hongdae));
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

// 회귀 기준은 2026-12-27에 받은 원고다. 게임이나 운영 화면의 기본값에서 다시 만들지 않는다.
test('한국어 구역 기록 8줄, 티커 3개와 후속 대화 2줄은 원고 순서와 화자까지 일치한다', () => {
  const lines = ko.places[daeheung];
  assert.deepEqual(lines, original.log);
  assert.deepEqual(lines.map(isOwn), [false, false, false, false, false, true, false, true]);
  assert.deepEqual(told.map(({ channel, text }) => ({ channel, text })), original.tickers);
  assert.deepEqual(ko.echoes[daeheung], [{ talk: '', lines: original.echo }]);
});

test('대흥동의 기록과 티커 셋, 뒤의 두 줄은 네 언어에 있고 두 줄은 머리줄 없이 한 장이다', () => {
  assert.equal(told.length, 3);
  for (const [lang, copy] of languages) {
    assert.equal(copy.places[daeheung].length, original.log.length, lang);
    for (const room of [64, 110].map(size => size / (['en', 'de'].includes(lang) ? .55 : 1))) {
      const pages = layPages(copy.echoes[daeheung], copy.who, { bare: true, whole: true }, room);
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
function battle(split) {
  const pages = [], tickers = [];
  let time = -20, signal;
  const game = createArgos({ storage: undefined, random: () => .4, view: {
    record() {}, logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkText() {}, radioText() {}, talkSignal(level) { if (level >= 0) signal ??= time; },
    talkOpen(title, line, index) { if (index < 0) return; pages.push({ at: signal ?? time, title, ...line }); signal = undefined; }, talkClose() { if (pages.length) pages.at(-1).end ??= time; },
    radioOpen(channel, text, lay) { tickers.push({ at: time, channel, text }); if (split) lay(split(text)); }, radioClose() { tickers.at(-1).end = time; },
  } });
  game.start([]); game.deploy([], true);
  return { game, pages, tickers, until(end) { for (time += 20; time <= end; time += 20) game.step(time); time -= 20; }, now: () => time };
}
const lines = ko.echoes[daeheung][0].lines.map(([, text]) => text).join('\n');

test('한 번 방문하면 세 티커가 차례로 나오고 마지막 티커와 구역 기록이 모두 끝나야 두 줄이 잇따른다', () => {
  const f = battle();
  f.until(150_000);
  for (let round = 1; round <= 6; round++) {
    const from = f.now();
    f.game.place({ id: daeheung, phase: 'enter' }); f.game.place({ id: daeheung, phase: 'scanned' });
    // 급한 전투 무전이 줄지어 있어도 세 티커 사이에 끼어들지 않는다.
    for (let i = 0; i < 160; i++) { f.game.combat(['TANK_CRUSH', 'HELI_DOWN', 'AIR_KILL'][i % 3], 'USA'); f.until(f.now() + 1000); }
    const own = f.tickers.filter(item => item.at >= from && told.some(({ text }) => text === item.text));
    assert.deepEqual(own.map(({ channel, text }) => ({ channel, text })), original.tickers, round + '회차 순서');
    const echoes = f.pages.filter(page => page.at >= from && page.text === lines);
    assert.equal(echoes.length, 1);
    const [echo] = echoes, log = f.pages.filter(page => page.at >= own[0].at && page.at < echo.at);
    assert.ok(Math.abs(log[0].at - own[0].at) <= 40, '기록의 첫 장이 티커와 함께 열린다');
    assert.equal(own[0].end, own[1].at);
    assert.equal(own[1].end, own[2].at);
    assert.deepEqual(f.tickers.slice(f.tickers.indexOf(own[0])).filter(item => item.at < echo.end), own);
    assert.ok(own[2].end >= log.at(-1).end, '구역 기록을 다 읽기 전에 마지막 채널이 사라지지 않는다');
    const after = echo.at - own[2].end;
    assert.ok(after >= 0 && after <= 40, '기록과 마지막 티커 모두 닫힌 뒤 ' + after + 'ms');
    assert.equal(echo.title, '');
    assert.deepEqual(echo.speakers, [ko.who.user, ko.who.sys]);
    f.game.place({ id: daeheung, phase: 'leave' });
  }
});

test('전투를 멈추면 그 방문에서 남은 티커와 후속 대화를 취소한다', () => {
  const f = battle();
  f.until(150_000);
  f.game.place({ id: daeheung, phase: 'enter' });
  while (f.now() < 200_000 && f.tickers.at(-1)?.text !== told[1].text) f.until(f.now() + 20);
  assert.equal(f.tickers.at(-1).text, told[1].text);
  const stopped = f.now(), second = f.tickers.at(-1);
  f.game.hush();
  f.until(stopped + 80_000);
  assert.equal(second.end, stopped);
  assert.ok(!f.tickers.some(item => item.text === told[2].text));
  assert.ok(!f.pages.some(page => page.text === lines));
});

test('네 언어에서 좁은 화면의 각 티커가 여러 장이어도 세 번째 채널을 다 읽은 뒤에만 말풍선을 잇는다', async t => {
  const { document, dispatchEvent } = globalThis;
  globalThis.document ??= { querySelectorAll: () => [] };
  globalThis.dispatchEvent ??= () => true;
  t.after(async () => {
    await speak('ko');
    if (!document) delete globalThis.document;
    if (!dispatchEvent) delete globalThis.dispatchEvent;
  });
  for (const [lang, copy] of languages) {
    await speak(lang);
    const f = battle(text => text.match(/[\s\S]{1,26}/g));
    f.until(150_000);
    f.game.place({ id: daeheung, phase: 'enter' });
    f.game.place({ id: daeheung, phase: 'scanned' });
    f.until(310_000);
    const expected = [situation, ...more.filter(item => item.situation === situation).map(item => item.id)].map(key => copy.radio[key]);
    const heard = f.tickers.filter(item => expected.some(({ text }) => text === item.text));
    assert.deepEqual(heard.map(item => item.channel), expected.map(item => item.channel), lang);
    const echoes = f.pages.filter(page => page.text === copy.echoes[daeheung][0].lines.map(([, text]) => text).join('\n'));
    assert.equal(echoes.length, 1, lang);
    assert.ok(heard[2].end <= echoes[0].at && echoes[0].at - heard[2].end <= 40, lang);
    assert.deepEqual(echoes[0].speakers, [copy.who.user, copy.who.sys], lang);
  }
});
