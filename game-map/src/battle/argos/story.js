// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
import { argosCopy } from '../copy/argos.js';
import { isTickerId, recentKept, tickerPlan } from '../copy/ticker.js';
import { isMemoryId } from '../copy/talks.js';
import { argosChapters } from './chapters.js';
import { combatRadio } from './combat-radio.js';
import { argosJourney } from './journey.js';
import { argosLog } from './log.js';
import { memoryWalk } from './memories.js';
import { aside, later, placeItem, read } from './phrases.js';
import { argosRadio } from './radio.js';
import { nameReplies } from './replies.js';
import { readArgos as readSavedArgos } from './saved.js';
import { unreadRecords } from './unread.js';
import { beat } from '../breach.js';
import { createArgosState } from './state.js';

const ids = { isMemoryId, isTickerId, recentKept };

export function readArgos(storage, reset) {
  return readSavedArgos(storage, reset, ids);
}

export function createArgos(options) {
  return createArgosState(options, { ids, createStory });
}

function createStory({ state, persist, now, random, view, reboot, euljiroReady, routePrinted, story }) {
  const ticker = tickerPlan();
  ticker.prime();
  const memories = memoryWalk(state, random, persist, story), log = argosLog(view, now, random), replies = nameReplies(state, persist, log);
  const combat = combatRadio(ticker, state, random, now), radio = argosRadio({ ticker, state, persist, random, view, now, combat, log, replies, story });
  const unread = unreadRecords(state, persist, view), chapters = argosChapters({ state, persist, view, log, radio, unread });
  const journey = argosJourney({ ticker, state, persist, random, log, radio, chapters, reboot, euljiroReady, routePrinted });
  chapters.settle();
  return {
    ticker, memories, log, replies, combat, radio, unread, chapters, journey,
    /** 다음 기억을 연다. 방송이 딸린 기억은 말풍선과 함께 내보낸다. */
    recall() {
      const memory = memories.take();
      return memory && placeItem(() => argosCopy().memories[memory.id], memory, undefined, radio.cue(radio.tie(memory.radio)));
    },
    /** 타격 발동 알림. 읽던 말풍선을 멈추고 끼어든다. */
    notice(write) { const line = later(write); log.read(aside(() => [read(line) ?? ''], { urgent: true })); },
    /** 타격의 발동 알림. 짝인 무전(`pairRadio`)은 이 말풍선이 열리고 0.25초 뒤에 나간다. 자리를 골라 부른 타격은 안내가 사라진 것이 보이게 같은 시간을 비운다. */
    launched(write, picked) {
      const line = later(write);
      combat.cue();
      log.read(aside(() => [read(line) ?? ''], { urgent: true, first: true, wait: picked ? beat * 1000 : 0, opened: combat.lead, read: combat.lead }));
    },
  };
}
