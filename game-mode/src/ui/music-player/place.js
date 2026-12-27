// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 플레이어의 자리: 끌기, 방향키, 저장한 자리로 돌아가기. 지도와 전투의 자리를 따로 저장한다.
import { boxOf, screenHeight, screenWidth } from '../../landscape.js';
import { keep } from './keep.js';
import { PLACE, musicPlace } from './values.js';

/** `filming` 은 지금 곡에 영상 칸이 있는지 답한다. */
export function playerPlace({ dock, space, handle }, inBattle, filming) {
  let drag;
  const placeKey = () => inBattle() ? 'lq-battle-music-position' : PLACE;
  function place(to) {
    if (inBattle()) {
      dock.style.setProperty('--music-x', to.x + '%');
      dock.style.setProperty('--music-y', to.y + '%');
    } else {
      Object.assign(dock.style, { position: 'fixed', left: to.x + 'px', top: to.y + 'px', right: 'auto', bottom: 'auto' });
    }
    // 옮기기만 하면 크기 관찰자가 부르지 않는다. 전차 말풍선이 영상 칸의 새 자리를 비키게 알린다.
    if (filming()) window.dispatchEvent(new Event('lq:video-moved'));
  }
  function move(x, y) {
    const box = boxOf(dock);
    let to;
    if (inBattle()) {
      const area = boxOf(space);
      const share = (offset, room) => room > 0 ? Math.max(0, Math.min(100, 100 * offset / room)) : 0;
      to = { x: share(x - area.left, area.width - box.width), y: share(y - area.top, area.height - box.height) };
    } else {
      to = musicPlace(x, y, box.width, box.height, screenWidth(), screenHeight());
    }
    place(to);
    if (drag) drag.to = to;
    else keep.set(placeKey(), JSON.stringify(to));
  }
  const unplace = () => {
    Object.assign(dock.style, { position: '', left: '', top: '', right: '', bottom: '' });
    dock.style.removeProperty('--music-x'); dock.style.removeProperty('--music-y');
  };
  const home0 = () => { unplace(); keep.set(placeKey(), null); };
  handle.addEventListener('pointerdown', event => { if (event.button) return; const box = boxOf(dock); drag = { x: event.clientX - box.x, y: event.clientY - box.y, id: event.pointerId }; handle.setPointerCapture(event.pointerId); event.preventDefault(); });
  handle.addEventListener('pointermove', event => { if (drag?.id === event.pointerId) move(event.clientX - drag.x, event.clientY - drag.y); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) handle.addEventListener(type, event => {
    if (event.pointerId !== drag?.id) return;
    const to = drag.to;
    drag = undefined;
    if (type === 'pointercancel') placed();
    else if (to) keep.set(placeKey(), JSON.stringify(to));
  });
  handle.addEventListener('keydown', event => {
    if (event.key === 'Home') { event.preventDefault(); return home0(); }
    const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
    if (step) { event.preventDefault(); const box = boxOf(dock); move(box.x + step[0], box.y + step[1]); }
  });
  const placed = () => {
    try {
      const p = JSON.parse(keep.get(placeKey()));
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) return;
      const box = boxOf(dock);
      const clamp = value => Math.max(0, Math.min(100, value));
      place(inBattle() ? { x: clamp(p.x), y: clamp(p.y) } : musicPlace(p.x, p.y, box.width, box.height, screenWidth(), screenHeight()));
    } catch { /* 저장값이 깨짐: 처음 자리 */ }
  };
  /** 지도에서 옮겨 둔 플레이어의 크기가 바뀌면 화면 안으로 다시 놓는다. */
  const settle = () => { if (!inBattle() && dock.style.top) placed(); };
  return { placed, unplace, settle };
}
