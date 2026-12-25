// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { preparationGuard } from '../../mapped/one-mode.js';
import { dropBattle, keepBattle } from './kept.js';

/** 전투를 세우는 일. 이 페이지에서 준비가 실패했는지와 세우는 중인 작전을 들고 있다. `apart` 는 한 번에 한 모드만 들고 있는 터치 기기, `cover` 는 로딩 막을 덮는 함수다. */
export function battleStage({ store, apart, cover }) {
  const guard = preparationGuard(store, window);
  let staging, broken = false;
  return {
    guard,
    /** 준비에 실패했다. 받지 못한 모듈은 이 페이지에서 다시 받지 않으므로 다음 투입 때 페이지를 새로 연다. */
    get broken() { return broken; },
    broke() { broken = true; },
    async raise(mode, { at, progress, operation, address }) {
      // 작전 화면에서 출발지까지 다 지어 두었으면 막 없이 투입한다. 30초를 기다려도 다 짓지 못한 자동 출발처럼 지을 것이 남았으면 그 순간부터 막을 덮는다.
      if (mode.battleReady && mode.startReady?.(operation)) return mode.stageBattle(at, progress, operation);
      const waiting = cover(), work = () => mode.stageBattle(at, progress, operation, waiting);
      if (apart && operation) staging = { operation, address: address() };
      try { await (apart ? guard.run(work) : work()); } finally { waiting?.close(); }
    },
    /** 사용자가 전투에서 나왔다. */
    drop() { dropBattle(window); },
    over() { staging = undefined; },
    /** 그래픽 연결이 끊겨 다시 열 때 이어 갈 자리를 남긴다. 투입을 준비하다 끊기면 고른 작전으로 전투를 연다. */
    handOver(place, { switching, fighting }) {
      if (switching) guard.keep();
      if (staging) history.pushState({ argosOperation: staging.operation }, '', staging.address);
      else history.replaceState({ ...history.state, mapRecovery: place }, '');
      if (fighting) keepBattle(window, place, history.state.argosOperation);
    },
  };
}
