// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 아르고스의 이야기를 잇는 조립. 작전의 누적(주행거리, 격파)과 읽던 자리를 갖고, 나머지는 모듈이 갖는다.
import { argosCopy } from '../copy/argos.js';
import { tickerPlan } from '../copy/ticker.js';
import { argosChapters } from './chapters.js';
import { combatRadio } from './combat-radio.js';
import { argosJourney } from './journey.js';
import { argosLog } from './log.js';
import { memoryWalk } from './memories.js';
import { aside, later, placeItem, read } from './phrases.js';
import { argosRadio } from './radio.js';
import { nameReplies } from './replies.js';
import { keepArgos, nonnegative } from './saved.js';
import { unreadRecords } from './unread.js';
import { beat } from '../breach.js';

// 주행거리는 이만큼 갈 때마다 저장에 올린다.
const savedMetres = 100;

export function createArgos({ storage, reset, random = Math.random, view, reboot = () => {}, euljiroReady = () => {}, routePrinted = () => {} }) {
  const { state, persist } = keepArgos(storage, reset), ticker = tickerPlan();
  ticker.prime();
  let time = 0, savedAt = state.driven;
  const now = () => time, memories = memoryWalk(state, random, persist), log = argosLog(view, now, random), replies = nameReplies(state, persist, log);
  const combat = combatRadio(ticker, state, random, now), radio = argosRadio({ ticker, state, persist, random, view, now, combat, log, replies });
  const unread = unreadRecords(state, persist, view), chapters = argosChapters({ state, persist, view, log, radio, unread });
  const journey = argosJourney({ ticker, state, persist, random, log, radio, chapters, reboot, euljiroReady, routePrinted });
  chapters.settle();
  /** 다음 기억을 연다. 방송이 딸린 기억은 말풍선과 함께 내보낸다. */
  function recall() {
    const memory = memories.take();
    return memory && placeItem(() => argosCopy().memories[memory.id], memory, undefined, radio.cue(radio.tie(memory.radio)));
  }

  const { place, loop, district, water, routeSelected } = journey, { canFinish, approachSillim } = chapters, { fieldLog, hostileUnit } = log;
  return {
    state, canFinish, place, approachSillim, loop, district, water, routeSelected, combat: combat.event, strikeRadio: combat.strike, pairRadio: combat.pair, struck: combat.struck, fieldLog, hostileUnit,
    prime: ticker.prime, persist, unread,
    /** 타격 발동 알림. 읽던 말풍선을 멈추고 끼어든다. */
    notice(write) { const line = later(write); log.read(aside(() => [read(line) ?? ''], { urgent: true })); },
    /** 타격의 발동 알림. 짝인 무전(`pairRadio`)은 이 말풍선이 열리고 0.25초 뒤에 나간다. 자리를 골라 부른 타격은 안내가 사라진 것이 보이게 같은 시간을 비운다. */
    launched(write, picked) {
      const line = later(write);
      combat.cue();
      log.read(aside(() => [read(line) ?? ''], { urgent: true, first: true, wait: picked ? beat * 1000 : 0, opened: combat.lead, read: combat.lead }));
    },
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
