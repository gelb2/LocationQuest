// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { preparationGuard } from '../../mapped/one-mode.js';
import { dropBattle, keepBattle } from './kept.js';

/** 전투를 세울 때 작전과 복구 자리를 기록한다. `apart` 는 준비를 시작한 기록을 남길 터치 기기다. */
export function battleStage({ store, apart, cover, city }) {
  const guard = preparationGuard(store, window);
  let staging;
  return {
    guard,
    async raise(mode, { at, progress, operation, record }) {
      const waiting = cover(), work = () => mode.stageBattle(at, progress, operation, waiting);
      if (operation) staging = record;
      try { await (apart ? guard.run(work) : work()); } finally { waiting?.close(); }
    },
    /** 사용자가 전투에서 나왔다. */
    drop() { dropBattle(window, city); },
    over() { staging = undefined; },
    /** 그래픽 연결이 끊겨 다시 열 때 이어 갈 자리를 남긴다. 투입을 준비하다 끊기면 고른 작전으로 전투를 연다. */
    handOver(place, { switching, fighting }) {
      if (switching) guard.keep();
      if (staging) staging();
      else history.replaceState({ ...history.state, mapRecovery: place }, '');
      if (fighting) keepBattle(window, place, history.state.argosOperation, false, true, city);
    },
  };
}
