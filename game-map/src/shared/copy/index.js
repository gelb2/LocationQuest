// 정본: [네 언어](../../../../game-mode/README.md#네-언어)
// 저장과 계산에는 한국어 이름을 그대로 쓰고, 화면에 적는 순간에만 고른 언어로 바꾼다.
import { isOwn, own } from './own.js';
import { spellName } from './names.js';
import { pickList } from '../../pick-list.js';

export const tongues = { ko: '한국어', en: 'English', ja: '日本語', de: 'Deutsch' };
const key = 'lq-language';
// 전투 문구와 탐색 문구를 따로 두고, 받은 뒤에 하나로 합친다.
const joined = async (battle, explore) => {
  const [base, more] = await Promise.all([battle, explore]);
  return { ...base, ui: { ...more.ui, ...base.ui }, names: { ...more.names, ...base.names } };
};
const load = {
  en: () => joined(import('./en.js'), import('./explore/en.js')),
  ja: () => joined(import('./ja.js'), import('./explore/ja.js')),
  de: () => joined(import('./de.js'), import('./explore/de.js')),
};
const korean = { ui: {}, names: {} };
/** 외국어 문구. 받은 것은 남기고 못 받은 것은 잊어 다음에 다시 받는다. */
export function languagePacks(load, wait, report = console.error) {
  const kept = {};
  const get = name => kept[name] ??= load[name]().catch(async () => { await wait(); return load[name](); })
    .catch(error => { kept[name] = undefined; throw error; });
  return { get, all: () => Promise.all(Object.keys(load).map(name => get(name).catch(report))) };
}
const packs = languagePacks(load, () => new Promise(resolve => setTimeout(resolve, 250)));
let tongue = 'ko', pack = korean, wanted = 0;
const spelled = new Map();
const locales = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', de: 'de-DE' };

export const language = () => tongue;
export const spokenPack = () => pack;
/** 로마자 글은 같은 뜻에 글자가 두 배쯤 든다. 한 글자에 주는 시간을 줄여 읽는 시간을 맞춘다. */
export const letterPace = () => tongue === 'en' || tongue === 'de' ? .55 : 1;

export function fill(text, values) {
  const filled = text.replace(/\{([A-Z][A-Z0-9]*)\}/g, (all, name) => values[name] ?? all);
  // 값을 채운 줄도 혼잣말 갈래를 잇는다.
  if (isOwn(text)) own(filled);
  return filled;
}
/** 화면 문구. 한국어 문장이 그대로 찾는 말이다. */
export function say(text, values) {
  const said = pack.ui[text] ?? text;
  return values ? fill(said, values) : said;
}
/** 거리와 수를 고른 언어의 방식으로 적는다. */
export const number = (value, options) => value.toLocaleString(locales[tongue], options);
/** 영어와 독일어는 하나일 때 말이 다르다. */
export const stopCount = count => count === 1 ? say('1곳') : say('{N}곳', { N: count });
/** 장소·동·다리 이름. 정해 둔 이름이 없으면 소리대로 옮겨 적는다. */
export function placeName(name) {
  if (tongue === 'ko' || !name) return name;
  let text = pack.ui[name] ?? pack.names[name] ?? spelled.get(name);
  if (text === undefined) spelled.set(name, text = spellName(name, tongue));
  return text;
}

const writers = new WeakMap();
/** 값이 섞인 글처럼 `data-say` 로 적을 수 없는 것은 적는 함수를 남겨, 언어를 바꿀 때 다시 부른다. 같은 요소에는 마지막에 남긴 것만 부른다. */
export function written(element, write) {
  writers.set(element, write);
  element.dataset.written = '';
  write(element);
  return element;
}
/** 말이 정해진 요소에 표지를 달아 언어를 바꿀 때 다시 적는다. */
export function relabel(root = document) {
  // 같은 글을 다시 적어도 브라우저는 배치를 새로 계산한다. 달라진 것만 적는다.
  for (const element of root.querySelectorAll('[data-say]')) { const text = say(element.dataset.say); if (element.textContent !== text) element.textContent = text; }
  for (const element of root.querySelectorAll('[data-say-label]')) { const text = say(element.dataset.sayLabel); if (element.getAttribute('aria-label') !== text) element.setAttribute('aria-label', text); }
  for (const element of root.querySelectorAll('[data-written]')) writers.get(element)?.(element);
  for (const element of root.querySelectorAll('[data-tongue]')) if (element.lang !== tongue) element.lang = tongue;
}

export async function speak(next, records) {
  if (!Object.hasOwn(tongues, next)) return;
  const ticket = ++wanted;
  const loaded = next === 'ko' ? korean : await packs.get(next);
  if (ticket !== wanted) return;
  tongue = next; pack = loaded;
  spelled.clear();
  records?.confirm(key, next);
  relabel();
  dispatchEvent(new Event('lq:language'));
}

/** 앞서 고른 언어, 없으면 브라우저 언어로 연다. 네 언어가 아니면 영어다. */
export function browserTongue(saved, languages) {
  if (Object.hasOwn(tongues, saved ?? '')) return saved;
  for (const name of languages) { const short = name.slice(0, 2).toLowerCase(); if (Object.hasOwn(tongues, short)) return short; }
  return 'en';
}
let opening;
/** 로딩에서 고른 언어로 연다. 단추를 누른 뒤 받는 것이 없도록 나머지 언어의 문구도 여기서 받는다. */
export function openLanguage() {
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* 브라우저 언어로 연다 */ }
  return opening ??= Promise.all([speak(browserTongue(saved, navigator.languages ?? [navigator.language ?? 'ko'])), packs.all()])
    .catch(() => { opening = undefined; });
}

/** 멈춤 화면의 언어 네 칸. */
export function languageKeys(name, signal, records) {
  const group = document.createElement('div');
  group.className = name;
  group.dataset.sayLabel = '언어';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', say('언어'));
  const keys = Object.entries(tongues).map(([value, text]) => {
    const key = document.createElement('button');
    key.type = 'button'; key.lang = value; key.textContent = text;
    key.addEventListener('click', () => { if (value !== tongue) speak(value, records).catch(() => {}); }, { signal });
    group.append(key);
    return key;
  });
  const mark = () => { for (const key of keys) key.setAttribute('aria-pressed', String(key.lang === tongue)); };
  addEventListener('lq:language', mark, { signal });
  mark();
  return group;
}
/** 작전 지도 위쪽 줄의 언어 목록. */
export function languageList(name, signal, records) {
  const list = pickList({ className: name, label: say('언어'), value: tongue,
    items: Object.entries(tongues).map(([value, text]) => [value, text, value]),
    change: value => speak(value, records).catch(() => { list.value = tongue; }) });
  addEventListener('lq:language', () => {
    list.value = tongue;
    for (const element of list.children) element.setAttribute('aria-label', say('언어'));
  }, { signal });
  return list;
}
