// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 명령 단추를 누른 채 밀어 고르는 손가락.
import { strokes } from '../command-input.js';

/** `busy()` 는 Tab 을 쥐고 있는가다. */
export function commandFinger({ command, button, busy, signal }) {
  let finger = null;
  const stroke = strokes();
  button.addEventListener('pointerdown', event => {
    if (finger !== null || busy() || event.button !== 0) return;
    event.preventDefault();
    finger = event.pointerId;
    stroke.start(event.clientX, event.clientY, event.timeStamp);
    button.setPointerCapture(finger);
    command.press();
  }, { signal });
  button.addEventListener('pointermove', event => {
    if (event.pointerId !== finger || command.stage > 2) return;
    const direction = stroke.move(event.clientX, event.clientY, event.timeStamp);
    if (direction) command.direction(direction);
  }, { signal });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, event => {
    if (finger !== event.pointerId) return;
    finger = null;
    if (type === 'pointerup') command.release();
    else command.close();
  }, { signal });
  return {
    get dragging() { return finger !== null; },
    /** 손가락을 놓은 것으로 치고 그 번호를 준다. */
    letGo() { const id = finger; finger = null; return id; },
    release(id) { if (id !== null && button.hasPointerCapture(id)) button.releasePointerCapture(id); },
  };
}
