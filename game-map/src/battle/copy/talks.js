// 정본: [말풍선·로그 문구](../../../../design/BATTLE-CANON.md#말풍선로그-문구)
// 운영 화면에서 내보낸 말풍선·왼쪽 로그·브리치·결산 문구를 언어 자료에 합친다. 합치는 일은 로딩과 언어를 바꿀 때 한 번이고, 전투 중에는 만들어 둔 배열에서 고르기만 한다.
import rules from '../argos/rules.json' with { type: 'json' };
import { forgetSent, markSent } from '../../shared/copy/own.js';
import { addedTalk, baseId, shapes, single, slotOf, slots } from './slots.js';

const tongues = ['ko', 'en', 'ja', 'de'];
const speakers = new Set(['user', 'sys', 'self']);
const lengths = { text: 500, label: 80 };
const mostBlocks = 60;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const words = (value, most) => isObject(value) ? Object.fromEntries(tongues.filter(lang => typeof value[lang] === 'string' && value[lang] && value[lang].length <= most && !/[\r\n]/.test(value[lang])).map(lang => [lang, value[lang]])) : {};
const memoryIds = new Set(rules.memories.map(item => item.id));

/** 내보낸 자료에서 아는 칸만 고른다. 모르는 자리·줄·칸은 지나치고, 줄이 하나도 남지 않은 문구는 없는 것으로 본다. */
export function readTalks(data) {
  const found = new Map();
  if (!Array.isArray(data?.talks)) return [];
  for (const raw of data.talks) {
    if (!isObject(raw) || typeof raw.id !== 'string' || found.has(raw.id)) continue;
    const slot = slotOf.get(raw.slot);
    if (!slot || !(addedTalk.test(raw.id) ? slot.mode !== 'one' : raw.id === baseId(slot) || raw.id.startsWith(baseId(slot, '')))) continue;
    const entry = { id: raw.id, slot: raw.slot };
    if (raw.off === true) { if (!slot.fixed) entry.off = true; }
    if (typeof raw.order === 'number' && Number.isFinite(raw.order)) entry.order = raw.order;
    if (Array.isArray(raw.blocks)) {
      const blocks = raw.blocks.slice(0, single.has(slot.shape) ? 1 : mostBlocks).filter(block => isObject(block) && shapes[slot.shape].includes(block.kind))
        .map(block => ({ kind: block.kind, text: words(block.text, lengths.text), label: words(block.label, lengths.label) }));
      if (blocks.length) entry.blocks = blocks;
    }
    found.set(entry.id, entry);
  }
  return [...found.values()];
}

let sent = [], merged = new WeakMap(), pools = new WeakMap();

export function receiveTalks(items) {
  sent = items;
  merged = new WeakMap();
  pools = new WeakMap();
  forgetSent();
}
/** 로딩 중에 글꼴을 불러올 때 쓰는 받은 문구의 글. */
export const talkLetters = lang => sent.flatMap(({ blocks = [] }) => blocks.flatMap(({ text, label }) => [text[lang], label[lang]])).filter(Boolean);

/** 한 언어의 줄. 그 언어에 빠진 줄이 있으면 없다. */
function spoken(blocks, lang) {
  const said = blocks?.map(({ kind, text, label }) => ({ kind, text: text[lang], label: label[lang] }));
  return said?.every(({ kind, text, label }) => text && (label || (kind !== 'other' && kind !== 'radio'))) ? said : undefined;
}
/** 언어 자료와 같은 모양으로 바꾼다. */
function shaped(shape, blocks, lang) {
  if (shape === 'sentence') return blocks.map(block => block.text).join(lang === 'ja' ? '' : ' ');
  if (shape === 'radio') return blocks.map(block => [block.label, block.text]);
  if (shape === 'call') return [blocks[0].label, blocks[0].text];
  if (shape !== 'name') for (const { kind, text } of blocks) if (kind === 'line' || kind === 'own') markSent(text, kind === 'own');
  if (single.has(shape)) return blocks[0].text;
  const lines = [];
  let talk;
  for (const { kind, text, label } of blocks) {
    if (kind === 'line' || kind === 'own') { talk = undefined; lines.push(text); }
    else if (kind === 'talk') lines.push(talk = { talk: text, lines: [] });
    // 제목 없이 시작한 대화는 조각 이름을 비워 둔다.
    else {
      if (!talk) lines.push(talk = { talk: '', lines: [] });
      talk.lines.push([speakers.has(kind) ? kind : label, text]);
    }
  }
  return lines;
}
const blank = shape => shape === 'record' || shape === 'chat' || shape === 'lines' || shape === 'radio' ? [] : '';

// 같은 일이 잇따라 적히는 동안 문장이 바뀌면 다섯 초에 한 줄로 막아 둔 기록이 두 줄이 된다.
const steadyMs = 5000;
/** 문구가 여럿인 자리에서 하나를 고른다. 앞에 고른 것은 잇따라 내지 않는다. */
export function chooser(list, random = Math.random, now = () => performance.now()) {
  let last = -1, at = -Infinity;
  return () => {
    const time = now();
    if (last < 0 || time - at >= steadyMs) {
      const turn = Math.floor(random() * (last < 0 ? list.length : list.length - 1));
      last = last >= 0 && turn >= last ? turn + 1 : turn;
      at = time;
    }
    return list[last];
  };
}

function merge(pack, lang) {
  const changes = new Map(sent.map(entry => [entry.id, entry])), added = new Map();
  // 저장소 자료는 그대로 두고 복사본을 고친다.
  const out = structuredClone(pack), at = path => path.reduce((place, name) => place[name], out);
  for (const entry of sent) if (addedTalk.test(entry.id) && !entry.off) {
    if (!added.has(entry.slot)) added.set(entry.slot, []);
    added.get(entry.slot).push(entry);
  }
  const said = ({ shape }, entry) => { const blocks = spoken(entry?.blocks, lang); return blocks && shaped(shape, blocks, lang); };
  /** 저장소 문구 하나의 지금 값. 지웠으면 없다. */
  const kept = (slot, id, base) => changes.get(id)?.off ? undefined : said(slot, changes.get(id)) ?? base;

  for (const slot of slots) {
    const { key, path, shape, mode } = slot, extra = added.get(key) ?? [];
    const touched = mode === 'one' || mode === 'any' ? changes.has(baseId(slot)) : sent.some(entry => entry.slot === key && !addedTalk.test(entry.id));
    if (!touched && !extra.length) continue;
    const parent = at(path.slice(0, -1)), name = path.at(-1);
    if (mode === 'one') {
      const value = kept(slot, baseId(slot), parent[name]);
      // 이름은 영어·독일어 자료에 없는 것이 있다. 그 언어에 적지 않았으면 없는 채로 두어 게임이 자료의 이름을 쓴다.
      if (value !== undefined || shape !== 'name') parent[name] = value ?? blank(shape);
    } else if (mode === 'any') {
      const list = [kept(slot, baseId(slot), parent[name]), ...extra.map(entry => said(slot, entry))].filter(value => value !== undefined);
      if (list.length > 1) Object.defineProperty(parent, name, { get: chooser(list), enumerable: true, configurable: true });
      else parent[name] = list[0] ?? blank(shape);
    } else if (mode === 'order') {
      const list = [...parent[name].map((base, i) => [changes.get(baseId(slot, i + 1))?.order ?? i + 1, kept(slot, baseId(slot, i + 1), base)]),
        ...extra.map(entry => [entry.order ?? Infinity, said(slot, entry)])].filter(([, value]) => value !== undefined);
      // 자리가 비면 답 없이 지나간다. 부르는 쪽은 늘 한 줄을 찾는다.
      parent[name] = list.length ? list.sort(([a], [b]) => a === b ? 0 : a - b).map(([, value]) => value) : [''];
    } else if (mode === 'list') {
      // 언어를 바꿔도 번호가 같아야 해서 지웠거나 이 언어에 없는 무전은 빈칸으로 둔다.
      parent[name] = [...parent[name].map((base, i) => kept(slot, baseId(slot, i + 1), base) ?? null), ...extra.map(entry => said(slot, entry) ?? null)];
    } else {
      const all = at(path), pool = [];
      for (const item of rules.memories) {
        const value = kept(slot, baseId(slot, item.id), all[item.id]);
        all[item.id] = value ?? [];
        if (value) pool.push(item);
      }
      for (const entry of extra) {
        const value = said(slot, entry);
        all[entry.id] = value ?? [];
        if (value) pool.push({ id: entry.id });
      }
      pools.set(out, pool);
    }
  }
  return out;
}

/** 받은 문구를 합친 언어 자료. 받은 것이 없으면 저장소 자료 그대로다. */
export function withTalks(pack, lang) {
  if (!sent.length) return pack;
  let found = merged.get(pack);
  if (!found) merged.set(pack, found = merge(pack, lang));
  return found;
}
/** 이동 중의 기억 가운데 지금 언어로 낼 수 있는 것. */
export const memoriesIn = pack => pools.get(pack) ?? rules.memories;
/** 저장에 남기는 본 기억의 번호: 저장소의 기억과 운영 화면에서 더한 기억. 지운 기억의 번호도 남겨 되살렸을 때 이어진다. */
export const isMemoryId = value => memoryIds.has(value) || typeof value === 'string' && addedTalk.test(value);
