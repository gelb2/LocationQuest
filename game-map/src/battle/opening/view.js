// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
import { openingText } from './copy.js';
import { openingEffects } from './effects.js';
import { markup } from './markup.js';
import { openingParts } from './parts.js';
import { showAt } from './phases.js';

/** 첫 화면을 숨겨 둔 채 글꼴과 화면 크기를 준비한다. 장면의 시간과 소리는 출발 단추에서 시작한다. */
export function prepareOpeningView(pictures, tongue, still) {
  const frame = document.createElement('div');
  frame.lang = tongue;
  frame.inert = true;
  frame.dataset.openingStandby = '';
  frame.innerHTML = markup;
  const screen = openingParts(frame, openingText(tongue), pictures, still);
  const fx = openingEffects(frame.querySelector('#fx-canvas'), still);
  // 첫 장면의 글만 놓는다. 신호음과 효과는 실제 시간표에서 시작한다.
  showAt(0, { screen, once() {} });

  let width, height, safe;
  function size() {
    const wide = frame.clientWidth, high = frame.clientHeight;
    if (!wide || !high) return;
    const edge = parseFloat(getComputedStyle(frame).getPropertyValue('--safe-right')) || 0;
    if (wide === width && high === height && edge === safe) return;
    fx.resize(width = wide, height = high, safe = edge);
  }
  document.body.append(frame);
  size();
  const observer = new ResizeObserver(size);
  observer.observe(frame);
  // 같은 너비와 높이에서도 방향이 바뀌면 카메라 구멍 쪽 여백이 달라진다.
  window.addEventListener('resize', size);

  return {
    root: frame, screen, fx, still,
    show() {
      frame.id = 'argos-opening';
      delete frame.dataset.openingStandby;
      frame.inert = false;
    },
    dispose() {
      observer.disconnect();
      window.removeEventListener('resize', size);
      const canvas = frame.querySelector('#fx-canvas');
      if (canvas) canvas.width = canvas.height = 0;
      frame.remove();
    },
  };
}
