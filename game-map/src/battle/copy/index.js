// 정본: [네 언어](../../../../game-mode/README.md#네-언어)
// 저장과 계산에는 한국어 이름을 그대로 쓰고, 화면에 적는 순간에만 고른 언어로 바꾼다.
import { isOwn, own } from './own.js';
import { spellName } from './names.js';

export const tongues = { ko: '한국어', en: 'English', ja: '日本語', de: 'Deutsch' };
const key = 'lq-language';
const load = { en: () => import('./en.js'), ja: () => import('./ja.js'), de: () => import('./de.js') };
const korean = { ui: {}, names: {} };
let tongue = 'ko', pack = korean, wanted = 0;
const spelled = new Map();

export const language = () => tongue;
export const spokenPack = () => pack;
/** 로마자 글은 같은 뜻에 글자가 두 배쯤 든다. 한 글자에 주는 시간을 줄여 읽는 시간을 맞춘다. */
export const letterPace = () => tongue === 'en' || tongue === 'de' ? .55 : 1;

export function fill(text, values) {
  const filled = text.replace(/\{([A-Z]+)\}/g, (all, name) => values[name] ?? all);
  // 값을 채운 줄도 혼잣말 갈래를 잇는다.
  if (isOwn(text)) own(filled);
  return filled;
}
/** 화면 문구. 한국어 문장이 그대로 찾는 말이다. */
export function say(text, values) {
  const said = pack.ui[text] ?? text;
  return values ? fill(said, values) : said;
}
/** 영어와 독일어는 하나일 때 말이 다르다. */
export const stopCount = count => count === 1 ? say('1곳') : say('{N}곳', { N: count });
/** 장소·동·다리 이름. 정해 둔 이름이 없으면 소리대로 옮겨 적는다. */
export function placeName(name) {
  if (tongue === 'ko' || !name) return name;
  let text = pack.ui[name] ?? pack.names[name] ?? spelled.get(name);
  if (text === undefined) spelled.set(name, text = spellName(name, tongue));
  return text;
}

/** 말이 정해진 요소에 표지를 달아 언어를 바꿀 때 다시 적는다. */
export function relabel(root = document) {
  // 같은 글을 다시 적어도 브라우저는 배치를 새로 계산한다. 달라진 것만 적는다.
  for (const element of root.querySelectorAll('[data-say]')) { const text = say(element.dataset.say); if (element.textContent !== text) element.textContent = text; }
  for (const element of root.querySelectorAll('[data-say-label]')) { const text = say(element.dataset.sayLabel); if (element.getAttribute('aria-label') !== text) element.setAttribute('aria-label', text); }
  for (const element of root.querySelectorAll('[data-tongue]')) if (element.lang !== tongue) element.lang = tongue;
}

export async function speak(next, records) {
  if (!Object.hasOwn(tongues, next)) return;
  const ticket = ++wanted;
  const loaded = next === 'ko' ? korean : await load[next]();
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
export function openLanguage() {
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* 브라우저 언어로 연다 */ }
  return opening ??= speak(browserTongue(saved, navigator.languages ?? [navigator.language ?? 'ko'])).catch(() => { opening = undefined; });
}

export function languagePicker(name, signal, records) {
  const picker = document.createElement('select');
  picker.className = name;
  picker.dataset.sayLabel = '언어';
  picker.setAttribute('aria-label', say('언어'));
  for (const [value, label] of Object.entries(tongues)) {
    const option = document.createElement('option');
    option.value = value; option.textContent = label; option.lang = value;
    picker.append(option);
  }
  picker.value = tongue;
  picker.addEventListener('change', () => speak(picker.value, records).catch(() => { picker.value = tongue; }));
  addEventListener('lq:language', () => { picker.value = tongue; }, { signal });
  return picker;
}
