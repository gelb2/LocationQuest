// 정본: [아르고스 문구](../../../../design/BATTLE-CANON.md#아르고스-문구)
// 위 티커의 뉴스와 무전. 저장소 문구에 운영 화면에서 내보낸 문구를 합치고, 상황마다 나올 문구를 고른다. 말풍선과 로그의 문구도 여기서 함께 받아 talks.js 에 넘긴다.
// 받고 푸는 일과 목록 만들기는 로딩에서 끝낸다. 전투 중의 고르기는 만들어 둔 배열만 읽는다.
import rules from '../argos/rules.json' with { type: 'json' };
import more from './more/list.json' with { type: 'json' };
import { argos as korean } from '../../shared/copy/ko.js';
import { argosCopy } from './argos.js';
import { language } from '../../shared/copy/index.js';
import { readTalks, receiveTalks, talkLetters } from './talks.js';
import { courseReady } from '../argos-course.js';
import { placeRadios } from '../own-places.js';

export const tickerAddress = '/api/map/argos-copy';
const tongues = ['ko', 'en', 'ja', 'de'];
const genres = new Set(['news', 'unit', 'place']);
const ranges = { atSec: [0, 86400], atProgress: [0, 1], seconds: [1, 120], weight: [.01, 100], priority: [1, 9], gap: [0, 3600] };
const lengths = { channel: 80, text: 1000, glitch: 500 };
const itemId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const addedId = /^c-[a-z0-9._-]{1,60}$/;
const water = ['river', 'bridge'];
/** 다음 고르기에서 빼는 최근 문구 수. */
export const recentKept = 4;
/** 전투 무전에 적는 나라. 게임 적 유닛의 `country` 와 같은 표기다. */
export const lands = ['KOR', 'USA', 'JPN', 'CHN', 'RUS', 'GBR', 'FRA', 'GER'];
/** 다음 고르기에서 빼는 최근 나라 방송 수. */
export const landsKept = 3;
const landBits = new Map(lands.map((land, i) => [land, 1 << i]));
export const maskOf = list => (list ?? []).reduce((mask, land) => mask | (landBits.get(land) ?? 0), 0);
// 아르고스를 부르는 문구에는 이름에 대한 답이 붙는다.
const callsName = /아르고스|アルゴス|\bargos\b/i;
const poolDefaults = new Set([...water, ...rules.combat.flatMap(({ trigger }) => (korean.combat[trigger] ?? []).map((_, i) => trigger + '.' + (i + 1)))]);
const shipped = new Set(more.map(item => item.id));

/** 저장한 들은 기록에서 남길 번호: 저장소의 되풀이 문구와 운영 화면에서 더한 문구. */
export const isTickerId = value => poolDefaults.has(value) || addedId.test(value);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** 내보낸 자료에서 아는 칸만 고른다. 모르는 칸은 지나치고, 모양이 틀린 칸은 버려 기본값을 쓰게 한다. */
export function readTickerCopy(data) {
  const found = new Map();
  if (!Array.isArray(data?.items)) return [];
  for (const raw of data.items) {
    if (!isObject(raw) || typeof raw.id !== 'string' || !itemId.test(raw.id) || found.has(raw.id) || typeof raw.situation !== 'string') continue;
    const entry = { id: raw.id, situation: raw.situation };
    if (raw.off === true) entry.off = true;
    if (genres.has(raw.genre)) entry.genre = raw.genre;
    if (typeof raw.once === 'boolean') entry.once = raw.once;
    if (Array.isArray(raw.countries)) entry.countries = raw.countries.filter(land => landBits.has(land));
    for (const [name, [low, high]] of Object.entries(ranges)) {
      if (typeof raw[name] === 'number' && raw[name] >= low && raw[name] <= high) entry[name] = raw[name];
    }
    for (const lang of tongues) {
      const said = isObject(raw.text) ? raw.text[lang] : undefined;
      if (!isObject(said)) continue;
      const kept = {};
      for (const [name, length] of Object.entries(lengths)) if (typeof said[name] === 'string' && said[name] && said[name].length <= length) kept[name] = said[name];
      if (Object.keys(kept).length) (entry.text ??= {})[lang] = kept;
    }
    found.set(entry.id, entry);
  }
  return [...found.values()];
}

let sent = [];

/** 로딩 화면에서 한 번 받는다. 실패해도 던지지 않고 저장소 문구로 남는다. */
export async function loadTickerCopy(signal, { fetch: get = globalThis.fetch, wait = 3000 } = {}) {
  sent = [];
  receiveTalks([]);
  const stop = new AbortController(), abort = () => stop.abort(), timer = setTimeout(abort, wait);
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await get(tickerAddress, { signal: stop.signal });
    if (response.ok) {
      const data = await response.json();
      sent = readTickerCopy(data);
      // 새 장소의 말풍선 자리는 코스와 함께 온다. 자리를 모르면 그 장소의 문구를 버린다.
      await courseReady();
      receiveTalks(readTalks(data));
    }
  } catch { /* 저장소 문구로 연다 */ } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

let opening;
/** 첫 화면의 로딩에서 한 번 받아 페이지를 닫을 때까지 쓴다. 받기를 도중에 멈췄으면 다음에 다시 받는다. */
export function openTickerCopy(signal) {
  if (opening) return opening;
  const mine = opening = loadTickerCopy(signal);
  signal?.addEventListener('abort', () => { if (opening === mine && !arrived) opening = undefined; }, { once: true });
  let arrived = false;
  mine.then(() => { arrived = !signal?.aborted; });
  return mine;
}

/** 로딩 중에 글꼴을 불러올 때 쓰는 지금 언어의 받은 문구. */
export const tickerLetters = () => [sent.map(entry => entry.text?.[language()]).filter(Boolean), talkLetters(language())];

/** 한 문구가 지금 언어에서 내는 말. 더한 문구는 채널과 본문을 함께 적은 언어에만 있다. */
export function wordsFor(entry, pack, lang) {
  const over = entry.text?.[lang];
  if (entry.added) return over?.channel && over.text ? over : null;
  const base = entry.base(pack);
  return over ? { ...base, ...over } : base;
}

const radio = id => pack => pack.radio[id];
const spoken = (trigger, index) => pack => ({ channel: pack.combat[trigger][index][0], text: pack.combat[trigger][index][1] });

const lately = (recent, id, count) => { for (let i = 0; i < count; i++) if (recent[i] === id) return true; return false; };
/** 최근 목록의 맨 앞에 적는다. 길이는 그대로다. */
export function remember(recent, id) {
  for (let i = recent.length - 1; i > 0; i--) recent[i] = recent[i - 1];
  recent[0] = id;
}

/** 전투 하나가 쓰는 목록: 시각에 나오는 뉴스, 경로 진행률에 나오는 뉴스, 상황마다 하나를 고르는 방송, 되풀이해 고르는 무전. 묶음은 원문이 맨 앞이다. */
export function tickerPlan(items = sent) {
  const changes = new Map(items.map(item => [item.id, item]));
  const timeline = [], progressTimeline = [], queued = new Map(), pools = new Map();
  /** 저장소 문구나 더한 문구 하나. 비운 칸은 상황의 지금 동작을 따른다. */
  function make(id, situation, rule, once, added) {
    const change = added ?? changes.get(id) ?? {};
    return {
      ...rule, id, situation, base: rule.base, added: Boolean(added), off: change.off === true, text: change.text, genre: change.genre ?? rule.genre,
      once: change.once ?? once, weight: change.weight ?? 1, priority: change.priority ?? rule.priority,
      gap: change.gap === undefined ? undefined : change.gap * 1000, seconds: change.seconds === undefined ? undefined : change.seconds * 1000,
      atSec: change.atSec ?? rule.atSec, atProgress: change.atProgress ?? rule.atProgress, mask: maskOf(change.countries ?? rule.countries),
    };
  }
  const extra = new Map();
  const group = (map, situation, item) => { if (!map.has(situation)) map.set(situation, []); map.get(situation).push(item); };
  const repo = new Map();
  for (const item of more) group(repo, item.situation, item);
  for (const item of items) if (addedId.test(item.id) && !shipped.has(item.id) && !item.off) group(extra, item.situation, item);
  /** 원문에 더한 문구: 저장소에 담은 것과 운영 화면에서 더한 것. 원문의 깨진 화면은 물려받지 않는다. 짝인 말풍선은 상황에 딸려 `words` 가 붙인다. */
  const others = (situation, rule, once) => [
    ...(repo.get(situation) ?? []).map(({ id, genre, countries }) => make(id, situation, { ...rule, genre, countries, base: radio(id) }, once)),
    ...(extra.get(situation) ?? []).map(item => make(item.id, situation, rule, once, item)),
  ];
  /** 원문이 따로 없는 상황은 더한 문구만으로 묶는다. */
  const bundle = (id, first, rest) => {
    const list = first ? [first, ...rest] : rest;
    for (const entry of list) entry.slot = id;
    queued.set(id, list);
    return list;
  };
  const original = id => korean.radio[id] !== undefined;

  // 뉴스는 순서가 그대로고, 그 시각이나 진행률에 묶음에서 하나를 고른다. 진행률 뉴스의 `atSec` 은 경로가 없을 때의 시각이다.
  for (const { id, ...rule } of rules.news) {
    const first = original(id) ? make(id, id, { ...rule, base: radio(id) }, true) : undefined;
    const head = bundle(id, first, others(id, { interruptMs: rule.interruptMs, atSec: rule.atSec, atProgress: rule.atProgress }, true))[0];
    (rule.atProgress === undefined ? timeline : progressTimeline).push(head);
  }
  for (const entry of others('atSec', {}, true)) if (entry.atSec !== undefined) timeline.push(entry);
  timeline.sort((a, b) => a.atSec - b.atSec);
  progressTimeline.sort((a, b) => a.atProgress - b.atProgress);

  for (const { id, ...rule } of [...rules.linked, ...placeRadios, ...rules.stages]) {
    bundle(id, original(id) ? make(id, id, { ...rule, base: radio(id) }, true) : undefined, others(id, { priority: rule.priority }, true));
  }
  const pool = (situation, list) => pools.set(situation, { list, recent: new Array(recentKept).fill(null) });
  for (const id of water) pool(id, [make(id, id, { priority: 2, base: radio(id) }, false), ...others(id, { priority: 2 }, false)]);
  for (const { trigger, override, signalLost, countries, exactCountry } of rules.combat) {
    const rule = { trigger, override };
    pool(trigger, [
      ...(korean.combat[trigger] ?? []).map((_, i) => make(trigger + '.' + (i + 1), trigger,
        { ...rule, countries: countries?.[i], signalLost: signalLost[i] ?? signalLost[0], base: spoken(trigger, i) }, false)),
      ...others(trigger, { ...rule, signalLost: signalLost[0] }, false),
    ]);
    pools.get(trigger).combat = true;
    pools.get(trigger).exact = Boolean(exactCountry);
  }

  const cache = new WeakMap();
  /** 언어마다 한 번 만들어 둔 말과 이름을 부르는지. 물에 관한 무전은 다리마다 번호가 달라 `said` 가 원래 번호다. */
  function words(entry) {
    const pack = argosCopy();
    let known = cache.get(pack);
    if (!known) cache.set(pack, known = new Map());
    const key = entry.said ?? entry.id;
    let found = known.get(key);
    if (found === undefined) {
      const said = wordsFor(entry, pack, language());
      // 원문이 방송에 묶어 둔 말풍선(끼어들기, 감청 줄)은 같은 상황에서 고른 어느 문구에나 따라 나온다.
      const bound = pack.radio[entry.slot];
      known.set(key, found = said && { ...said, interrupt: bound?.interrupt, log: bound?.log, named: callsName.test(said.text) });
    }
    return found;
  }
  /** 끄지 않았고 지금 언어에 말이 있다. */
  const fits = entry => !entry.off && words(entry) !== null;
  /** `heard` 를 주면 한 번만 나오는 무전 가운데 들은 것은 뺀다. */
  const open = (entry, heard) => fits(entry) && !(heard !== null && entry.once && heard.has(entry.said ?? entry.id));
  const playable = (entry, heard) => open(entry, heard);

  function prime() {
    for (const list of [timeline, progressTimeline, ...queued.values()]) for (const entry of list) words(entry);
    for (const { list } of pools.values()) for (const entry of list) words(entry);
  }

  const count = (list, heard) => {
    let usable = 0;
    for (let i = 0; i < list.length; i++) if (open(list[i], heard)) usable++;
    return usable;
  };
  /**
   * 최근에 나온 네 개를 뺀 나머지에서 가중치대로 뽑는다. 문구가 모자라면 가장 오래전에 나온 것이 남는다.
   * `roll` 은 0 이상 1 미만의 수다.
   */
  function draw(list, recent, roll, heard) {
    const usable = count(list, heard);
    if (!usable) return;
    const skip = Math.min(recentKept, usable - 1);
    let total = 0;
    for (let i = 0; i < list.length; i++) if (open(list[i], heard) && !lately(recent, list[i].id, skip)) total += list[i].weight;
    let at = roll * total, found;
    for (let i = 0; i < list.length && at >= 0; i++) {
      if (!open(list[i], heard) || lately(recent, list[i].id, skip)) continue;
      found = list[i];
      at -= found.weight;
    }
    return found;
  }
  // 고를 때 쓰는 자리는 로딩에서 만들어 두고 다시 쓴다. 마지막 칸은 나라가 없는 문구다.
  const open8 = new Uint8Array(lands.length + 1);
  const inBucket = (entry, bucket) => bucket === lands.length ? entry.mask === 0 : (entry.mask & 1 << bucket) !== 0;
  /** 나라 조건(`need` 를 담고 `shun` 을 뺀다)과 최근 문구 `skip` 개를 뺀 문구 가운데 가중치로 뽑는다. */
  function among(held, roll, heard, need, shun, skip) {
    const { list, recent } = held;
    const fit = entry => open(entry, heard) && (!need || (entry.mask & need) !== 0) && !(entry.mask & shun) && !lately(recent, entry.id, skip);
    let total = 0;
    for (let i = 0; i < list.length; i++) if (fit(list[i])) total += list[i].weight;
    let at = roll * total, found;
    for (let i = 0; i < list.length && at >= 0; i++) {
      if (!fit(list[i])) continue;
      found = list[i];
      at -= found.weight;
    }
    return found;
  }
  /** 뺄 나라를 지키며 나라를 고르게 먼저 고르고 그 나라의 문구를 뽑는다. */
  function balanced(held, roll, heard, shun, skip) {
    const { list, recent } = held;
    open8.fill(0);
    let kinds = 0;
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      if (!open(entry, heard) || entry.mask & shun || lately(recent, entry.id, skip)) continue;
      for (let bucket = 0; bucket <= lands.length; bucket++) if (!open8[bucket] && inBucket(entry, bucket)) { open8[bucket] = 1; kinds++; }
    }
    if (!kinds) return;
    let turn = Math.floor(roll * kinds);
    const rest = roll * kinds - turn;
    for (let bucket = 0; bucket <= lands.length; bucket++) {
      if (!open8[bucket] || turn--) continue;
      return among(held, rest, heard, bucket === lands.length ? 0 : 1 << bucket, shun, skip);
    }
  }
  /**
   * 전투 무전 하나. 기종이 적힌 상황은 온 나라의 문구만 고르고, 바로 앞 문구뿐이면 내지 않는다.
   * 그 밖에는 온 나라가 최근 방송(`shun`)에 없으면 그 나라를, 아니면 최근 나라를 뺀 나머지를 고르게 고른다.
   */
  function fromLands(held, roll, heard, land, shun) {
    const need = landBits.get(land) ?? 0;
    if (held.exact) {
      if (!need) return;
      let usable = 0;
      for (let i = 0; i < held.list.length; i++) if (held.list[i].mask & need && open(held.list[i], heard)) usable++;
      for (let skip = Math.min(recentKept, usable); skip > 0; skip--) {
        const found = among(held, roll, heard, need, 0, skip);
        if (found) return found;
      }
      return;
    }
    const skip = Math.min(recentKept, count(held.list, heard) - 1);
    if (skip < 0) return;
    return (need && !(need & shun) ? among(held, roll, heard, need, 0, skip) : undefined)
      ?? balanced(held, roll, heard, shun, skip) ?? balanced(held, roll, heard, 0, skip);
  }
  /** 되풀이되는 상황에서 하나를 고르고 최근 목록에 적는다. 전투 무전은 나라(`land`)와 최근에 나온 나라(`shun`)를 본다. */
  function pick(situation, roll, heard, land, shun = 0) {
    const held = pools.get(situation);
    if (!held) return;
    const found = held.combat ? fromLands(held, roll, heard, land, shun) : draw(held.list, held.recent, roll, heard);
    if (found) remember(held.recent, found.id);
    return found;
  }
  /**
   * 한 번 나오는 상황에서 하나를 고른다. 이 기기에서 처음 만난 상황은 원문이고, 그다음부터는 최근에 나온 것을 뺀 나머지다.
   * `recent` 는 그 상황에서 나온 번호를 새것부터 적은 목록이고, 방송이 끝나면 `remember` 로 적는다.
   */
  function choose(situation, random, recent) {
    const list = queued.get(situation);
    // 새 장소의 상황은 문구를 넣기 전까지 비어 있다.
    if (!list?.length) return;
    if (recent[0] === null && list[0].id === situation && fits(list[0])) return list[0];
    const usable = count(list, null);
    return usable < 2 ? draw(list, recent, 0, null) : draw(list, recent, random(), null);
  }
  /** 그 상황의 묶음에 지금 언어로 낼 수 있는 문구 수. */
  const bundled = situation => queued.has(situation) ? count(queued.get(situation), null) : 0;

  return { timeline, progressTimeline, queued, pools, words, playable, pick, choose, bundled, prime };
}
