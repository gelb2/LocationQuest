// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 작전의 누적(주행거리, 격파)과 읽던 자리, 저장할 때를 정한다.
import { keepArgos, nonnegative } from './saved.js';

// 주행거리는 이만큼 갈 때마다 저장에 올린다.
const savedMetres = 100;

export function createArgosState({ storage, reset, random = Math.random, view, reboot = () => {}, euljiroReady = () => {}, routePrinted = () => {}, story = true }, { ids, createStory }) {
  const { state, persist } = keepArgos(storage, reset, ids);
  let time = 0, savedAt = state.driven;
  const now = () => time;
  const { ticker, memories, log, replies, combat, radio, unread, chapters, journey, recall, notice, launched } =
    createStory({ state, persist, now, random, view, reboot, euljiroReady, routePrinted, story });

  const { place, loop, district, water, routeSelected } = journey, { canFinish, approachSillim } = chapters, { fieldLog, hostileUnit } = log;
  return {
    state, canFinish, place, approachSillim, loop, district, water, routeSelected, combat: combat.event, strikeRadio: combat.strike, pairRadio: combat.pair, struck: combat.struck, fieldLog, hostileUnit,
    prime: ticker.prime, persist, unread, notice, launched,
    aim: log.aim,
    travel(metres) {
      if (!(metres > 0 && Number.isFinite(metres))) return;
      const before = state.driven;
      state.driven += metres;
      radio.drove(metres);
      if (state.driven - savedAt >= savedMetres) { savedAt = state.driven; persist(); }
      chapters.passed('drivenM', before);
      memories.walk(metres);
    },
    /** 적 한 기를 격파했다. */
    killed(land) {
      const before = state.kills;
      if (state.kills < Number.MAX_SAFE_INTEGER) state.kills++;
      persist();
      chapters.passed('kills', before);
      combat.killed(land);
    },
    /** `resortie` 는 결산 판의 재출격이다. 작전의 누적은 두고 진행률만 새 회차로 잰다. */
    deploy(lines, fresh, metres, resortie) {
      journey.clear(fresh);
      chapters.clear(fresh);
      memories.clear();
      log.clear(fresh);
      combat.lead();
      if (fresh) { replies.clear(); combat.clear(); state.driven = state.kills = savedAt = 0; }
      radio.clear(fresh);
      if (fresh || resortie) { radio.newRoute(); radio.measure(0); }
      // 작전 화면에서 고른 길은 따로 알려 오지 않아 투입할 때 거리를 받는다.
      if (metres > 0 && Number.isFinite(metres)) radio.measure(metres);
      chapters.settle();
      chapters.review();
      log.push({ lines });
      replies.resume();
      persist();
    },
    start(lines) { log.start(lines); chapters.review(); replies.resume(); unread.tell(); persist(); },
    read(chapter, offset) {
      if (state.chapters.has(chapter) && nonnegative(offset) && (chapter !== state.reading.chapter || offset !== state.reading.offset)) {
        state.reading = { chapter, offset };
        persist();
      }
    },
    /** reading 이면 화면을 덮은 글을 읽는 중이라 말풍선은 그 줄에서 기다린다. */
    step(at, reading = false) { time = at; radio.step(); log.step(recall); log.speak(reading); },
    hush() { log.hush(); radio.hush(); combat.lead(); },
    /** 언어를 바꾸면 떠 있는 방송과 말풍선을 새 언어로 이어 보인다. */
    retell() { radio.retell(); log.retell(); },
  };
}
