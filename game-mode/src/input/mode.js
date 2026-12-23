// 입력 방식을 알아낸다. body 에 두 값을 붙이고, 쓰는 중에 바뀌면 따라간다.
//   data-input  = touch(손가락) | pointer(마우스·펜) | keyboard(키보드를 마지막으로 씀)
//   data-device = phone(짧은 변이 600px 미만) | tablet(터치 기기) | desktop
// 데스크톱 화면은 원본과 같게 두고, 터치 화면에서만 조작 패드·접는 패널이 보인다(style.css 의 [data-input=touch]).
import { screenHeight, screenWidth } from '../landscape.js';
const body = document.body;
const coarse = matchMedia('(pointer: coarse)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const hasTouch = () => navigator.maxTouchPoints > 0 || coarse.matches;
const listeners = new Set();

function setInput(kind) {
  if (body.dataset.input === kind) return;
  body.dataset.input = kind;
  for (const fn of listeners) fn(kind);
}
function measure() {
  const short = Math.min(screenWidth(), screenHeight());
  body.dataset.device = short < 600 ? 'phone' : (hasTouch() && !fine.matches ? 'tablet' : 'desktop');
  body.dataset.orient = screenWidth() >= screenHeight() ? 'landscape' : 'portrait';
}

body.dataset.input = hasTouch() && !fine.matches ? 'touch' : 'pointer';
measure();
window.addEventListener('resize', measure);
window.addEventListener('orientationchange', measure);

// 마지막으로 쓴 입력이 방식을 정한다. 캡처 단계에서 읽어 다른 처리보다 먼저 반영한다.
window.addEventListener('pointerdown', e => setInput(e.pointerType === 'touch' ? 'touch' : 'pointer'), true);
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (body.dataset.input === 'touch' && hasTouch()) setInput('keyboard');
  else if (body.dataset.input === 'pointer') body.dataset.lastKey = '1';
}, true);

// 눌렀던 버튼에 초점이 남으면 다음 Space·Enter 가 그 버튼을 한 번 더 누른다. 누른 뒤에는 초점을 푼다.
document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && e.detail) b.blur(); });
// iOS Safari 는 두 손가락 확대·더블탭 확대를 페이지에 적용한다. 조작과 겹치므로 막는다.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => e.preventDefault());

export const inputMode = { get kind() { return body.dataset.input; }, get device() { return body.dataset.device; }, onChange: fn => listeners.add(fn) };
