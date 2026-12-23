// 정본: [가로 화면](../../design/UI-CANON.md#가로-화면)
// 세로로 든 휴대폰·태블릿에서 game-map/src/landscape.css 가 화면을 90도 돌린다. 여기서는 손가락 자리와 요소의 자리를 돌린 화면의 좌표로 바꾼다.
// 돌리지 않는 기기와 페이지에서는 브라우저가 준 값을 그대로 돌려준다.
const root = globalThis.document?.documentElement;
const upright = globalThis.matchMedia?.('(orientation: portrait) and (pointer: coarse)');

/** 화면을 돌린 방향. 1은 시계 방향, -1은 반시계 방향, 0은 돌리지 않음. */
export function screenTurn() {
  const way = root?.dataset?.landscape;
  return upright?.matches ? way === 'cw' ? 1 : way === 'ccw' ? -1 : 0 : 0;
}
/** 브라우저 창의 한 점을 돌린 화면의 좌표로 바꾼다. width·height 는 창의 크기다. */
export const turnX = (turn, x, y, height) => turn > 0 ? y : turn < 0 ? height - y : x;
export const turnY = (turn, x, y, width) => turn > 0 ? width - x : turn < 0 ? x : y;
/** 창에서 잰 네모를 돌린 화면의 네모로 바꾼다. */
export function turnBox(turn, box, width, height) {
  if (!turn) return box;
  const left = turn > 0 ? box.top : height - box.bottom, top = turn > 0 ? width - box.right : box.left;
  return { x: left, y: top, left, top, right: left + box.height, bottom: top + box.width, width: box.height, height: box.width };
}

export const screenWidth = () => screenTurn() ? innerHeight : innerWidth;
export const screenHeight = () => screenTurn() ? innerWidth : innerHeight;
export const boxOf = element => turnBox(screenTurn(), element.getBoundingClientRect(), innerWidth, innerHeight);
/** 돌린 화면의 좌표에 있는 맨 위 요소. */
export function elementAt(x, y) {
  const turn = screenTurn();
  return turn ? document.elementFromPoint(turn > 0 ? innerWidth - y : y, turn > 0 ? x : innerHeight - x) : document.elementFromPoint(x, y);
}

/** 그리기 크기. 주소창이 접히거나 휴대폰을 돌려도 기기 화면의 긴 변과 짧은 변을 그대로 써서 그림 버퍼를 다시 잡지 않는다.
 * 창이 기기 화면보다 훨씬 작으면(화면 나누기) 창의 크기를 쓴다. */
export function pictureSize(width, height, long, short) {
  const steady = width <= long && height <= short && width >= long * .7 && height >= short * .7 && Math.max(width / long, height / short) >= .98;
  return steady ? [long, short] : [width, height];
}
export function pictureOf(width, height) {
  if (!['cw', 'ccw'].includes(root?.dataset?.landscape) || !matchMedia('(pointer: coarse)').matches) return [width, height];
  return pictureSize(width, height, Math.max(screen.width, screen.height), Math.min(screen.width, screen.height));
}

// iPadOS Safari 는 screen.orientation.angle 을 가로에서도 0으로 알린다. HeavyMach 에서 잰 대로 window.orientation 을 먼저 쓴다.
const heldAngle = () => ((typeof window.orientation === 'number' ? window.orientation : screen.orientation?.angle ?? 0) + 360) % 360;
/** 기기를 눕힌 쪽. 기기의 오른쪽 변이 위로 가면 cw, 왼쪽 변이 위로 가면 ccw. pull 은 오른쪽 변이 위일 때 양수다. */
export const heldSide = pull => pull > 6 ? 'cw' : pull < -6 ? 'ccw' : undefined;

const places = {}, kinds = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel'];
for (const name of ['clientX', 'clientY', 'pageX', 'pageY']) places[name] = { value: 0, configurable: true };
let held;
/** 듣는 쪽보다 먼저 사건의 좌표를 돌린 화면의 값으로 바꿔 적는다. 지도 조작(OrbitControls)과 전투 조작이 같은 값을 읽는다. */
function turnEvent(event) {
  const turn = screenTurn();
  if (!turn) return;
  held = event; // 듣는 쪽이 모두 읽을 때까지 적어 둔 값을 지킨다.
  const { clientX, clientY } = event;
  places.clientX.value = places.pageX.value = turnX(turn, clientX, clientY, innerHeight);
  places.clientY.value = places.pageY.value = turnY(turn, clientX, clientY, innerWidth);
  Object.defineProperties(event, places);
}

/** 이 페이지를 가로 화면으로 연다. `turn` 이 없으면 크기를 html 상자에서 읽게만 한다. */
export function openLandscape(turn) {
  root.dataset.landscape = turn ? 'cw' : 'off';
  if (!turn) return;
  for (const kind of kinds) addEventListener(kind, turnEvent, { capture: true, passive: true });
  if (!matchMedia('(pointer: coarse)').matches) return;
  const hold = side => { if (side && root.dataset.landscape !== side) { root.dataset.landscape = side; dispatchEvent(new Event('resize')); } };
  // 눕혔다가 세울 때 그림이 뒤집히지 않게 마지막에 눕힌 쪽을 기억한다.
  const landed = () => { if (!upright.matches) hold({ 90: 'cw', 270: 'ccw' }[heldAngle()]); };
  addEventListener('orientationchange', landed);
  landed();
  // 설치한 앱과 전체 화면의 Android 는 양쪽 가로로 고정된다. 고정할 수 없는 브라우저는 거절하고, 그때는 CSS 회전을 쓴다.
  try { screen.orientation?.lock?.('landscape')?.catch(() => {}); } catch { /* 고정할 수 없으면 CSS 회전을 쓴다. */ }
  // 기기의 회전 잠금으로 세로에 묶였을 때는 중력으로 눕힌 쪽을 안다. 권한 창 없이 읽을 수 있을 때만 읽는다.
  const Motion = globalThis.DeviceMotionEvent;
  if (!Motion) return;
  // iOS 는 중력의 부호가 반대다(HeavyMach 에서 iPad mini 6 으로 잰 값).
  const sign = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) ? -1 : 1;
  const tilt = ({ accelerationIncludingGravity: pull }) => { if (pull && heldAngle() === 0) hold(heldSide(sign * pull.x)); };
  const listen = () => (upright.matches ? addEventListener : removeEventListener)('devicemotion', tilt);
  const ready = () => { upright.addEventListener('change', listen); listen(); };
  if (typeof Motion.requestPermission !== 'function') ready();
  else Motion.requestPermission().then(answer => { if (answer === 'granted') ready(); }).catch(() => {});
}
