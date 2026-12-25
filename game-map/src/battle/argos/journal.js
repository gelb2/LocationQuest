// 정본: [아르고스 기록](../../../../game-mode/README.md#아르고스-기록)
import { splitTalk, talkRecord } from './talk.js';

const key = 'lq:argos-journal';
const limits = { news: 80, radio: 80, log: 120, talk: 80 };
const broadcast = /^(?:GNN|CBC)\b/;
const shelf = (kind, text) => kind === 'radio' && broadcast.test(text) ? 'news' : kind;

// 화면에 끝까지 표시한 묶음만 남긴다. 아직 열리지 않은 기록은 원본에서 가져오지 않는다.
export function journal(storage, reset) {
  let saved, pending = false;
  try {
    if (reset) storage?.removeItem(key);
    else saved = JSON.parse(storage?.getItem(key));
  } catch {}
  const entries = { news: [], radio: [], log: [], talk: [] };
  const put = (kind, text) => {
    const rows = entries[kind];
    rows.push(text);
    if (rows.length > limits[kind]) rows.shift();
  };
  for (const kind of Object.keys(entries)) {
    const rows = saved?.version === 1 && saved[kind];
    if (!Array.isArray(rows)) continue;
    for (const text of rows) {
      if (typeof text !== 'string' || !text.length || text.length > 8192) continue;
      // 말풍선을 두기 전에 저장한 작전 로그에서도 대화를 떼어 옮긴다.
      const { log, talks } = kind === 'log' ? splitTalk(text.split('\n')) : { log: [text], talks: [] };
      if (log.length) put(shelf(kind, text), kind === 'log' ? log.join('\n') : text);
      for (const talk of talks) put('talk', talkRecord(talk));
    }
  }
  function flush() {
    if (!pending) return;
    pending = false;
    try { storage?.setItem(key, JSON.stringify({ version: 1, ...entries })); } catch {}
  }
  return {
    /** 넣은 갈래를 돌려준다. */
    append(kind, text) {
      if (!text || !Object.hasOwn(entries, kind)) return;
      const on = shelf(kind, text);
      put(on, text);
      pending = true;
      return on;
    },
    latest(kind) { return entries[kind].slice().reverse(); },
    flush,
  };
}
