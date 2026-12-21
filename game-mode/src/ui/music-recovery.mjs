// 정본: [음악 플레이어](../../README.md#음악-플레이어)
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
    return music;
  } catch { /* 저장소를 열 수 없거나 값이 깨졌으면 평소처럼 시작한다. */ }
}

export function saveMapMusic(state, music) {
  if (!state?.mapRecovery || !music) return;
  try { sessionStorage.setItem(key, JSON.stringify(music)); } catch { /* 음악을 저장하지 못해도 지도는 복구한다. */ }
}
