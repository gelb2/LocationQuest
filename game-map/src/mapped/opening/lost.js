// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { language, say } from '../../shared/copy/index.js';
import { centerOf } from '../mode-address.js';
import { GraphicsLost, lostAtStart, mayReopen, reloadInFront, tellFailure } from '../open-failure.js';

/** 여는 지도 하나의 그래픽 연결을 지켜본다. 끊기면 페이지를 다시 열어 복구하고, 지도를 보여 주기 전에 또 끊기면 원인을 알린다. */
export function graphicsWatch(mount, signal) {
  let leaving = false, lost, reopen;
  mount.addEventListener('lq:graphics-lost', () => {
    if (leaving) return;
    if (reopen) return reopen();
    if (mayReopen()) { leaving = true; tellFailure('graphics_lost'); reloadInFront(); }
    else lost = new GraphicsLost();
  }, { signal });
  return {
    /** 페이지를 떠나는 중이다. 뒤따르는 일을 하지 않는다. */
    get leaving() { return leaving; },
    get lost() { return lost; },
    leave() { leaving = true; },
    /** 앞 화면이 끊긴 지도를 놓고 온 것이라 지도 없이 안내만 띄운다. */
    refuse: () => lost = new GraphicsLost(),
    check() { if (lost) throw lost; },
    /** 만드는 도중에 끊긴 실패인지 보고, 맞으면 한 번 다시 연다. 앞 화면의 그래픽 메모리가 풀리기 전에는 다시 열어도 또 끊기므로 잠시 기다린다. */
    failed(reason) {
      if (leaving || lost || !lostAtStart(reason)) return;
      lost = new GraphicsLost();
      if (mayReopen()) { leaving = true; tellFailure('graphics_lost'); setTimeout(() => reloadInFront(), 1500); }
    },
    /** 보여 준 뒤에는 끊길 때 `run` 을 부른다. */
    shown(run) { reopen = run; },
  };
}

/** 보여 준 지도가 끊겼다. 보던 자리를 `handOver` 로 남기고 페이지를 다시 연다. GPU에만 남긴 지도 자료와 모듈의 전투 상태를 함께 다시 만든다. */
export function reopenLost(candidate, origin, region, handOver) {
  candidate.suspend(true);
  const start = candidate.mode?.recoveryStart, point = start?.at ?? candidate.looking?.(), there = origin && point && centerOf(origin, point);
  handOver({ there, start, region });
  tellFailure('graphics_lost');
  reloadInFront();
}

/** 그리기가 멈춘 지도에 띄우는 창. 이어 그리거나 지도를 다시 연다. */
export function stalledNotice(mount, signal, { ignored, reopen }) {
  let alert;
  mount.addEventListener('lq:frame-stalled', event => {
    if (signal.aborted || ignored() || alert?.isConnected) return;
    const panel = alert = document.createElement('dialog');
    panel.className = 'frame-stalled';
    panel.dataset.tongue = ''; panel.dataset.sayLabel = '화면 복구'; panel.lang = language(); panel.setAttribute('aria-label', say('화면 복구'));
    const text = document.createElement('p'), worded = (made, line) => { made.dataset.say = line; made.textContent = say(line); return made; };
    const button = label => { const made = worded(document.createElement('button'), label); made.type = 'button'; return made; };
    worded(text, '화면이 멈췄습니다.');
    const resume = button('계속하기'), reload = button('지도 다시 열기');
    panel.append(text, resume, reload);
    panel.onkeydown = e => e.stopPropagation();
    panel.oncancel = e => { e.preventDefault(); resume.click(); };
    resume.onclick = () => { panel.remove(); event.detail.retry(); };
    reload.onclick = () => { panel.remove(); reopen(); };
    document.body.append(panel); panel.showModal();
  }, { signal });
  signal.addEventListener('abort', () => { alert?.remove(); }, { once: true });
}
