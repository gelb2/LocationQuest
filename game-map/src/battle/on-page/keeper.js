// 정본: [뒤로 내렸다 돌아올 때](../../../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
import { cityOf, keepBattle } from './kept.js';

/** 전투 중인 자리를 남긴다. 앱을 내리면 브라우저가 알리지 않고 닫을 때가 있어 내리는 순간과 전투 중 15초마다 적는다. 무너진 건물의 목록은 길어서 내리거나 떠날 때만 적는다. `place()` 는 지금 전투의 자리이고 전투가 아니면 비어 있다. */
export function keepPlace(place, city = cityOf(window.location.search)) {
  const keep = (left, ruins = true) => keepBattle(window, place(), history.state?.argosOperation, left, ruins, city);
  const life = new AbortController(), { signal } = life;
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); }, { signal });
  const timer = setInterval(() => { if (!document.hidden) keep(false, false); }, 15000);
  window.addEventListener('pagehide', event => {
    if (history.state?.mapRecovery) return;
    keep(!document.hidden);
    // 서울은 작전이 있는 화면 기록에만 자리를 남긴다. 광주에는 작전이 없다.
    if (event.persisted || (city === 'seoul' && !history.state?.argosOperation)) return;
    const checkpoint = place();
    if (checkpoint) history.replaceState({ ...history.state, argosCheckpoint: checkpoint }, '');
  }, { signal });
  return () => { life.abort(); clearInterval(timer); };
}
