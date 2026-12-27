// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
// 같은 탭의 지도 복구에서 한 번만 읽는다. 음량과 음소거는 기존 소리 설정을 쓴다.
const key = 'lq-map-music-recovery';

export function takeMapMusic(state) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    if (!state?.mapRecovery) return;
    const music = JSON.parse(raw);
    if (typeof music?.videoId !== 'string' || typeof music.playing !== 'boolean' || typeof music.live !== 'boolean') return;
    if (!Number.isFinite(music.seconds) || music.seconds < 0 || !Number.isFinite(music.duration) || music.duration < 0) return;
    if (music.recovering !== undefined && typeof music.recovering !== 'boolean') return;
    return music;
  } catch { /* 저장소를 열 수 없거나 값이 깨졌으면 평소처럼 시작한다. */ }
}

export function saveMapMusic(state, music) {
  if (!state?.mapRecovery || !music) return;
  try { sessionStorage.setItem(key, JSON.stringify(music)); } catch { /* 음악을 저장하지 못해도 지도는 복구한다. */ }
}

// 같은 자리에서 다시 실패하면 사용자가 직접 재생할 때까지 기다린다.
// 한 곡을 계속 들을 때는 곡 시각과 경과 시간이 함께 5초 이상 늘어야 다음 복구를 허용한다.
export function musicErrorRecovery(pending = false) {
  let first, last;
  const interrupt = () => { first = last = undefined; };
  const reset = () => { pending = false; interrupt(); };
  return {
    get pending() { return pending; },
    begin(code) {
      if (pending || (code !== 5 && code !== '5')) return false;
      pending = true;
      return true;
    },
    progress(seconds, ms) {
      if (!pending || seconds === last?.seconds) return;
      if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(ms)) return interrupt();
      const elapsed = last && (ms - last.ms) / 1000;
      const step = last && seconds - last.seconds;
      const sample = { seconds, ms };
      // 주행 검사와 같은 표본 간격과 이동 상한을 쓴다. 정지와 위치 이동을 진행 시간에 넣지 않는다.
      if (!last || elapsed <= 0 || elapsed > 2.5 || step <= 0 || step > elapsed * 1.2 + .15) first = sample;
      last = sample;
      const span = (ms - first.ms) / 1000, played = seconds - first.seconds;
      if (span < 5) return;
      // 짧은 간격마다 허용한 오차가 누적돼도 전체 구간은 정상 속도로 진행해야 한다.
      if (Math.abs(played - span) > 1) first = sample;
      else if (played >= 5) reset();
    },
    interrupt, reset
  };
}
