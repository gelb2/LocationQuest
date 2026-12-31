// 정본: [타임랩스](../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
import { clockFor, dayTimeOf } from '../sun-path.js';
import { dayTimes } from './day-time.js';
import { say, written } from '../shared/copy/index.js';
import { mountTimeline } from './timeline.js';

/** 지도의 시각. 2D와 3D 지도 모두 시간 막대로 옮긴다. 촬영용 지도와 다른 페이지 안의 지도에는 막대가 없어 빛 단추로 옮긴다.
 * `flow` 는 막대가 흐를 때, `relight` 는 단추로 바꿀 때 부른다. */
export function dayClock({ stage, light, clock, named, still, battle, storageKey, layout, spaceToPlay, flow, relight }) {
  const times = Object.keys(dayTimes), nextTime = () => times[(times.indexOf(time) + 1) % times.length];
  let time = named ?? dayTimeOf(clock), naming;
  const bar = still || window.top !== window ? undefined : mountTimeline(stage, { battle, clock, storageKey, layout, spaceToPlay, change(next) {
    clock = next;
    flow();
    nameSoon();
  } });
  function nameTime() {
    written(light, () => {
      // 지도의 소리(sound/ambience.js)는 이 값으로 하루의 때를 읽는다.
      light.dataset.time = time;
      light.textContent = say(dayTimes[nextTime()]);
      light.setAttribute('aria-label', say('지금은 {NOW} 풍경입니다. {NEXT} 풍경으로 바꾸기', { NOW: say(dayTimes[time]), NEXT: say(dayTimes[nextTime()]) }));
    });
  }
  // 단추에 적은 때로 지도의 소리(sound/ambience.js)가 하루의 어느 때인지 안다. 시계가 흐르는 동안 2초에 한 번까지 바꾼다.
  function nameSoon() {
    const name = dayTimeOf(clock);
    if (!light || naming || name === time) return;
    naming = setTimeout(() => { naming = undefined; time = dayTimeOf(clock); nameTime(); }, 2000);
  }
  light?.removeAttribute('aria-pressed');
  if (light) nameTime();
  light?.addEventListener('click', () => {
    time = nextTime();
    clock = clockFor(time, clock.day);
    nameTime();
    bar?.set(clock);
    relight();
  });
  return {
    get now() { return clock; },
    get night() { return dayTimeOf(clock) === 'night'; },
    /** 지도에 건넬 시각. 막대가 없는 2D 지도는 단추에 적은 하루의 때를 쓴다. */
    sun: view => view === '2d' && !bar || (still && named) ? time : clock,
    hide() { bar?.show(false); },
    close() { clearTimeout(naming); bar?.close(); },
    show(view, fighting) {
      if (light) light.hidden = Boolean(bar);
      bar?.setMode(fighting);
      bar?.show(view === '2d' || view === '3d');
    },
  };
}
