// 정본: 아르고스 문구(game-mode/README.md#아르고스-문구). 80분 분량의 문구, 새 상황, 나라, 급한 무전.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { createArgos } from './battle/argos/story.js';
import { lands, loadTickerCopy, tickerPlan } from './battle/copy/ticker.js';
import { waveRoster } from './battle/course-waves.js';
import { argos as ko } from './shared/copy/ko.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as de } from './shared/copy/de.js';
import rules from './battle/argos/rules.json' with { type: 'json' };
import list from './battle/copy/more/list.json' with { type: 'json' };

const packs = { ko, en, ja, de };
const original = readFileSync(new URL('./battle/argos/original/argos-ticker-80.txt', import.meta.url), 'utf8');

/** 원문 보관본의 상황, 나라 표시, 채널, 본문. */
function parse(source) {
  const items = [];
  let situation;
  for (const line of source.split('\n')) {
    const head = line.match(/^- ([A-Z0-9_]+):?\s*$/u);
    if (head) { situation = head[1]; continue; }
    const row = line.match(/^ {2}(?:\d\)|\[([A-Z]{3})\]) (.*)$/u);
    if (!row) continue;
    const at = row[2].indexOf(': ');
    items.push({ situation, land: row[1], channel: row[2].slice(0, at), text: row[2].slice(at + 2) });
  }
  return items;
}

// 대흥동의 둘은 보관본 뒤인 2026-12-27에 받은 원문이다. battle-daeheung.test.js 가 본다.
const later = new Set(['RADIO_DAEHEUNG_ARSENAL']);

test('원문 121개가 글자 그대로 한국어 판에 있고 네 언어가 모두 있다', () => {
  const source = parse(original), added = list.filter(item => item.source === 'original' && !later.has(item.situation));
  assert.equal(source.length, 121);
  assert.equal(added.length, 121);
  for (const [i, row] of source.entries()) {
    const { id, situation, countries } = added[i];
    assert.equal(situation, row.situation, id);
    // 방송사 이름은 보관본의 GNN 대신 CNN 으로 낸다(2026-12-26 사용자 지시).
    assert.equal(ko.radio[id].channel, row.channel.replace(/^GNN\b/, 'CNN'), id);
    assert.equal(ko.radio[id].text, row.text, id);
    if (row.land) assert.deepEqual(countries, [row.land], id);
    for (const [lang, pack] of Object.entries(packs)) {
      const said = pack.radio[id];
      assert.ok(said?.channel && said.text, `${lang} ${id}`);
      if (lang !== 'ko') assert.doesNotMatch(said.channel + said.text, /[가-힣]/u, `${lang} ${id}`);
      if (lang === 'en' || lang === 'de') assert.doesNotMatch(said.channel + said.text, /[ぁ-んァ-ン一-龯]/u, `${lang} ${id}`);
    }
  }
});

test('전투 무전에는 모두 게임의 나라 표기가 있다', () => {
  const units = new URL('../../game-mode/src/enemies/units/', import.meta.url);
  const game = new Set(readdirSync(units).filter(name => name.endsWith('.json')).map(name => JSON.parse(readFileSync(new URL(name, units))).country));
  assert.deepEqual([...game].sort(), [...lands].sort());
  const plan = tickerPlan([]);
  for (const { trigger } of rules.combat) for (const entry of plan.pools.get(trigger).list) assert.ok(entry.mask > 0, entry.id);
});

test('기종이 적힌 상황은 온 나라의 문구만 고르고 바로 앞 문구는 다시 내지 않는다', () => {
  const plan = tickerPlan([]);
  for (const { trigger, exactCountry } of rules.combat.filter(item => item.exactCountry)) {
    assert.ok(exactCountry);
    const pool = plan.pools.get(trigger);
    for (const [bit, land] of lands.entries()) {
      let previous;
      for (let i = 0; i < 12; i++) {
        const found = plan.pick(trigger, i / 12, new Set(), land, 0xff);
        if (found) assert.ok(found.mask & 1 << bit, `${trigger} ${land} ${found.id}`);
        if (found && previous) assert.notEqual(found.id, previous, `${trigger} ${land}`);
        previous = found?.id;
      }
    }
    assert.equal(plan.pick(trigger, 0, new Set()), undefined, trigger);
    assert.ok(pool.exact);
  }
});

test('나라가 최근에 나왔으면 빼고 고르며, 고를 것이 없으면 나라 제외부터 푼다', () => {
  const plan = tickerPlan([]), bit = land => 1 << lands.indexOf(land);
  for (let i = 0; i < 40; i++) {
    const found = plan.pick('CLOSE_RANGE_PANIC', i / 40, new Set(), 'KOR', 0);
    if (i === 0) assert.ok(found.mask & bit('KOR'));
    const shun = bit('KOR') | bit('USA') | bit('JPN');
    assert.equal(plan.pick('CLOSE_RANGE_PANIC', i / 40, new Set(), 'USA', shun).mask & shun, 0);
  }
  assert.ok(plan.pick('CLOSE_RANGE_PANIC', .5, new Set(), undefined, 0xff));
});

const memoryStore = () => {
  const data = new Map();
  return { data, getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
};
const newsHeard = rules.news.map(item => item.id);

function fixture({ storage = memoryStore(), heard, random = () => 0 } = {}) {
  if (heard) storage.setItem('lq:argos', JSON.stringify({ version: 1, heard }));
  let time = -20;
  const shown = [], talking = [];
  const view = {
    record() {}, logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkText() {},
    talkOpen() { talking.push(time); },
    radioOpen(channel) { shown.push({ at: time, channel, text: '' }); },
    radioText(text, effect) { if (effect !== 'glitch' && text.length > shown.at(-1).text.length) shown.at(-1).text = text; },
    radioClose() { shown.at(-1).end = time; },
  };
  const argos = createArgos({ storage, random, view });
  return { argos, shown, storage, until(end, step = 20) { for (time += step; time <= end; time += step) argos.step(time); time -= step; }, now: () => time };
}

const situationByText = new Map();
for (const { id, situation } of list) situationByText.set(ko.radio[id].text, { id, situation });
for (const [trigger, rows] of Object.entries(ko.combat)) rows.forEach((row, i) => situationByText.set(row[1], { id: `${trigger}.${i + 1}`, situation: trigger }));
for (const { id } of [...rules.news, ...rules.linked, ...rules.stages]) if (ko.radio[id]) situationByText.set(ko.radio[id].text, { id, situation: id });
for (const id of ['river', 'bridge']) situationByText.set(ko.radio[id].text, { id, situation: id });
/** 끼어들어 다 찍히지 않은 무전도 앞머리로 찾는다. */
function said(text) {
  const exact = situationByText.get(text);
  if (exact) return exact;
  for (const [full, value] of situationByText) if (full.startsWith(text)) return value;
}
const situationsOf = f => f.shown.map(item => said(item.text)?.situation);
const count = (f, situation) => situationsOf(f).filter(value => value === situation).length;
const stageIds = rules.stages.filter(item => item.perOperation).map(item => item.id);

test('급한 무전은 일반 전투 무전만 끊고, 다른 방송은 끝난 뒤 가장 먼저 나온다', () => {
  const f = fixture({ heard: newsHeard });
  f.argos.combat('BUILDING_COLLAPSE');
  f.until(100);
  f.argos.combat('AIR_KILL', 'RUS');
  f.until(200);
  assert.deepEqual(situationsOf(f), ['BUILDING_COLLAPSE', 'AIR_KILL']);
  assert.ok(f.shown[0].end <= 200);
  // 급한 무전끼리는 끊지 않는다.
  f.argos.combat('HELI_DOWN', 'KOR');
  f.argos.combat('TANK_CRUSH', 'RUS');
  f.until(60_000);
  assert.deepEqual(situationsOf(f), ['BUILDING_COLLAPSE', 'AIR_KILL', 'HELI_DOWN', 'TANK_CRUSH']);
  for (const item of f.shown.slice(1)) assert.equal(item.text, ko.radio[said(item.text).id]?.text ?? item.text);
  // 뉴스는 끊지 않는다.
  const news = fixture();
  news.argos.start([]);
  news.until(9000);
  news.argos.combat('AIR_KILL', 'RUS');
  news.argos.combat('BUILDING_COLLAPSE');
  news.until(40_000);
  assert.deepEqual(situationsOf(news).slice(0, 2), ['NEWS_INTRO_WASHINGTON', 'AIR_KILL']);
  assert.equal(news.shown[0].text, ko.radio.NEWS_INTRO_WASHINGTON.text);
});

test('일반 전투 무전은 한 번에 하나만 기다린다', () => {
  const f = fixture();
  f.argos.start([]);
  f.until(9000);
  for (const trigger of ['BUILDING_COLLAPSE', 'OBSTRUCTION_RAM', 'CLOSE_RANGE_PANIC']) f.argos.combat(trigger);
  f.until(44_000);
  assert.deepEqual(situationsOf(f).slice(1), ['BUILDING_COLLAPSE']);
});

test('15초 안의 4기는 몰살 무전, 10초 안의 8발은 도탄 무전을 한 번 부른다', () => {
  const f = fixture({ heard: newsHeard });
  for (let i = 0; i < 4; i++) { f.until(f.now() + 4000); f.argos.killed('JPN'); }
  f.until(f.now() + 1000);
  assert.equal(count(f, 'SQUAD_WIPE'), 1, '12초 안의 4기');
  for (let i = 0; i < 4; i++) { f.until(f.now() + 6000); f.argos.killed('JPN'); }
  assert.equal(count(f, 'SQUAD_WIPE'), 1, '18초에 걸친 4기');
  for (let i = 0; i < 7; i++) { f.argos.struck('GER'); f.until(f.now() + 500); }
  assert.equal(count(f, 'RICOCHET_SATURATION'), 0);
  f.until(f.now() + 30_000);
  for (let i = 0; i < 8; i++) { f.argos.struck('GER'); f.until(f.now() + 1000); }
  f.until(f.now() + 30_000);
  assert.equal(count(f, 'RICOCHET_SATURATION'), 1);
  assert.equal(JSON.parse(f.storage.getItem('lq:argos')).kills, 8);
});

const places = rules.places.map(node => node.id);
const reach = f => {
  for (const id of places.slice(0, 10)) f.argos.place({ id, phase: 'enter' });
  for (let i = 0; i < 80; i++) f.argos.killed('CHN');
  f.argos.travel(25_000);
  f.argos.loop(3);
};

test('새 단계 방송은 한 작전에 한 번이고 바퀴·이어하기에서 다시 나오지 않으며 새 작전에서 다른 문구가 나온다', () => {
  const storage = memoryStore(), f = fixture({ storage, heard: newsHeard });
  f.argos.deploy([], true);
  reach(f);
  f.until(400_000);
  for (const id of stageIds) assert.equal(count(f, id), 1, id);
  const first = f.shown.filter(item => stageIds.includes(said(item.text).situation)).map(item => item.text);
  f.argos.loop(4);
  reach(f);
  f.argos.deploy([], false);
  reach(f);
  f.until(800_000);
  for (const id of stageIds) assert.equal(count(f, id), 1, id);
  const resumed = fixture({ storage });
  resumed.argos.start([]);
  resumed.argos.deploy([], false);
  resumed.argos.place({ id: places[0], phase: 'enter' });
  resumed.argos.killed('CHN');
  resumed.argos.travel(10);
  resumed.until(400_000);
  for (const id of stageIds) assert.equal(count(resumed, id), 0, id);
  const again = fixture({ storage });
  again.argos.deploy([], true);
  assert.deepEqual([again.argos.state.kills, again.argos.state.driven], [0, 0]);
  reach(again);
  again.until(400_000);
  // 바퀴 수는 새 작전에서도 이어져 세 바퀴째를 다시 넘지 않는다.
  for (const id of stageIds.filter(id => id !== 'STAGE_LOOP_DEEP')) {
    assert.equal(count(again, id), 1, id);
    assert.ok(!first.includes(again.shown.find(item => said(item.text).situation === id).text), id);
  }
  assert.equal(count(again, 'STAGE_LOOP_DEEP'), 0);
});

test('누적이 없던 저장은 0에서 센다', () => {
  const storage = memoryStore();
  storage.setItem('lq:argos', JSON.stringify({ version: 1, loops: 1 }));
  const f = fixture({ storage });
  assert.deepEqual([f.argos.state.kills, f.argos.state.driven], [0, 0]);
});

// ── 80분 가상 시계 ──
const fleet = (() => {
  const units = new URL('../../game-mode/src/enemies/units/', import.meta.url), kind = { tank: 'heavy', carrier: 'light', heli: 'air', jet: 'jet' };
  const found = { heavy: [], light: [], air: [], jet: [] };
  for (const name of readdirSync(units).filter(file => file.endsWith('.json')).sort()) {
    const spec = JSON.parse(readFileSync(new URL(name, units)));
    found[kind[spec.kind]].push(spec);
  }
  return found;
})();

/**
 * 80분 전투. 편성은 waveRoster, 격파 간격은 `every` 초의 0.5~1.5배, 그 밖의 사건은 아래 적은 간격이다.
 * 거점 13곳은 6.4분마다 하나, 주행은 초속 6m 로 둔다.
 */
function play(every, seed = 20261224) {
  let state = seed;
  const random = () => (state = state * 48271 % 2147483647) / 2147483647;
  const f = fixture({ random }), asked = {}, { argos } = f;
  const ask = (trigger, land) => { asked[trigger] = (asked[trigger] ?? 0) + 1; argos.combat(trigger, land); };
  argos.start([]);
  argos.deploy([], true);
  const alive = [], fallen = [], struckAt = [];
  let wave = 0, roster, group = 2, groupAt = 0, emptyAt = -10, nextKill = every, nextHit = 3, killed = 0, eightieth, diveAt = -Infinity, wipes = [];
  const add = (units, now) => {
    for (const { kind, spec } of units) alive.push({ kind, land: spec.country, sortie: now + 4 + random() * 8, close: kind === 'heavy' || kind === 'light' ? (random() < .25 ? now + 10 + random() * 20 : Infinity) : Infinity });
  };
  let tick = 0;
  for (let ms = 0; ms <= 4_800_000; ms += 100) {
    const now = ms / 1000;
    f.until(ms, 100);
    if (group === 2 && alive.length <= 3 && now >= emptyAt + 4) { roster = waveRoster(fleet, seed, ++wave); group = 1; groupAt = now; add(roster[0], now); }
    else if (group === 1 && (alive.length < roster[0].length / 2 || now >= groupAt + 20) && alive.length + roster[1].length <= 24) {
      group = 2; emptyAt = now; add(roster[1], now); ask('COALITION_REINFORCE', roster[1][0].spec.country);
    }
    for (const enemy of alive) {
      if (enemy.kind === 'jet' && now >= enemy.sortie) {
        enemy.sortie = now + 14;
        if (now - diveAt > 3) ask('AIR_STRIKE_INCOMING', enemy.land);
        diveAt = now;
      }
      if (now >= enemy.close) { enemy.close = Infinity; ask('CLOSE_RANGE_PANIC', enemy.land); }
    }
    if (now >= nextHit && alive.length) {
      nextHit = now + (.5 + random()) * 2.5 / Math.min(3, Math.max(1, wave)) / .6;
      const shooter = alive[Math.floor(random() * alive.length)];
      struckAt.push(now);
      if (struckAt.length >= 8 && now - struckAt.at(-8) <= 10) { asked.RICOCHET_SATURATION = (asked.RICOCHET_SATURATION ?? 0) + 1; struckAt.length = 0; }
      argos.struck(shooter.land);
      ask('FIRST_ENGAGEMENT', shooter.land);
    }
    if (now >= nextKill && alive.length) {
      nextKill = now + every * (.5 + random());
      const enemy = alive.splice(Math.floor(random() * alive.length), 1)[0];
      if (++killed === 80) eightieth = now;
      wipes.push(now);
      if (wipes.length >= 4 && now - wipes.at(-4) <= 15) { asked.SQUAD_WIPE = (asked.SQUAD_WIPE ?? 0) + 1; wipes = []; }
      if (enemy.kind === 'heavy' && random() < .15) ask('TANK_CRUSH', enemy.land);
      else if (enemy.kind === 'jet') ask('AIR_KILL', enemy.land);
      else if (enemy.kind === 'air') ask('HELI_DOWN', enemy.land);
      argos.killed(enemy.land);
    }
    if (ms % 100 === 0) argos.travel(.6);
    if (ms % 25_000 === 0 && ms) ask('OBSTRUCTION_RAM');
    if (ms % 30_000 === 15_000) ask('BUILDING_COLLAPSE');
    if (ms % 60_000 === 40_000) ask('MAIN_GUN_ELEVATE');
    if (ms % 384_000 === 200_000 && tick < places.length) argos.place({ id: places[tick++], phase: 'scanned' });
    if (ms === 4_700_000) argos.loop(1);
  }
  return { f, asked, killed, eightieth, waves: wave };
}

const table = rows => rows.map(row => row.join(' | ')).join('\n');
const clock = seconds => `${Math.floor(seconds / 60)}분 ${Math.round(seconds % 60)}초`;

for (const every of [5, 10]) test(`80분 가상 시계: 평균 ${every}초에 1기 격파`, async t => {
  await loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ items: [] }) }) });
  const { f, asked, killed, eightieth, waves } = play(every);
  const bySituation = new Map(), byLand = new Map(), times = new Map();
  let onAir = 0, cut = 0;
  for (const item of f.shown) {
    const found = said(item.text);
    assert.ok(found, item.text);
    const row = bySituation.get(found.situation) ?? { count: 0, ids: new Map() };
    row.count++;
    row.ids.set(found.id, (row.ids.get(found.id) ?? 0) + 1);
    bySituation.set(found.situation, row);
    times.set(found.id, (times.get(found.id) ?? 0) + 1);
    onAir += (item.end ?? 4_800_000) - item.at;
    if (item.text !== (ko.radio[found.id]?.text ?? item.text) || !situationByText.has(item.text)) cut++;
    const entry = list.find(value => value.id === found.id);
    const rule = rules.combat.find(value => value.trigger === found.situation);
    if (rule) for (const land of entry?.countries ?? rule.countries[Number(found.id.split('.')[1]) - 1]) byLand.set(land, (byLand.get(land) ?? 0) + 1);
  }
  const combatRows = rules.combat.map(({ trigger }) => {
    const row = bySituation.get(trigger);
    return [trigger, asked[trigger] ?? 0, row?.count ?? 0, row?.ids.size ?? 0, row ? Math.max(...row.ids.values()) : 0];
  });
  const newsRows = rules.news.map(({ id, atSec }) => {
    const shown = f.shown.find(item => said(item.text).situation === id);
    assert.ok(shown, id);
    return [id, atSec, (shown.at / 1000).toFixed(1), (shown.at / 1000 - atSec).toFixed(1)];
  });
  const others = [...bySituation].filter(([id]) => !rules.combat.some(item => item.trigger === id) && !rules.news.some(item => item.id === id));
  t.diagnostic(`웨이브 ${waves}, 격파 ${killed}, 80기 ${clock(eightieth)}, 무전이 떠 있던 시간 ${(onAir / 48000).toFixed(1)}%, 방송 ${f.shown.length}번, 끊긴 무전 ${cut}번, 두 번 이상 나온 문구 ${[...times.values()].filter(n => n > 1).length}개(가장 많이 ${Math.max(...times.values())}번)`);
  t.diagnostic('\n상황 | 사건 | 방송 | 서로 다른 문구 | 한 문구 최다\n' + table(combatRows));
  t.diagnostic('\n단계·장소 | 방송\n' + table(others.map(([id, row]) => [id, row.count])));
  t.diagnostic('\n나라 | 전투 무전\n' + table(lands.map(land => [land, byLand.get(land) ?? 0])));
  t.diagnostic('\n뉴스 | 예정(초) | 나온 때(초) | 늦음(초)\n' + table(newsRows));
  // 급한 무전이 이어져도 일반 전투 무전이 나온다.
  const ordinary = rules.combat.filter(item => !item.override).reduce((sum, item) => sum + (bySituation.get(item.trigger)?.count ?? 0), 0);
  assert.ok(ordinary > 20, String(ordinary));
  for (const [, , , late] of newsRows) assert.ok(Number(late) < 60, late);
});
