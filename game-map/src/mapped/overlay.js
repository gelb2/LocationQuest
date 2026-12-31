// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { watchQuiet } from '../../../game-mode/src/arrivals.js';
import { say } from '../shared/copy/index.js';
import { allowReopen } from '../shared/entry-pass.js';
import { stalledMap } from '../shared/opening-words.js';
import { openPage } from './fresh-page.js';
import { tellFailure } from './open-failure.js';

/** 언어를 바꾸면 `relabel` 이 다시 적는 글. */
function worded(tag, text) {
  const element = document.createElement(tag);
  element.dataset.say = text; element.textContent = say(text);
  return element;
}

/** 보던 모드를 새 페이지로 다시 연다. */
const reopen = () => { allowReopen(); void openPage(location.href, globalThis, { reload: true }); };

/** 지도가 서기 전과 열지 못했을 때 지도 자리에 띄우는 판. `reloads()` 가 참이면 다시 열기 단추가 페이지를 새로 연다. */
export function mapOverlay(overlay, reloads) {
  let unwatch;
  /** 여는 동안 통신이 멈추면 판에 있던 것 아래에 안내와 단추를 붙이고, 다시 오면 뗀다. */
  function watch(word) {
    let notice = [];
    unwatch = watchQuiet(stalled => {
      for (const part of notice.splice(0)) part.remove();
      if (!stalled) return;
      const retry = word('button', '다시 열기');
      retry.type = 'button';
      retry.onclick = reopen;
      notice = [...[stalledMap.title, stalledMap.action].filter(Boolean).map(text => word('p', text)), retry];
      overlay.append(...notice);
    });
  }
  return {
    show(title, next, { action, reload } = {}) {
      unwatch?.();
      const heading = worded('h2', title);
      overlay.replaceChildren(heading);
      if (action) overlay.append(worded('p', action));
      if (next) {
        const retry = worded('button', '다시 열기');
        retry.type = 'button';
        // 전투는 실패한 파일과 모듈을 이 페이지가 기억할 때가 있어 늘 새로 연다.
        if (reload || reloads()) retry.onclick = reopen;
        else retry.dataset.mode = next;
        overlay.append(retry);
        tellFailure('map_failed');
      } else watch(worded);
      overlay.hidden = false;
    },
    /** 보던 탐색 지도 위에 투입하지 못했음을 알린다. 닫으면 탐색을 잇는다. */
    stopped(title, again) {
      unwatch?.();
      const heading = worded('h2', title), actions = document.createElement('div');
      actions.className = 'overlay-actions';
      for (const [name, press] of [['다시 열기', again], ['닫기']]) {
        const button = worded('button', name);
        button.type = 'button';
        button.onclick = () => { overlay.hidden = true; press?.(); };
        actions.append(button);
      }
      overlay.replaceChildren(heading, actions);
      overlay.hidden = false;
    },
    hide() { unwatch?.(); overlay.hidden = true; },
  };
}
