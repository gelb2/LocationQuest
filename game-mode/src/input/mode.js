// 입력 방식을 알아낸다. body 에 두 값을 붙이고, 쓰는 중에 바뀌면 따라간다.
//   data-input  = touch(터치 기기) | pointer(마우스·펜) | keyboard(키보드를 마지막으로 씀)
//   data-device = phone(짧은 변이 600px 미만인 창) | tablet(터치 기기) | desktop
// 터치 기기인지는 그림 크기와 같은 기준(picture-size.js)으로 정한다. 터치 기기는 키보드·펜슬·트랙패드를 써도 조작 단추를 남긴다(style.css 의 [data-input=touch]).
// 정본: [전투 단추](../../../design/BATTLE-CANON.md#전투-단추)
import { screenHeight, screenWidth } from '../landscape.js';
import { deviceTier } from '../../../game-map/src/world-real/picture-size.js';
const body = document.body;
const coarse = matchMedia('(pointer: coarse)');
const listeners = new Set();
let handheld;

function setInput(kind) {
  if (body.dataset.input === kind) return;
  body.dataset.input = kind;
  for (const fn of listeners) fn(kind);
}
function measure() {
  const was = handheld;
  handheld = deviceTier() !== 'desktop';
  body.dataset.device = Math.min(screenWidth(), screenHeight()) < 600 ? 'phone' : handheld ? 'tablet' : 'desktop';
  body.dataset.orient = screenWidth() >= screenHeight() ? 'landscape' : 'portrait';
  if (was !== handheld) setInput(handheld ? 'touch' : 'pointer');
}

measure();
window.addEventListener('resize', measure);
window.addEventListener('orientationchange', measure);
// 노트북에서 키보드를 떼거나 붙이면 다시 정한다.
coarse.addEventListener?.('change', measure);

// 터치 화면이 달린 데스크톱은 마지막으로 쓴 입력이 방식을 정한다. 캡처 단계에서 읽어 다른 처리보다 먼저 반영한다.
window.addEventListener('pointerdown', e => { if (!handheld) setInput(e.pointerType === 'touch' ? 'touch' : 'pointer'); }, true);
window.addEventListener('keydown', e => {
  if (handheld || e.ctrlKey || e.metaKey || e.altKey) return;
  if (body.dataset.input === 'touch') setInput('keyboard');
  else if (body.dataset.input === 'pointer') body.dataset.lastKey = '1';
}, true);

// 눌렀던 버튼에 초점이 남으면 다음 Space·Enter 가 그 버튼을 한 번 더 누른다. 누른 뒤에는 초점을 푼다.
// 지도는 전투를 준비하면서 탐색 중에 이 파일을 읽는다. 탐색의 단추는 목록을 닫을 때 돌아갈 자리라 초점을 그대로 둔다.
const playing = () => body.dataset.battle !== undefined || document.documentElement.dataset.original !== undefined;
document.addEventListener('click', e => { const b = playing() && e.target.closest?.('button'); if (b && e.detail) b.blur(); });
// iOS Safari 는 두 손가락 확대·더블탭 확대를 페이지에 적용한다. 조작과 겹치므로 막는다.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => e.preventDefault());
// 맥의 Safari 와 맥 앱은 트랙패드로 벌리고 오므리는 것을 휠이 아니라 gesturechange 로 알린다. Chrome 처럼 `ctrlKey` 를 켠 휠로 바꿔 줌을 다루는 곳들이 함께 쓰게 한다.
// 화면을 짚은 손가락의 벌리기도 gesturechange 로 오지만, 그것은 손가락의 자리로 이미 읽는다.
let fingers = 0, spread = 1;
document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') fingers = e.isPrimary ? 1 : fingers + 1; }, true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, e => { if (e.pointerType === 'touch') fingers = Math.max(0, fingers - 1); }, true);
document.addEventListener('gesturestart', () => { spread = 1; });
document.addEventListener('gesturechange', e => {
  const before = spread;
  spread = e.scale;
  if (fingers || !(before > 0 && spread > 0)) return;
  e.target.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 * Math.log(spread / before), ctrlKey: true, clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true }));
});

export const inputMode = { get kind() { return body.dataset.input; }, get device() { return body.dataset.device; }, onChange: fn => listeners.add(fn) };
