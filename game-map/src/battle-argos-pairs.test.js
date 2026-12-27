// 정본: 전차 위 말풍선(game-mode/README.md#전차-위-말풍선). 사용자 원문이 묶어 둔 티커와 말풍선이 함께 나오는지 본다.
import assert from 'node:assert/strict';
import base from 'node:test';
import { createArgos } from './battle/argos/state.js';
import { layPages, tickerPages } from './battle/argos/talk.js';
import { argos as ko } from './shared/copy/ko.js';
import { loadTickerCopy } from './battle/copy/ticker.js';
import more from './battle/copy/more/list.json' with { type: 'json' };

// 짝은 티커가 한 장일 때와 휴대폰에서 여러 장으로 나뉠 때 모두 지켜야 한다. 나눌 때는 한 줄을 27자로 센다.
let paged = false, split = 0;
const test = (name, run) => { for (const phone of [false, true]) base(name + (phone ? ' · 나뉜 티커' : ''), t => { paged = phone; return run(t); }); };
const pages = (lines, how) => layPages(lines, ko.who, how).map(page => page.line.text);
/** 그 상황에서 낼 수 있는 모든 티커 문구. */
const said = situation => [ko.radio[situation].text, ...more.filter(item => item.situation === situation).map(item => ko.radio[item.id].text)];
const interrupt = pages(ko.radio.NEWS_CBC_NORTH_AMERICA.interrupt, { whole: true })[0];
const intercept = pages([ko.radio.STAGE_2.log], { whole: true })[0];
const replies = ko.replies.map(line => line.replace(/^>/, '').trim());
const named = /아르고스|\bargos\b/i;
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 40, `${label}: ${actual} != ${expected}`);

function store() {
  const data = new Map();
  return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}
/** 전투 하나. 티커가 열린 시각과 말풍선 한 벌이 열린 시각(전파 아이콘부터)을 적는다. */
function battle(storage, fresh) {
  const tickers = [], sets = [];
  let time = -20, pending, lay;
  const view = {
    record() {}, logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkText() {},
    talkSignal(level) { if (level >= 0) pending ??= time; },
    talkOpen(title, line, index) {
      if (index < 0) return;
      if (index === 0 || pending !== undefined) sets.push({ at: pending ?? time, pages: [] });
      pending = undefined;
      sets.at(-1)?.pages.push(line.text);
    },
    talkClose() { pending = undefined; },
    radioOpen(channel, text, cut) {
      tickers.push({ at: time, text });
      const parts = paged ? tickerPages(text, i => Math.floor(i / 27)) : [];
      if (parts.length > 1) { split++; lay = () => cut(parts); }
    },
    radioText() {},
    radioClose() { tickers.at(-1).end = time; },
  };
  const argos = createArgos({ storage, random: () => 0, view });
  argos.start([]);
  argos.deploy([], fresh);
  return {
    argos, tickers, sets,
    now: () => time,
    until(end, reading) { for (time += 20; time <= end; time += 20) { argos.step(time, reading); lay?.(); lay = undefined; } time -= 20; },
    place(id, phase = 'scanned') { argos.place({ id, phase }); },
    ticker: situation => tickers.filter(item => said(situation).includes(item.text)),
    bubble: page => sets.filter(set => set.pages.includes(page)),
  };
}

const places = [
  ['euljiro_3ga', 'RADIO_EULJIRO_STOP', ko.places.euljiro_3ga],
  ['hongdae_daeheung', 'NEWS_HONGDAE_WIRYE', ko.places.hongdae_daeheung],
  ['daeheung_dong', 'RADIO_DAEHEUNG_ARSENAL', ko.places.daeheung_dong, 3],
  ['han_river_park', 'RADIO_RIVER_CROSSING', ko.places.han_river_park],
  ['sinchon_yonsei_univ', 'NEWS_EUROPE_HAMBURG', ko.places.sinchon_yonsei_univ],
  ['itaewon', 'NEWS_EAST_SEA_GANGWON', ko.places.itaewon],
  ['gangnam_teheran', 'RADIO_GANGNAM_TEHERAN', ko.places.gangnam_teheran],
  ['anam_korea_univ', 'RADIO_ANAM_UNIV', ko.places.anam_korea_univ],
  ['samcheong_dong', 'RADIO_SAMCHEONG_CHEONGWADAE', ko.places.samcheong_dong],
  ['seongsu_dong', 'RADIO_SEONGSU_SNS_BREACH', ko.places.seongsu_dong],
  ['magok_district', 'RADIO_MAGOK_RD', ko.places.magok_district],
  ['hoegi_kyunghee_univ', 'RADIO_HOEGI_STALL', ko.places.hoegi_kyunghee_univ],
];
/** 말풍선 한 벌에만 있는 장. */
const own = lines => pages(lines).find(text => !text.includes('[파일 끝]') && text.length > 20);

function together(f, situation, lines, label) {
  const [ticker] = f.ticker(situation), [bubble] = f.bubble(own(lines));
  assert.ok(ticker, label + ' 티커');
  assert.ok(bubble, label + ' 말풍선');
  near(ticker.at, bubble.at, label);
}

for (const [id, situation, lines, perVisit = 1] of places) {
  test(`장소 기록과 무전이 함께 열린다: ${id} (첫 전투, 저장 뒤 다음 전투)`, () => {
    const storage = store();
    for (const [round, fresh] of [['첫 전투', true], ['다음 전투', false]]) {
      const f = battle(storage, fresh);
      // 앞선 장소 기록이 밀려 있고 말풍선 없는 단계 방송이 차례에 있어도 짝은 같이 열린다.
      f.until(100_000);
      f.argos.district('도봉구');
      f.place(id === 'magok_district' ? 'anam_korea_univ' : 'magok_district', 'enter');
      f.place(id);
      f.until(400_000);
      together(f, situation, lines, round);
      assert.equal(f.ticker(situation).length, f.bubble(own(lines)).length * perVisit, round + ' 한쪽만 나오지 않는다');
    }
  });
}

test('같은 작전에서 회차가 바뀌거나 같은 곳에 다시 들어서도 말풍선마다 무전이 나온다', () => {
  for (const [id, situation, lines, perVisit = 1] of places.filter(([id]) => id !== 'euljiro_3ga')) {
    const f = battle(store(), true);
    f.until(100_000);
    for (let round = 1; round <= 4; round++) {
      f.place(id, 'enter');
      f.until(round * 200_000);
      if (round % 2) f.place(id, 'leave'); else f.argos.loop(round);
    }
    const tickers = f.ticker(situation), bubbles = f.bubble(own(lines));
    assert.deepEqual([tickers.length, bubbles.length], [4 * perVisit, 4], id);
    for (const [i, bubble] of bubbles.entries()) near(tickers[i * perVisit].at, bubble.at, id);
  }
});

test('급한 전투 무전이 줄지어 있어도 떠 있는 방송 하나만 기다리고 짝이 나온다', () => {
  const f = battle(store(), true);
  f.until(150_000);
  const lands = ['USA', 'CHN', 'GER', 'RUS', 'JPN', 'KOR', 'GBR', 'FRA'];
  const fight = end => { for (let i = 0; f.now() < end; i++) { for (const trigger of ['TANK_CRUSH', 'HELI_DOWN', 'AIR_KILL', 'MAIN_GUN_ELEVATE', 'SQUAD_WIPE']) f.argos.combat(trigger, lands[i % 8]); f.until(f.now() + 500); } };
  fight(200_000);
  const at = f.now(), airing = f.tickers.at(-1);
  f.place('sinchon_yonsei_univ', 'enter');
  fight(260_000);
  const [ticker] = f.ticker('NEWS_EUROPE_HAMBURG');
  together(f, 'NEWS_EUROPE_HAMBURG', ko.places.sinchon_yonsei_univ, '신촌');
  assert.ok(ticker.at <= Math.max(at, airing.end) + 40, `${ticker.at - at}ms 뒤`);
});

test('기록 화면이나 큰 지도로 덮은 동안에는 짝이 기다렸다가 닫은 뒤 함께 나온다', () => {
  const f = battle(store(), true);
  f.until(150_000);
  f.place('sinchon_yonsei_univ', 'enter');
  f.until(180_000, true);
  assert.equal(f.ticker('NEWS_EUROPE_HAMBURG').length, 0);
  f.until(260_000);
  together(f, 'NEWS_EUROPE_HAMBURG', ko.places.sinchon_yonsei_univ, '신촌');
  assert.ok(f.ticker('NEWS_EUROPE_HAMBURG')[0].at >= 180_000);
});

test('신림동 조기 접근의 기록과 무전은 함께 한 번 나오고, 다음 전투에는 둘 다 나오지 않는다', () => {
  const storage = store(), first = battle(storage, true);
  first.place('sillim_dong');
  first.until(100_000);
  together(first, 'RADIO_SILLIM_EARLY', ko.early, '조기 접근');
  const next = battle(storage, false);
  next.place('sillim_dong');
  next.until(100_000);
  assert.equal(next.ticker('RADIO_SILLIM_EARLY').length, 0);
  assert.equal(next.bubble(own(ko.early)).length, 0);
});

test('신림동 최종 기록과 무전이 함께 열린다', () => {
  const f = battle(store(), true);
  f.place('euljiro_3ga');
  f.place('hongdae_daeheung');
  f.until(200_000);
  // 앞 방송이 막 나간 뒤에도 짝은 같이 열린다.
  f.argos.district('도봉구');
  f.until(201_000);
  f.place('sillim_dong');
  f.until(400_000);
  together(f, 'RADIO_SILLIM_RESET', ko.places.sillim_dong, '신림동');
});

test('이동 중에 떠오른 캐시 기록과 사이버사령부 무전이 함께 열린다', () => {
  const storage = store();
  for (const fresh of [true, false]) {
    // 연 기억 기록만 비워, 두 번째에도 같은 캐시를 다시 연다.
    const saved = JSON.parse(storage.getItem('lq:argos') ?? 'null');
    if (saved) storage.setItem('lq:argos', JSON.stringify({ ...saved, recalled: [] }));
    const f = battle(storage, fresh);
    // 무작위 값 0이면 기억은 차례대로 나오고 넷째가 vygotsky 캐시다.
    for (let i = 1; i <= 4; i++) {
      // 앞 방송이 막 나간 뒤에도 짝은 같이 열린다.
      if (i === 4) {
        f.argos.district('도봉구');
        f.until(301_000);
      }
      f.argos.travel(1400);
      f.until(i * 100_000);
    }
    together(f, 'NEWS_NSA_UTAH_BREACH', ko.memories.cache_vygotsky_nsa, '캐시');
  }
});

test('도하와 교량 기록은 무전과 함께 열린다', () => {
  const storage = store();
  const bridge = ko.water.bridge.map(line => typeof line === 'string' ? line.replace('{BRIDGE}', '성산대교') : line);
  for (const fresh of [true, false]) {
    const f = battle(storage, fresh);
    f.until(100_000);
    f.argos.water({ kind: 'river' });
    f.argos.water({ kind: 'bridge', name: '성산대교' });
    f.until(400_000);
    together(f, 'river', ko.water.river, '도하');
    together(f, 'bridge', bridge, '교량');
  }
});

test('CBC 뉴스는 고른 문구가 원문이 아니어도 1.5초 뒤 끼어들기 기록이 읽던 장을 멈추고 나온다', () => {
  const storage = store(), heard = [];
  for (const fresh of [true, false, false]) {
    const f = battle(storage, fresh);
    f.until(40_000);
    f.place('hongdae_daeheung');
    f.until(120_000);
    const [news] = f.ticker('NEWS_CBC_NORTH_AMERICA'), [bubble] = f.bubble(interrupt);
    heard.push(news.text);
    assert.ok(bubble, news.text);
    near(bubble.at, news.end + 1500, news.text);
  }
  assert.ok(heard.slice(1).every(text => text !== ko.radio.NEWS_CBC_NORTH_AMERICA.text));
});

test('운영 화면에서 더한 CBC 문구에도 끼어들기 기록이 따라 나온다', async t => {
  const send = items => loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ items }) }) });
  t.after(() => send([]));
  await send([
    ...['NEWS_CBC_NORTH_AMERICA', ...more.filter(item => item.situation === 'NEWS_CBC_NORTH_AMERICA').map(item => item.id)]
      .map(id => ({ id, situation: 'NEWS_CBC_NORTH_AMERICA', off: true })),
    { id: 'c-operator', situation: 'NEWS_CBC_NORTH_AMERICA', text: { ko: { channel: '채널', text: '더한 토론토 문구' } } },
  ]);
  const f = battle(store(), true);
  f.until(100_000);
  const news = f.tickers.find(item => item.text === '더한 토론토 문구');
  near(f.bubble(interrupt)[0].at, news.end + 1500, '더한 문구');
});

test('2단계 감청 무전은 고른 문구와 상관없이 감청 줄과 함께 열린다', () => {
  const storage = store(), heard = [];
  for (const fresh of [true, false]) {
    const f = battle(storage, fresh);
    f.until(100_000);
    for (const id of ['euljiro_3ga', 'hongdae_daeheung', 'han_river_park']) f.place(id);
    f.until(400_000);
    const [ticker] = f.ticker('STAGE_2'), [bubble] = f.bubble(intercept);
    heard.push(ticker.text);
    assert.ok(bubble, ticker.text);
    near(bubble.at, ticker.at, ticker.text);
  }
  assert.notEqual(heard[1], ko.radio.STAGE_2.text);
});

test('이름을 부른 티커가 끝나면 장소 기록을 읽는 중에도 바로 답한다', () => {
  const storage = store();
  for (const fresh of [true, false]) {
    const f = battle(storage, fresh);
    // 워싱턴(8초)은 화면이 돌아올 때, 하와이(95초)는 끝날 때 답한다.
    f.until(90_000);
    f.place('euljiro_3ga');
    f.place('hongdae_daeheung');
    f.until(200_000);
    const [hawaii] = f.ticker('NEWS_UN_HAWAII_SUMMIT');
    assert.match(hawaii.text, named);
    assert.ok(f.sets.some(set => replies.includes(set.pages[0]) && Math.abs(set.at - hawaii.end) <= 40), hawaii.text);
  }
});

base('나뉜 티커로 돌린 시험에서 실제로 나뉜 티커가 있다', () => assert.ok(split > 20, String(split)));
