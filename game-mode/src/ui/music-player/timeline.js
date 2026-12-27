// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 지금 곡의 시각: 들은 자리, 길이, 생방송, 재생목록의 몇째 영상. 시각 막대를 끄는 일도 여기서 받는다.
import { musicTime } from './values.js';

/** `from` 은 처음 값, `seek` 는 사용자가 고른 자리로 옮긴다. */
export function playerTimeline({ range, now, full }, from, seek) {
  let { position, duration, live, listed } = from, seeking = false;
  const show = seconds => {
    position = seconds;
    now.textContent = live ? 'LIVE' : musicTime(seconds); full.textContent = live ? '' : duration ? musicTime(duration) : '—:—';
    range.max = duration || 1; range.disabled = live || !duration; if (!seeking) range.value = live ? 0 : Math.min(seconds, duration || 1);
    range.style.setProperty('--played', (duration && !live ? seconds / duration * 100 : 0) + '%');
  };
  range.addEventListener('pointerdown', () => { seeking = true; });
  range.addEventListener('input', () => { show(+range.value); if (!seeking) seek(+range.value); });
  const release = () => { if (seeking) { seeking = false; seek(+range.value); } };
  for (const type of ['pointerup', 'blur', 'change']) range.addEventListener(type, release);
  return {
    show,
    /** 소리 장치가 알려 준 시각을 적는다. 막대를 끄는 동안에는 끌던 자리를 둔다. */
    heard: seconds => show(seeking ? +range.value : seconds),
    /** 새 곡의 시각으로 바꾼다. */
    fresh(item) { live = false; duration = item.seconds ?? 0; listed = 0; },
    rewind() { position = 0; },
    lasts(seconds) { duration = seconds; }, airs(on) { live = on; }, lists(index) { listed = index; },
    get position() { return position; }, get duration() { return duration; }, get live() { return live; }, get listed() { return listed; }, get seeking() { return seeking; },
  };
}
