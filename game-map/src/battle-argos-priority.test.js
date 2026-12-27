// 정본: [아르고스 문구](../../design/BATTLE-CANON.md#아르고스-문구). 티커의 순위와 새 문건 알림.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createArgos } from './battle/argos/state.js';
import rules from './battle/argos/rules.json' with { type: 'json' };
import more from './battle/copy/more/list.json' with { type: 'json' };
import { argos as ko } from './shared/copy/ko.js';

const kinds = new Map(), slots = new Map();
for (const [kind, list] of Object.entries({ news: rules.news, place: rules.linked, stage: rules.stages })) for (const { id } of list) {
  kinds.set(id, kind);
  for (const text of [ko.radio[id]?.text, ...more.filter(item => item.situation === id).map(item => ko.radio[item.id].text)]) if (text) slots.set(text, id);
}
/** 씨앗이 같으면 같은 차례인 난수. */
function dice(seed) { let s = seed; return () => (s = s * 48271 % 2147483647) / 2147483647; }
const lands = ['USA', 'JPN', 'CHN', 'RUS', 'GBR', 'FRA', 'GER'], lap = 19540, speed = 8, step = 50;
function battle(saved = new Map()) {
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) };
  const aired = [], unread = [], random = dice(7), chance = dice(77);
  let time = 0, open;
  const view = {
    record(kind, text) { if (kind === 'news' || text.startsWith('GNN')) argos.unread.filed('news'); }, unread(any) { unread.push(any); },
    logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkOpen() {}, talkText() {}, talkClose() {}, talkSignal() {}, radioText() {},
    radioOpen(channel, text) { aired.push(open = { at: time, text, slot: slots.get(text) }); }, radioClose() { open.end = time; },
  };
  const argos = createArgos({ storage, random, view });
  argos.start([]);
  argos.deploy([], !saved.has('lq:argos'), lap, false);
  const roll = perSecond => chance() < perSecond * step / 1000, land = () => lands[Math.floor(chance() * lands.length)];
  return {
    argos, aired, unread, saved, now: () => time,
    /** `busy` 는 1초에 격파하는 수다. 격파마다 상황 무전도 부른다. */
    run(seconds, busy = 0, each = () => {}) {
      for (const end = time + seconds * 1000; time < end;) {
        time += step;
        argos.travel(speed * step / 1000);
        if (busy && roll(busy)) {
          const country = land(), kind = chance();
          argos.combat('FIRST_ENGAGEMENT', country);
          if (kind > .8) argos.combat('AIR_KILL', country); else if (kind > .55) argos.combat('HELI_DOWN', country); else if (kind < .04) argos.combat('TANK_CRUSH', country);
          argos.killed(country);
        }
        if (busy && roll(.1)) argos.combat('MAIN_GUN_ELEVATE');
        if (busy && roll(.05)) argos.combat('BUILDING_COLLAPSE');
        each(time);
        argos.step(time);
      }
    },
  };
}
const last = list => list.at(-1);

test('싸움이 이어져도 뉴스는 정한 시각에 떠 있는 전투 무전을 닫고 나온다', () => {
  const f = battle();
  f.run(7.6);
  f.argos.combat('AIR_KILL', 'RUS');
  f.run(.3);
  assert.equal(last(f.aired).slot, undefined, '전투 무전이 떠 있다');
  f.run(.3);
  assert.equal(last(f.aired).slot, 'NEWS_INTRO_WASHINGTON');
  assert.ok(last(f.aired).at <= rules.news[0].atSec * 1000 + step);
});

test('말풍선과 짝인 방송은 떠 있는 급한 전투 무전을 닫고 바로 나온다', () => {
  const f = battle();
  f.run(30);
  f.argos.combat('HELI_DOWN', 'RUS');
  f.run(.1);
  assert.equal(last(f.aired).slot, undefined);
  const at = f.now();
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.argos.place({ id: 'euljiro_3ga', phase: 'scanned' });
  f.run(1.5);
  const said = f.aired.find(item => item.slot === 'RADIO_EULJIRO_STOP');
  assert.ok(said && said.at - at < 1500);
});

test('전투 무전은 뉴스와 단계 해설을 끊지 못한다', () => {
  const f = battle();
  f.run(600, 1.5);
  for (const item of f.aired) if (item.slot && item.end) assert.ok(item.end - item.at >= item.text.length * 60, item.slot);
});

test('급한 전투 무전끼리도 12초를 두고, 30초 넘게 기다린 것은 내지 않는다', () => {
  const f = battle();
  f.run(600, 1.5);
  const urgent = new Set(rules.combat.filter(item => item.override).flatMap(item => more.filter(each => each.situation === item.trigger).map(each => ko.radio[each.id].text)));
  const told = f.aired.filter(item => urgent.has(item.text));
  assert.ok(told.length > 10);
  for (let i = 1; i < told.length; i++) assert.ok(told[i].at - told[i - 1].at >= rules.urgentCooldownMs, `${i}`);
  // 뉴스가 떠 있는 동안 기다리다 지나간 격추는 나중에 되살아나지 않는다.
  const g = battle();
  g.run(60);
  g.argos.combat('AIR_KILL', 'RUS');
  g.run(.1);
  g.argos.combat('HELI_DOWN', 'RUS');
  const count = g.aired.length;
  g.argos.combat('TANK_CRUSH', 'RUS');
  g.run(11);
  assert.equal(g.aired.length, count);
});

test('쉬지 않고 싸우는 세 회차 모두 뉴스 18종과 장소 티커가 나온다', () => {
  const f = battle(), stops = rules.places.map(item => item.id), seconds = lap / speed;
  for (let n = 0; n < 3; n++) {
    const from = f.aired.length, start = f.now();
    if (n) { f.argos.loop(n); f.argos.routeSelected({ stops: ['을지로3가', '신림동'], km: lap / 1000, token: n }); }
    let k = 0;
    f.run(seconds, .8, time => {
      if (k < stops.length && time - start >= (k + .4) / stops.length * seconds * 1000) { const id = stops[k++]; f.argos.place({ id, phase: 'enter' }); f.argos.place({ id, phase: 'scanned' }); }
    });
    const slotsOf = new Set(f.aired.slice(from).map(item => item.slot));
    for (const { id } of rules.news) assert.ok(slotsOf.has(id), `${n + 1}회차 ${id}`);
    for (const { radio } of rules.places) if (radio) assert.ok(slotsOf.has(radio), `${n + 1}회차 ${radio}`);
  }
});

test('제로데이 장이나 뉴스가 새로 들어오면 알리고, 그 문건을 모두 보면 알림이 꺼진다', () => {
  const f = battle();
  assert.equal(last(f.unread), false, '처음에는 새 문건이 없다');
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.argos.place({ id: 'euljiro_3ga', phase: 'scanned' });
  f.run(5);
  assert.deepEqual([...f.argos.state.unreadChapters], [2]);
  assert.equal(last(f.unread), true);
  f.run(40);
  assert.equal(f.argos.state.unreadNews, true);
  f.argos.unread.seen(2);
  assert.equal(last(f.unread), true, '뉴스가 남았다');
  f.argos.unread.seen('news');
  assert.equal(last(f.unread), false);
});

test('보지 않은 새 문건은 다시 열어도 남고, 이 칸이 없던 저장은 모두 본 것이다', () => {
  const f = battle();
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.argos.place({ id: 'euljiro_3ga', phase: 'scanned' });
  f.run(5);
  f.argos.persist();
  const again = battle(new Map(f.saved));
  assert.equal(last(again.unread), true);
  assert.deepEqual([...again.argos.state.unreadChapters], [2]);
  const { unreadChapters, unreadNews, ...old } = JSON.parse(f.saved.get('lq:argos'));
  const before = battle(new Map([['lq:argos', JSON.stringify(old)]]));
  assert.equal(last(before.unread), false);
});
