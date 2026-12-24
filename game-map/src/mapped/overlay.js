// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { tellFailure } from './open-failure.js';

/** 지도가 서기 전과 열지 못했을 때 지도 자리에 띄우는 판. `reloads()` 가 참이면 다시 열기 단추가 페이지를 새로 연다. */
export function mapOverlay(overlay, reloads) {
  return {
    show(title, next, { action, reload } = {}) {
      const heading = document.createElement('h2'); heading.textContent = title;
      overlay.replaceChildren(heading);
      if (action) { const text = document.createElement('p'); text.textContent = action; overlay.append(text); }
      if (next) {
        const retry = document.createElement('button');
        retry.type = 'button'; retry.textContent = '다시 열기';
        // 전투는 실패한 파일과 모듈을 이 페이지가 기억할 때가 있어 늘 새로 연다.
        if (reload || reloads()) retry.onclick = () => location.reload();
        else retry.dataset.mode = next;
        overlay.append(retry);
        tellFailure('map_failed');
      }
      overlay.hidden = false;
    },
    /** 보던 탐색 지도 위에 투입하지 못했음을 알린다. 닫으면 탐색을 잇는다. */
    stopped(title, again) {
      const heading = document.createElement('h2'), actions = document.createElement('div');
      heading.textContent = title;
      actions.className = 'overlay-actions';
      for (const [name, press] of [['다시 열기', again], ['닫기']]) {
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = name;
        button.onclick = () => { overlay.hidden = true; press?.(); };
        actions.append(button);
      }
      overlay.replaceChildren(heading, actions);
      overlay.hidden = false;
    },
    hide() { overlay.hidden = true; },
  };
}
