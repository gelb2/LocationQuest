// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
import { language } from '../../shared/copy/index.js';
import { showAt } from './phases.js';
import { openingSound } from './sound.js';
import { T_TOTAL } from './timeline.js';
import { prepareOpeningView } from './view.js';
import './opening.css';

const fade = { out: 600, in: 900, calm: 34, frames: 3, longest: 1500 };
const frame = () => new Promise(requestAnimationFrame);
/** 새 화면이 고르게 나올 때까지 기다린다. 첫 장들은 그래픽 자료를 올리느라 늦다. */
async function steady() {
  const until = performance.now() + fade.longest;
  let last = await frame();
  for (let good = 0; good < fade.frames && performance.now() < until;) {
    const now = await frame();
    good = now - last < fade.calm ? good + 1 : 0;
    last = now;
  }
}

/** 제미니가 만든 오프닝 v9를 화면 전체를 덮는 칸 하나에 그린다. 투입을 준비하는 동안의 로딩 화면이다. */
export function openingShow({ pictures, files, onSkip }) {
  const audio = openingSound(files), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = { ...audio, end: stopPlaying };
  let request, tick, ended = true;
  // `ready` 는 투입할 준비가 끝난 뒤, `wanted` 는 준비 중에 건너뛰기를 누른 상태, `leaving` 은 오프닝을 다 덮고 다음 화면을 여는 동안, `left` 는 뒤로 가기를 누른 뒤다.
  let standby = prepareOpeningView(pictures, language(), reduced.matches);
  let view, root, screen, fx, dark, began = 0, hidden, done = new Set(), over, finish, ready = false, wanted = false, leaving = false, left = false;
  const once = (key, work) => { if (!done.has(key)) { done.add(key); work(); } };

  function step(now) {
    const t = Math.min(T_TOTAL, Math.max(0, now - began) / 1000);
    screen.progress(t / T_TOTAL);
    showAt(t, { screen, fx, sound, once });
    // 원본처럼 92.74초에 음악을 멈추고 마지막 장면에 머문다. 준비가 더 걸려도 그대로 기다린다.
    if (t >= T_TOTAL) { sound.end(); finish(); return; }
    fx.draw(t);
    schedule();
  }
  function schedule() {
    if (request !== undefined) return;
    // 같은 화면을 잇는 동안 같은 함수를 쓰고, 예약을 취소할 때 그 함수도 놓는다.
    tick ??= function draw(now) {
      if (tick !== draw) return;
      request = undefined;
      step(now);
    };
    request = requestAnimationFrame(tick);
  }
  function cancelStep() {
    const previous = request;
    request = tick = undefined;
    if (previous !== undefined) cancelAnimationFrame(previous);
  }
  function stopPlaying() {
    if (ended) return;
    ended = true;
    cancelStep();
    audio.end();
  }
  function watch() {
    if (ended || leaving) return;
    if (document.hidden) {
      if (hidden === undefined) {
        hidden = performance.now();
        cancelStep();
        sound.hold();
      }
      return;
    }
    if (hidden === undefined) return;
    began += performance.now() - hidden;
    hidden = undefined;
    sound.resume();
    schedule();
  }
  /** 준비가 끝난 뒤에는 화면을 누르거나 키를 눌러 바로 전투로 간다. 준비 중 누르면 감속을 풀어 끝나는 대로 곧바로 넘어간다. 오프닝이 덮은 동안의 손짓은 뒤의 지도에 닿지 않는다. */
  function press(event) {
    event.stopPropagation();
    if (event.type === 'keydown') {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || /^F\d/.test(event.key)) return;
      event.preventDefault();
    } else if (event.type !== 'pointerdown') return;
    if (ready) { wanted = true; finish(); }
    else if (!wanted) { wanted = true; onSkip?.(); }
  }
  /** 검게 덮는다. */
  function darken() {
    if (dark) return dark.covered;
    const black = root.appendChild(document.createElement('div'));
    black.className = 'black';
    dark = { black, covered: black.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade.out, easing: 'ease-in', fill: 'forwards' }).finished };
    return dark.covered;
  }
  const handed = ['pointerdown', 'pointerup', 'click', 'wheel', 'touchstart', 'touchmove'];
  function listen(on) {
    const change = on ? 'addEventListener' : 'removeEventListener';
    for (const type of handed) root[change](type, press);
    window[change]('keydown', press, true);
    document[change]('visibilitychange', watch);
  }
  function drop() {
    if (!root) return;
    listen(false);
    sound.end();
    view.dispose();
    view = root = screen = fx = dark = hidden = undefined;
    wanted = leaving = left = false;
    done = new Set();
    dispatchEvent(new CustomEvent('lq:opening', { detail: { on: false } }));
  }
  /** 다음 투입의 출격 단추에서 DOM을 새로 만들고 크기를 재지 않게 작전 화면을 열 때 숨겨 둔다. */
  function prepareStandby() {
    if (root) return;
    const tongue = language(), still = reduced.matches;
    if (standby && (standby.root.lang !== tongue || standby.still !== still)) {
      standby.dispose();
      standby = undefined;
    }
    standby ??= prepareOpeningView(pictures, tongue, still);
  }
  return {
    get on() { return Boolean(root); },
    wake() { sound.wake(); prepareStandby(); },
    /** 출격하기를 누른 그 자리에서 부른다. 소리도 그 손짓으로 켜진다. */
    begin() {
      if (root) return;
      dispatchEvent(new CustomEvent('lq:opening', { detail: { on: true } }));
      ready = wanted = false;
      over = new Promise(resolve => { finish = resolve; });
      prepareStandby();
      view = standby;
      standby = undefined;
      ({ root, screen, fx } = view);
      view.show();
      listen(true);
      sound.begin();
      began = performance.now();
      performance.mark('오프닝 시작');
      ended = false;
      if (document.hidden) watch();
      else schedule();
    },
    /** 오프닝이 끝나거나 화면을 누르면 검게 덮고, `commit` 으로 전투를 연 뒤 시작 지점에서 밝힌다. `sounds` 는 화면이 바뀌는 동안 모드의 소리를 넘기는 일이다.
     * 뒤로 가기를 눌렀으면 전투를 밝히지 않는다. 덮은 채로 두었다가 뒤로 간 탐색을 밝히거나, 첫 화면이 서면 걷는다(mapped/change-mode.js). */
    async leave(sounds, commit) {
      ready = true;
      performance.mark('오프닝 뒤 준비 끝');
      if (wanted) finish();
      await over;
      await darken();
      leaving = true;
      sound.end();
      root.querySelector('#stage')?.remove();
      sounds(fade.in / 1000);
      const steps = commit(), back = left;
      while (steps?.next && !steps.next().done) await frame();
      await steady();
      left = false;
      if (back) return;
      performance.mark('오프닝에서 전투로');
      await dark.black.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade.in, easing: 'ease-out', fill: 'forwards' }).finished;
      drop();
    },
    /** 뒤로 가기를 눌렀다. 소리를 바로 끄고 검게 덮는다. 하던 준비가 끝나는 대로 `leave` 가 이어 간다. */
    quit() {
      if (!root || leaving) return;
      left = true;
      sound.end();
      finish();
      darken();
    },
    /** 투입하지 못했다. 덮은 것을 바로 걷는다. */
    drop,
    /** 문서를 떠날 때 대기 화면과 음원 URL을 모두 거둔다. */
    dispose() {
      drop();
      standby?.dispose();
      standby = undefined;
      audio.dispose?.();
    },
  };
}
