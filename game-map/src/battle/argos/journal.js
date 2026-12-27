// 정본: [아르고스 기록](../../../../design/BATTLE-CANON.md#아르고스-기록)

const key = 'lq:argos-journal';
const limits = { news: 80, radio: 80, log: 120, talk: 160 };
/** 다시 연 전투의 말풍선이 앞서 적은 것인지 뒤에서 이만큼 살핀다. */
const again = 4;
const broadcast = /^(?:CNN|GNN|CBC)\b/;
const shelf = (kind, text) => (kind === 'radio' || kind === 'log') && broadcast.test(text) ? 'news' : kind;
// 갈래를 다시 나누기 전(version 1)에는 말풍선에 뜬 글과 적의 일이 모두 작전 로그에 있었다. 네 언어의 머리말로 가려 옮긴다.
const fought = /^> (?:적 유닛|차체 피격|HOSTILE_UNIT|HULL_IMPACT|敵ユニット|車体被弾|FEINDEINHEIT|RUMPFTREFFER)/;
const driven = /^> (?:출발점 설정|경로 선택|경로 이탈|경로 장애물|광고판|교량 통과|입력 없음|ORIGIN_SET|ROUTE_|PATH_OBSTRUCTION|BILLBOARD|BRIDGE_TRANSIT|NO INPUT|出発点設定|経路|広告看板|橋梁通過|入力なし|STARTPUNKT|ROUTE|HINDERNIS|WERBETAFEL|BRÜCKENQUERUNG|KEINE EINGABE)/;
const moved = (kind, text) => kind !== 'log' ? kind : fought.test(text) ? 'radio' : driven.test(text) ? 'log' : 'talk';

// 화면에 나온 글만 남긴다. 말풍선에 뜬 글은 모두 사용자·시스템 갈래다. 아직 열리지 않은 기록은 원본에서 가져오지 않는다.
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
    const rows = (saved?.version === 1 || saved?.version === 2) && saved[kind];
    if (!Array.isArray(rows)) continue;
    for (const text of rows) {
      if (typeof text !== 'string' || !text.length || text.length > 8192) continue;
      put(shelf(saved.version === 1 ? moved(kind, text) : kind, text), text);
    }
  }
  function flush() {
    if (!pending) return;
    pending = false;
    try { storage?.setItem(key, JSON.stringify({ version: 2, ...entries })); } catch {}
  }
  return {
    /** 넣은 갈래를 돌려준다. `was` 는 이어지는 말풍선이 앞서 적은 묶음이다. 그 묶음을 늘려 적는다. */
    append(kind, text, was) {
      if (!text || !Object.hasOwn(entries, kind)) return;
      const on = shelf(kind, text), rows = entries[on];
      let at = was === undefined ? -1 : rows.lastIndexOf(was);
      // 다 읽기 전에 닫은 말풍선은 다시 열 때 처음부터 한 번 더 뜬다. 사이에 시작 줄이 끼어도 기록에는 한 번만 둔다.
      if (at < 0 && on === 'talk') for (let i = rows.length - 1; i >= Math.max(0, rows.length - again) && at < 0; i--) {
        if (rows[i] === text || rows[i].startsWith(text + '\n')) return on;
        if (text.startsWith(rows[i] + '\n')) at = i;
      }
      if (at < 0) put(on, text); else rows[at] = text;
      pending = true;
      return on;
    },
    latest(kind) { return entries[kind].slice().reverse(); },
    flush,
  };
}
