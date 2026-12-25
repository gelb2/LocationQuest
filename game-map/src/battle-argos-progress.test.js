// 정본: 진행률 뉴스(game-mode/README.md#진행률-뉴스). 원문의 진행률과 짧은 길·긴 길에서 나오는 시각을 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createArgos } from './battle/argos/state.js';
import rules from './battle/argos/rules.json' with { type: 'json' };
import { argos as ko } from './shared/copy/ko.js';
import { loadTickerCopy, tickerPlan } from './battle/copy/ticker.js';
import more from './battle/copy/more/list.json' with { type: 'json' };

// 을지로3가에서 잰 가장 짧은 길과 가장 긴 길(m), 전차의 자동 주행 속도(tank/steering.js maxFwd, m/s).
const routes = { short: 19540, long: 78389 }, speed = 8.4;
const progress = rules.news.filter(item => item.atProgress !== undefined).sort((a, b) => a.atProgress - b.atProgress);
const news = [...rules.news.filter(item => item.atProgress === undefined), ...progress];
const original = [
  ['NEWS_EXPERT_PRE_DRIFT', .08, 180], ['NEWS_DOD_ZERODAY_PAYLOAD', .2, 540], ['NEWS_CYBER_UNPATCHABLE', .32, 960], ['NEWS_PENTAGON_TANK_DISPATCH', .44, 1620],
  ['NEWS_LINGUIST_MIRROR_LOOP', .56, 2400], ['NEWS_AI_MODEL_COLLAPSE_PANEL', .68, 3180], ['NEWS_DOD_DECLASSIFY_MEMO', .8, 4020], ['NEWS_PHILOSOPHY_IDENTITY', .92, 4620],
];

/** 뉴스 상황마다 낼 수 있는 문구. 원문이 없는 일곱 상황은 더한 문구만 있다. */
const texts = news.flatMap(({ id }) => [id, ...more.filter(item => item.situation === id).map(item => item.id)]
  .filter(key => ko.radio[key]).map(key => ({ id, ...ko.radio[key] })));

function store() {
  const data = new Map();
  return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}
/** 전투 하나. 나온 뉴스의 상황과 시각(초)을 적는다. */
function battle({ storage = store(), fresh = true, metres } = {}) {
  const shown = [];
  let time = -100, channel, seen;
  const view = {
    record() {}, logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkOpen() {}, talkText() {}, talkClose() {}, talkSignal() {},
    radioOpen(name) { channel = name; seen = false; }, radioClose() {},
    radioText(text) {
      if (seen) return;
      // 처음 찍힌 글자만으로는 가리기 어려워 채널과 본문 앞머리로 찾는다.
      const item = texts.find(said => said.channel === channel && said.text.startsWith(text));
      if (item && text.length > 6) { seen = true; shown.push({ id: item.id, at: time / 1000 }); }
    },
  };
  const argos = createArgos({ storage, random: () => 0, view });
  argos.start([]);
  argos.deploy([], fresh, metres);
  return {
    argos, shown, storage,
    ids: () => shown.map(item => item.id),
    time: () => time / 1000,
    /** `seconds` 동안 `pace` 로 달린다. */
    drive(seconds, pace = speed) {
      for (let i = 0; i < seconds * 10; i++) { time += 100; argos.step(time); if (pace) argos.travel(pace / 10); }
    },
  };
}
const arrival = metres => Math.ceil(metres / speed);

test('진행률 뉴스 8종의 진행률·폴백 초·이름 부름은 원문 그대로이고, 사이의 일곱 칸은 기존 뉴스가 채운다', () => {
  for (const [id, atProgress, atSec] of original) {
    const item = rules.news.find(rule => rule.id === id);
    assert.deepEqual([item.atProgress, item.atSec], [atProgress, atSec], id);
    assert.equal(Boolean(item.callsArgos), ko.radio[id].text.includes('아르고스'), id);
  }
  assert.deepEqual(progress.map(item => item.atProgress), [.08, .14, .2, .26, .32, .38, .44, .5, .56, .62, .68, .74, .8, .86, .92]);
  const plan = tickerPlan();
  assert.equal(plan.timeline.length, 3);
  assert.deepEqual(plan.progressTimeline.map(item => item.slot), progress.map(item => item.id));
});

for (const [name, metres] of Object.entries(routes)) {
  test(`${name} 길: 뉴스 18개가 차례대로 한 번씩, 진행률 15개가 도착 전에 나온다`, t => {
    const f = battle({ metres });
    f.drive(arrival(metres));
    const told = f.shown.filter(item => progress.some(rule => rule.id === item.id));
    t.diagnostic(told.map(item => `${item.id} ${Math.floor(item.at / 60)}:${String(Math.floor(item.at % 60)).padStart(2, '0')}`).join(' | '));
    assert.deepEqual(f.ids(), news.map(item => item.id));
    for (const item of told) assert.ok(item.at >= metres * progress.find(rule => rule.id === item.id).atProgress / speed - 1, item.id);
  });
}

// 44% 뉴스와 50% 뉴스 사이의 자리.
const half = routes.short * .47;

test('목적지를 바꾸거나 같은 길을 다시 알려도 진행률은 이어지고, 토큰이 붙은 다음 바퀴의 길은 0에서 잰다', () => {
  const f = battle({ metres: routes.short });
  f.drive(half / speed);
  const before = f.ids().length, travelled = f.argos.state.routeTravelledM;
  f.argos.routeSelected({ stops: ['신림동'], km: (routes.short - half) / 1000 });
  assert.equal(f.argos.state.routeTravelledM, travelled);
  assert.ok(Math.abs(f.argos.state.routeTotalM - routes.short) < 20);
  f.drive(30, 0);
  assert.equal(f.ids().length, before);
  f.argos.routeSelected({ stops: ['신림동'], km: 10, token: 1 });
  assert.deepEqual([f.argos.state.routeTravelledM, f.argos.state.routeTotalM], [0, 10000]);
  f.argos.loop(1);
  assert.equal(f.argos.state.routeTravelledM, 0);
});

test('이어하기는 진행률을 이어 가고 이미 나온 뉴스를 다시 내지 않는다', () => {
  const first = battle({ metres: routes.short });
  first.drive(half / speed);
  first.argos.persist();
  const saved = first.argos.state.routeTravelledM;
  const next = battle({ storage: first.storage, fresh: false, metres: routes.short - saved });
  assert.equal(next.argos.state.routeTravelledM, saved);
  assert.ok(Math.abs(next.argos.state.routeTotalM - routes.short) < 1);
  next.drive((routes.short - saved) / speed);
  // 시작 뉴스 셋은 다음 전투에 다시 나오는 기존 규칙이다. 진행률 뉴스는 이어서만 나온다.
  const all = [...first.ids(), ...next.ids()].filter(id => progress.some(item => item.id === id));
  assert.deepEqual(all, progress.map(item => item.id));
});

test('새 작전은 진행률을 0에서 시작한다', () => {
  const first = battle({ metres: routes.short });
  first.drive(half / speed);
  first.argos.persist();
  const next = battle({ storage: first.storage, fresh: true });
  assert.deepEqual([next.argos.state.routeTotalM, next.argos.state.routeTravelledM], [0, 0]);
});

test('경로가 없으면 적은 초에 내고, 그 뒤에 길을 받아도 같은 뉴스를 두 번 내지 않는다', () => {
  const f = battle();
  f.drive(1000, 0);
  const early = f.ids().filter(id => progress.some(item => item.id === id));
  assert.deepEqual(early, progress.filter(item => item.atSec <= 1000).map(item => item.id));
  f.argos.routeSelected({ stops: ['신림동'], km: 10 });
  f.drive(10000 / speed);
  assert.equal(new Set(f.ids()).size, f.ids().length);
  assert.equal(f.ids().length, news.length);
});

test('여러 지점을 한꺼번에 넘으면 22초 간격으로 하나씩 낸다', () => {
  const f = battle({ metres: 1000 });
  f.drive(100, 100);
  f.drive(600, 0);
  const told = f.shown.filter(item => progress.some(rule => rule.id === item.id));
  assert.deepEqual(told.map(item => item.id), progress.map(item => item.id));
  for (let i = 1; i < told.length; i++) assert.ok(told[i].at - told[i - 1].at >= rules.globalBroadcastCooldownMs / 1000, told[i].id);
});

test('급한 전투 무전과 통과 장소 무전이 끼어도 진행률 뉴스는 빠지거나 뒤바뀌지 않는다', () => {
  const f = battle({ metres: routes.short });
  const passed = ['gangnam_teheran', 'anam_korea_univ', 'samcheong_dong', 'seongsu_dong', 'magok_district', 'hoegi_kyunghee_univ'];
  for (let i = 0; i < 60; i++) {
    f.argos.combat('AIR_KILL', 'RUS');
    if (i % 10 === 0) f.argos.place({ id: passed[i / 10], phase: 'enter' });
    f.drive(arrival(routes.short) / 60);
  }
  f.drive(300);
  assert.deepEqual(f.ids().filter(id => progress.some(item => item.id === id)), progress.map(item => item.id));
});

test('운영 화면에 저장해 둔 문구에 진행률이 없어도 저장소 진행률을 쓰고, 0~1 밖의 값은 받지 않는다', async t => {
  const send = items => loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ items }) }) });
  t.after(() => send([]));
  const id = 'NEWS_EXPERT_PRE_DRIFT';
  for (const item of [{ id, situation: id, atSec: 200 }, { id, situation: id, atProgress: 7 }]) {
    await send([item]);
    const found = tickerPlan().progressTimeline.find(entry => entry.slot === id);
    assert.equal(found.atProgress, .08, JSON.stringify(item));
  }
});

const progressOf = f => f.ids().filter(id => progress.some(item => item.id === id));

test('70%에서 중단하고 재출격하면 새 길을 0%부터 재고, 뉴스는 제 진행률에서 나온다', () => {
  const f = battle({ metres: routes.short });
  f.drive(routes.short * .7 / speed);
  const before = progressOf(f), at = f.shown.length;
  f.argos.deploy([], false, routes.long, true);
  const { routeTotalM, routeTravelledM, nextProgressNews } = f.argos.state;
  assert.deepEqual([routeTotalM, routeTravelledM, nextProgressNews], [routes.long, 0, 0]);
  const from = f.time();
  f.drive(arrival(routes.long));
  const after = f.shown.slice(at).filter(item => progress.some(rule => rule.id === item.id));
  // 문구가 하나뿐인 뉴스는 작전에 한 번이고, 여럿인 뉴스는 다음 전투라 다시 나온다.
  const single = id => !more.some(item => item.situation === id);
  assert.deepEqual(after.map(item => item.id), progress.map(item => item.id).filter(id => !before.includes(id) || !single(id)));
  for (const item of after) assert.ok((item.at - from) * speed >= routes.long * progress.find(rule => rule.id === item.id).atProgress - 20, item.id);
});

test('긴 길로 도착한 뒤 짧은 길로 재출격하면 도착할 때 진행률이 100%다', () => {
  const f = battle({ metres: routes.long });
  f.drive(arrival(routes.long));
  f.argos.loop(1);
  f.argos.deploy([], false, routes.short, true);
  f.drive(routes.short / speed);
  assert.ok(Math.abs(f.argos.state.routeTravelledM / f.argos.state.routeTotalM - 1) < .01);
  // 길이를 모르는 재출격은 앞 회차의 길이를 쓰지 않는다.
  f.argos.deploy([], false, undefined, true);
  assert.deepEqual([f.argos.state.routeTotalM, f.argos.state.routeTravelledM], [0, 0]);
});
