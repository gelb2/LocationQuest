// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { flightLead, flightPeriod, makeFlyover } from './flyover.js';

/** 비행하는 카메라에서 탐색을 누르면 내려앉는 자리. 땅 조각이 없는 곳이면 보는 곳으로 간다. */
export function landingFocus({ camera, target }, frame, index) {
  const focus = camera.position.clone().lerp(target, .72);
  if (!index.tiles[frame.at(focus.x, focus.z)]) focus.copy(target);
  return focus;
}

/** `탐색` 을 누르기 전에 내려앉을 자리의 파일을 받아 둔다. 첫 로딩은 처음 몇 초의 자리를 받고, 비행하는 동안 그만큼 앞서 받는다.
 * 한 바퀴를 모두 받으면 2026-12-25 자료로 91조각 60MB라 로딩에 넣지 않는다. `receive(id)` 는 파일을 받아 브라우저에 간직하게만 한다. */
export function landingFiles({ frame, index, reach, receive, ahead = flightLead + 3, report = console.error }) {
  const scout = makeFlyover(frame), held = new Set();
  let running;
  function due(seconds) {
    const ids = new Set();
    for (let t = seconds; t <= seconds + ahead; t += .5) {
      scout.at(t % flightPeriod);
      const { x, z } = landingFocus(scout, frame, index);
      for (const { id } of frame.around(x, z, reach)) if (index.tiles[id] && !held.has(id)) ids.add(id);
    }
    return [...ids];
  }
  /** 받는 동안 다시 부르면 하던 일을 돌려준다. 못 받은 조각은 다음에 다시 받는다. `stopped` 가 참이면 새 조각을 받기 시작하지 않는다. */
  return function follow(seconds, { progress, stopped } = {}) {
    return running ??= (async () => {
      const waiting = due(seconds);
      await Promise.all(Array.from({ length: 3 }, async () => {
        for (let id; !stopped?.() && (id = waiting.shift());) {
          held.add(id);
          try { await receive(id); } catch (error) { held.delete(id); if (error?.name !== 'AbortError') report(error); }
          progress?.();
        }
      }));
    })().finally(() => { running = undefined; });
  };
}
