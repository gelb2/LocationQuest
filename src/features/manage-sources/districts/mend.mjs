// 정본: [자치구 소식 번역](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-번역)
// 사람이 옮긴 글을 발행할 때와 앱에 담을 때 함께 쓴다. 이미 받은 자료에 남은 한국어도 같은 표로 바꾼다.
// Cloud Run 이미지는 이 폴더만 담는다.
import guideWords from './guide-words.json' with { type: 'json' };
import nameWords from './name-words.json' with { type: 'json' };

const hangul = /[\uAC00-\uD7A3\u3131-\u318E]/u;
const others = ['en', 'ja', 'de'];
const fields = { events: ['title', 'place'], places: ['name', 'hours', 'closed'] };
export const handWords = Object.freeze({ ...nameWords, ...guideWords });

/** 외국어 칸의 글. 한글이 섞였으면 없는 것으로 본다. */
export const foreign = text => text && !hangul.test(text) ? text : undefined;

/** 지도 목록의 외국어 칸에 남은 한국어를 표의 글로 바꾼다. `swaps` 는 같은 글을 화면에서도 바꾸는 데 쓴다. */
export function mendMap(raw) {
  const data = JSON.parse(raw);
  const swaps = Object.fromEntries(others.map(lang => [lang, new Map()]));
  let changed = false;
  for (const [list, keys] of Object.entries(fields)) for (const item of data[list] ?? []) for (const key of keys) for (const lang of others) {
    const text = item[key], now = text?.[lang] ?? text?.ko;
    if (!now || foreign(now)) continue;
    const said = handWords[text.ko]?.[lang] ?? handWords[now]?.[lang];
    if (!said) continue;
    text[lang] = said;
    swaps[lang].set(now, said);
    changed = true;
  }
  return { map: changed ? JSON.stringify(data) : raw, swaps };
}

const escape = text => text.replace(/[&<>"']/gu, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[sign]);

/** 공개 구 화면에서 글 한 덩어리가 통째로 표나 `swaps` 와 같을 때만 바꾼다. 한국어 원문 자리는 그대로 둔다. */
export function mendPage(html, lang, swaps) {
  if (!others.includes(lang)) return html;
  const table = Object.entries(handWords).flatMap(([source, said]) => said[lang] ? [[source, said[lang]]] : []);
  const found = new Map([...table, ...swaps[lang]].map(([source, said]) => [escape(source), escape(said)]));
  return html.replace(/(<[^<>]*>)([^<]+)(?=<)/gu, (all, tag, text) => !tag.includes(' lang="ko"') && found.has(text) ? tag + found.get(text) : all);
}
