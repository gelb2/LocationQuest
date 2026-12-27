// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 이어하기에 남는 값. 칸마다 바꾸는 모듈이 하나다.
// journey.js: visited scanned empty early loops awaitingEuljiro pendingReturn · chapters.js: chapters reconPending · radio.js: heard said washingtonPending routeTotalM routeTravelledM nextProgressNews
// replies.js: nameCalls repliesDue · memories.js: recalled · unread.js: unreadChapters unreadNews · state.js: driven kills reading
import { isMemoryId } from '../copy/talks.js';
import { isTickerId, recentKept } from '../copy/ticker.js';
import { broadcasts, districts, places, reconChapters, returnChapters, sillim, washington } from './tables.js';

const key = 'lq:argos', version = 1;
const memoryIds = { has: isMemoryId };
// 들은 기록에는 방송한 상황과, 한 번만 나오게 정한 무전의 번호가 남는다.
const heardIds = { has: value => broadcasts.has(value) || isTickerId(value) };
const valid = (values, allowed) => new Set(Array.isArray(values) ? values.filter(value => allowed.has(value)) : []);
export const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const chapterNumbers = new Set(Array.from({ length: 11 }, (_, i) => i + 1));

export function readArgos(storage, reset) {
  let saved;
  try {
    if (reset) storage?.removeItem(key);
    else saved = JSON.parse(storage?.getItem(key));
  } catch {}
  const data = saved?.version === version ? saved : {};
  const chapters = valid(data.chapters, chapterNumbers);
  chapters.add(1);
  const reading = data.reading, scanned = valid(data.scanned, places);
  const loops = nonnegative(data.loops) ? data.loops : 0;
  const heard = valid(data.heard, heardIds);
  const nameCalls = nonnegative(data.nameCalls) ? data.nameCalls : 0;
  // 상황마다 이 기기에서 나온 문구를 새것부터 적는다. 새 작전으로 들은 기록을 비워도 남는다.
  const said = {};
  for (const slot of broadcasts) {
    const saved = data.said?.[slot];
    const kept = Array.isArray(saved) ? saved.filter(id => heardIds.has(id)) : [];
    // 이 칸이 없던 때의 기록에서 들은 방송은 원문을 들은 것이다.
    if (!kept.length && heard.has(slot)) kept.push(slot);
    said[slot] = Array.from({ length: recentKept }, (_, i) => kept[i] ?? null);
  }
  const awaitingEuljiro = data.awaitingEuljiro ?? (loops >= 1 && scanned.has(sillim));
  return {
    visited: valid(data.visited, places), scanned, empty: valid(data.empty, districts),
    // 이번 바퀴에 말풍선으로 연 이동 중의 기억. 연 차례대로 남고, 이 칸이 없던 때의 기록은 빈 것으로 읽는다.
    recalled: [...valid(data.recalled, memoryIds)],
    chapters, heard, loops, said,
    // 아직 열어 보지 않은 새 문건. 이 칸이 없던 때의 기록은 모두 본 것으로 읽는다.
    unreadChapters: new Set([...valid(data.unreadChapters, chapterNumbers)].filter(number => chapters.has(number))), unreadNews: data.unreadNews === true,
    // 진행률 뉴스의 분모와 분자. 분모는 고른 길 전체(이미 달린 거리 + 남은 거리), 분자는 이 바퀴에서 달린 거리다.
    // 0 은 경로를 모르는 상태다. 이 칸이 없던 때의 기록도 0 이다.
    routeTotalM: Number.isFinite(data.routeTotalM) && data.routeTotalM >= 0 ? data.routeTotalM : 0,
    routeTravelledM: Number.isFinite(data.routeTravelledM) && data.routeTravelledM >= 0 ? data.routeTravelledM : 0,
    // 다음에 낼 진행률 뉴스의 순번. 이어하기에서 지난 지점의 뉴스를 다시 쏟지 않게 남긴다.
    nextProgressNews: nonnegative(data.nextProgressNews) ? data.nextProgressNews : 0,
    // 한 작전의 누적. 이 칸이 없던 때의 기록은 0 에서 센다.
    driven: Number.isFinite(data.driven) && data.driven >= 0 ? data.driven : 0,
    kills: nonnegative(data.kills) ? data.kills : 0,
    washingtonPending: heard.has(washington) && data.washingtonPending === true,
    early: data.early === true,
    awaitingEuljiro: awaitingEuljiro === true && returnChapters.some(number => !chapters.has(number)),
    pendingReturn: nonnegative(data.pendingReturn) ? data.pendingReturn : 0,
    nameCalls,
    repliesDue: nonnegative(data.repliesDue) && data.repliesDue <= Math.min(nameCalls, broadcasts.size) ? data.repliesDue : 0,
    reconPending: data.reconPending === true && reconChapters.some(number => !chapters.has(number)),
    reading: chapters.has(reading?.chapter) && nonnegative(reading.offset) ? { chapter: reading.chapter, offset: reading.offset } : { chapter: 1, offset: 0 },
  };
}

/** 저장한 값과, 바뀐 값을 다시 적는 함수. */
export function keepArgos(storage, reset) {
  const state = readArgos(storage, reset);
  const serialize = () => JSON.stringify({ version, ...state }, (_, value) => value instanceof Set ? [...value] : value);
  const persist = () => {
    if (storage?.mark) storage.mark(key, serialize);
    else try { storage?.setItem(key, serialize()); } catch {}
  };
  return { state, persist };
}
