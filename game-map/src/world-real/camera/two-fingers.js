// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 두 손가락: 벌리면 두 손가락 가운데로 확대하고, 돌리면 돌고, 함께 위아래로 밀면 기울어진다.
import { pinchFactor } from './explore-zoom.js';

/** `zoom(factor, at, soon)` 은 approach.js 의 `by` 다. 듣기를 그만두는 함수를 준다. */
export function twoFingerTurn(canvas, orbit, zoom) {
  const fingers = new Map();
  let pair;
  const twoFingers = () => {
    const [a, b] = [...fingers.values()];
    return { angle: Math.atan2(b.y - a.y, b.x - a.x), apart: Math.hypot(b.x - a.x, b.y - a.y), across: (a.x + b.x) / 2, middle: (a.y + b.y) / 2 };
  };
  const touchDown = event => {
    if (event.pointerType !== 'touch') return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    pair = fingers.size === 2 ? twoFingers() : undefined;
  };
  const touchMove = event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size !== 2 || !pair || !orbit.enabled) return;
    const next = twoFingers(), turn = next.angle - pair.angle;
    orbit.rotateLeft(-Math.atan2(Math.sin(turn), Math.cos(turn)));
    // As the right button: moved up, the view tilts towards the horizon, as map apps do.
    orbit.rotateUp((next.middle - pair.middle) / Math.max(1, canvas.clientHeight) * Math.PI);
    orbit.update();
    zoom(pinchFactor(pair.apart, next.apart), { clientX: next.across, clientY: next.middle }, true);
    pair = next;
  };
  const touchUp = event => {
    fingers.delete(event.pointerId);
    pair = fingers.size === 2 ? twoFingers() : undefined;
  };
  canvas.addEventListener('pointerdown', touchDown);
  canvas.addEventListener('pointermove', touchMove);
  for (const kind of ['pointerup', 'pointercancel']) canvas.addEventListener(kind, touchUp);
  return () => {
    canvas.removeEventListener('pointerdown', touchDown);
    canvas.removeEventListener('pointermove', touchMove);
    for (const kind of ['pointerup', 'pointercancel']) canvas.removeEventListener(kind, touchUp);
  };
}
