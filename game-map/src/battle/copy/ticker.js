// 정본: [아르고스 문구](../../../../game-mode/README.md#아르고스-문구)
// 위 티커의 뉴스와 무전. 저장소 문구에 운영 화면에서 내보낸 문구를 합치고, 상황마다 나올 문구를 고른다.
// 받고 푸는 일과 목록 만들기는 로딩에서 끝낸다. 전투 중의 고르기는 만들어 둔 배열만 읽는다.
import rules from '../argos/rules.json' with { type: 'json' };
import { argos as korean } from './ko.js';
import { argosCopy } from './argos.js';
import { language } from './index.js';

export const tickerAddress = '/api/map/argos-copy';
const tongues = ['ko', 'en', 'ja', 'de'];
const genres = new Set(['news', 'unit', 'place']);
const ranges = { atSec: [0, 86400], seconds: [1, 120], weight: [.01, 100], priority: [1, 9], gap: [0, 3600] };
const lengths = { channel: 80, text: 1000, glitch: 500 };
const itemId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const addedId = /^c-[a-z0-9._-]{1,60}$/;
const water = ['river', 'bridge'];
/** 되풀이되는 상황에서 다음 고르기에서 빼는 최근 문구 수. */
const recentKept = 4;
const poolDefaults = new Set([...water, ...rules.combat.flatMap(({ trigger }) => korean.combat[trigger].map((_, i) => trigger + '.' + (i + 1)))]);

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
  const stop = new AbortController(), abort = () => stop.abort(), timer = setTimeout(abort, wait);
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await get(tickerAddress, { signal: stop.signal });
    if (response.ok) sent = readTickerCopy(await response.json());
  } catch { /* 저장소 문구로 연다 */ } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/** 로딩 중에 글꼴을 불러올 때 쓰는 지금 언어의 받은 문구. */
export const tickerLetters = () => sent.map(entry => entry.text?.[language()]).filter(Boolean);

/** 한 문구가 지금 언어에서 내는 말. 더한 문구는 채널과 본문을 함께 적은 언어에만 있다. */
export function wordsFor(entry, pack, lang) {
  const over = entry.text?.[lang];
  if (entry.added) return over?.channel && over.text ? over : null;
  const base = entry.base(pack);
  return over ? { ...base, ...over } : base;
}

const radio = id => pack => pack.radio[id];
const spoken = (trigger, index) => pack => ({ channel: pack.combat[trigger][index][0], text: pack.combat[trigger][index][1] });

/** 전투 하나가 쓰는 목록: 시각에 나오는 뉴스, 한 번 나오는 방송, 고르는 무전. */
export function tickerPlan(items = sent) {
  const changes = new Map(items.map(item => [item.id, item]));
  const timeline = [], queued = new Map(), pools = new Map();
  /** 저장소 문구나 더한 문구 하나. 비운 칸은 상황의 지금 동작을 따른다. */
  function make(id, situation, rule, once, added) {
    const change = added ?? changes.get(id) ?? {};
    return {
      ...rule, id, situation, base: rule.base, added: Boolean(added), off: change.off === true, text: change.text, genre: change.genre,
      once: change.once ?? once, weight: change.weight ?? 1, priority: change.priority ?? rule.priority,
      gap: change.gap === undefined ? undefined : change.gap * 1000, seconds: change.seconds === undefined ? undefined : change.seconds * 1000,
      atSec: change.atSec ?? rule.atSec,
    };
  }
  const extra = new Map();
  for (const item of items) {
    if (!addedId.test(item.id) || item.off) continue;
    if (!extra.has(item.situation)) extra.set(item.situation, []);
    extra.get(item.situation).push(item);
  }
  const more = (situation, rule, once) => (extra.get(situation) ?? []).map(item => make(item.id, situation, rule, once, item));

  // 뉴스 시각 상황에 더한 문구는 원래 뉴스를 들은 뒤 방송 차례에 선다. 원래 뉴스를 껐으면 그 시각에 나온다.
  for (const { id, ...rule } of rules.news) {
    const first = make(id, id, { ...rule, base: radio(id) }, true), rest = more(id, {}, true);
    timeline.push(first);
    if (first.off) for (const entry of rest) timeline.push({ ...entry, atSec: first.atSec });
    else queued.set(id, rest);
  }
  for (const entry of more('atSec', {}, true)) if (entry.atSec !== undefined) timeline.push(entry);
  timeline.sort((a, b) => a.atSec - b.atSec);

  for (const { id, ...rule } of [...rules.linked, ...rules.stages]) {
    queued.set(id, [make(id, id, { ...rule, base: radio(id) }, true), ...more(id, { priority: rule.priority }, true)]);
  }
  const pool = (situation, list) => pools.set(situation, { list, recent: new Array(recentKept).fill(null), next: 0 });
  for (const id of water) pool(id, [make(id, id, { priority: 2, base: radio(id) }, false), ...more(id, { priority: 2 }, false)]);
  for (const { trigger, override, signalLost } of rules.combat) {
    const rule = { trigger, override };
    pool(trigger, [
      ...korean.combat[trigger].map((_, i) => make(trigger + '.' + (i + 1), trigger,
        { ...rule, signalLost: signalLost[i] ?? signalLost[0], base: spoken(trigger, i) }, false)),
      ...more(trigger, { ...rule, signalLost: signalLost[0] }, false),
    ]);
  }

  const cache = new WeakMap();
  /** 언어마다 한 번 만들어 둔 말. 물에 관한 무전은 다리마다 번호가 달라 `said` 가 원래 번호다. */
  function words(entry) {
    const pack = argosCopy();
    let known = cache.get(pack);
    if (!known) cache.set(pack, known = new Map());
    const key = entry.said ?? entry.id;
    let found = known.get(key);
    if (found === undefined) known.set(key, found = wordsFor(entry, pack, language()));
    return found;
  }
  const playable = (entry, heard) => !entry.off && !(entry.once && heard.has(entry.said ?? entry.id)) && words(entry) !== null;

  function prime() {
    for (const list of [timeline, ...queued.values()]) for (const entry of list) words(entry);
    for (const { list } of pools.values()) for (const entry of list) words(entry);
  }

  const lately = (held, id, count) => {
    for (let back = 1; back <= count; back++) if (held.recent[(held.next - back + recentKept) % recentKept] === id) return true;
    return false;
  };
  /**
   * 되풀이되는 상황에서 하나를 고른다. 최근에 나온 네 개를 뺀 나머지에서 가중치대로 뽑고,
   * 문구가 모자라면 가장 오래전에 나온 것이 남는다. `draw` 는 0 이상 1 미만의 수다.
   */
  function pick(situation, draw, heard) {
    const held = pools.get(situation);
    if (!held) return;
    const { list } = held;
    let usable = 0;
    for (let i = 0; i < list.length; i++) if (playable(list[i], heard)) usable++;
    if (!usable) return;
    const skip = Math.min(recentKept, usable - 1);
    let total = 0;
    for (let i = 0; i < list.length; i++) if (playable(list[i], heard) && !lately(held, list[i].id, skip)) total += list[i].weight;
    let at = draw * total, found;
    for (let i = 0; i < list.length && at >= 0; i++) {
      if (!playable(list[i], heard) || lately(held, list[i].id, skip)) continue;
      found = list[i];
      at -= found.weight;
    }
    held.recent[held.next] = found.id;
    held.next = (held.next + 1) % recentKept;
    return found;
  }

  return { timeline, queued, pools, words, playable, pick, prime };
}
