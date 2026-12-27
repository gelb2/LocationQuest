// 정본: [타임랩스](../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
// 회중시계 옮기기: 접힌 시계나 꼭지를 끌고, 놓으면 조작과 화면이 쓰는 자리를 비켜 앉는다. 자리는 끌 때와 화면·크기가 바뀔 때만 잰다.
import { battleStorage } from '../shared/storage.js';
import { boxOf, screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';

export const places = { battle: 'lq-battle-clock-position', map: 'lq-clock-position' };
/** 이만큼 움직이면 누르기가 아니라 끌기다. */
const slip = 8;
/** 기본 자리에서 이 안에 놓으면 기본 자리로 돌아간다. */
export const homeReach = 32;
const gap = 4;
/** 시계가 그 위에 놓이지 않는 것. */
export const blockers = '#stick-zone, #fire-pad button, #battle-breach button, .breach-gauge, #battle-map, #battle-cam, #battle-ticker, #battle-log, '
  + '#battle-meter, #battle-pause, #battle-hints, #battle-ammo, #battle-hud .field-status, .music-key, .music-player, #mode-switch, '
  + '.command-title, .command-cell, .command-sound, .command-foot, #battle-debrief[open], '
  + '.stage-title, .tools, .modes, .trail-panel, #course-now';
// 크기가 바뀌면 다시 비키는 것. 나타나고 사라지는 판이 여기 있다.
const watched = '#battle-ticker, #stick-zone, #battle-hud, #battle-breach, #battle-map, #battle-meter, .music-player, #battle-command, #battle-debrief, .trail-panel';
// 글이 차기 전의 티커와 왼쪽 로그는 낮다. 무전이 앉는 높이와 로그가 차는 높이(--battle-log-height)만큼 비워 둔다.
// 태블릿의 아래 상태 글은 위로 자란다. 네 줄이 모두 뜬 높이(--battle-status-room)만큼 비운다.
const tickerRoom = 112;

const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
const free = (x, y, width, height, blocks) => blocks.every(b => x >= b.right + gap || x + width <= b.left - gap || y >= b.bottom + gap || y + height <= b.top - gap);

/** `area` 안에서 `blocks` 와 겹치지 않는, (x, y)에 가장 가까운 자리. 없으면 undefined 다. */
export function nearestSeat(x, y, width, height, area, blocks) {
  const maxX = area.right - width, maxY = area.bottom - height;
  x = clamp(x, area.left, maxX); y = clamp(y, area.top, maxY);
  if (free(x, y, width, height, blocks)) return { x, y };
  // 가장 가까운 빈자리는 제자리이거나 막은 것의 변, 화면 끝에 붙어 있다.
  const across = [x, area.left, maxX], down = [y, area.top, maxY];
  for (const b of blocks) { across.push(b.left - gap - width, b.right + gap); down.push(b.top - gap - height, b.bottom + gap); }
  let best, least = Infinity;
  for (const px of across) {
    if (px < area.left || px > maxX) continue;
    for (const py of down) {
      const far = (px - x) ** 2 + (py - y) ** 2;
      if (far >= least || py < area.top || py > maxY || !free(px, py, width, height, blocks)) continue;
      least = far; best = { x: px, y: py };
    }
  }
  return best;
}

/** 자리를 빈 공간에서의 비율(0~1)로 적는다. */
export const shareOf = (x, y, width, height, area) => ({
  x: area.right - area.left > width ? clamp((x - area.left) / (area.right - area.left - width), 0, 1) : 0,
  y: area.bottom - area.top > height ? clamp((y - area.top) / (area.bottom - area.top - height), 0, 1) : 0,
});
export const placeOf = (share, width, height, area) => ({
  x: area.left + share.x * Math.max(0, area.right - area.left - width),
  y: area.top + share.y * Math.max(0, area.bottom - area.top - height),
});
/** 저장한 글을 읽는다. 없거나 이상하면 undefined 다. */
export function readShare(text) {
  try {
    const { x, y } = JSON.parse(text);
    if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1) return { x, y };
  } catch { /* 깨진 값은 기본 자리다. */ }
  return undefined;
}

/** `handles` 를 끌면 `watch` 가 옮겨 간다. `inBattle()` 로 저장하는 자리를 고른다. */
export function movableClock(watch, handles, inBattle, store = battleStorage()) {
  const keyNow = () => inBattle() ? places.battle : places.map;
  let drag, swallow = false, waiting = false, observer, tallest = tickerRoom;
  const seen = new Set();

  // 시계가 놓이는 상자의 좌표로 잰다. 꼭지는 시계 위로 12px 나온다.
  function measure() {
    const parent = watch.offsetParent;
    if (!parent || !watch.offsetWidth) return;
    const base = boxOf(parent), root = document.documentElement;
    const style = globalThis.getComputedStyle?.(root);
    const edge = side => Math.max(gap, parseFloat(style?.getPropertyValue('--safe-' + side)) || 0);
    const play = handles[1], lip = play?.offsetHeight ? Math.max(0, -play.offsetTop) : 0;
    return {
      base, lip, width: watch.offsetWidth, height: watch.offsetHeight + lip,
      area: {
        left: Math.max(0, -base.left) + edge('left'), top: Math.max(0, -base.top) + edge('top'),
        right: Math.min(base.width, screenWidth() - base.left) - edge('right'), bottom: Math.min(base.height, screenHeight() - base.top) - edge('bottom'),
      },
    };
  }
  function blocked({ base }) {
    const found = [];
    for (const element of document.querySelectorAll(blockers)) {
      // 무전이 없는 동안 티커는 숨겨 둔다. 잠깐 펴서 자리를 잰다.
      const ticker = element.id === 'battle-ticker', hidden = ticker && element.hidden;
      if (hidden) element.hidden = false;
      const shown = !element.checkVisibility || element.checkVisibility({ visibilityProperty: true });
      const box = shown && boxOf(element);
      if (hidden) element.hidden = true;
      if (!box) continue;
      const room = name => Math.max(box.height, parseFloat(globalThis.getComputedStyle?.(element).getPropertyValue(name)) || 0);
      const height = ticker ? Math.max(box.height, tallest) : element.id === 'battle-log' ? room('--battle-log-height') : box.height;
      const above = element.matches?.('.field-status') ? room('--battle-status-room') - box.height : 0;
      if (box.width > 0 && height > 0) found.push({ left: box.left - base.left, top: box.top - base.top - above, right: box.right - base.left, bottom: box.top - base.top + height });
    }
    return found;
  }
  function put(x, y) {
    const { style } = watch;
    style.left = x + 'px'; style.top = y + 'px'; style.right = style.bottom = 'auto'; style.margin = '0';
  }
  function home() {
    const { style } = watch;
    style.left = style.top = style.right = style.bottom = style.margin = '';
  }
  const tell = moved => { watch.toggleAttribute('data-moved', moved); globalThis.dispatchEvent?.(new Event('lq:clock')); };

  // 티커는 무전마다 높이가 바뀐다. 시계가 오가지 않게 지금까지 가장 높았던 것보다 높아질 때만 다시 맞춘다.
  function resized(entries) {
    let again = false;
    for (const { target } of entries) {
      if (target.id !== 'battle-ticker') again = true;
      else if (target.offsetHeight > tallest) { tallest = target.offsetHeight; again = true; }
    }
    if (again) settle();
  }
  function watchSizes() {
    if (!globalThis.ResizeObserver) return;
    observer ??= new ResizeObserver(resized);
    for (const element of [watch, ...document.querySelectorAll(watched)]) if (!seen.has(element)) { seen.add(element); observer.observe(element); }
  }
  /** 저장한 자리를 지금 화면의 빈자리에 맞춘다. 저장값은 고치지 않는다. */
  function settle() {
    if (drag?.on) return;
    const share = readShare(store.getItem(keyNow()));
    if (!share) {
      if (watch.hasAttribute('data-moved')) { home(); tell(false); }
      return;
    }
    watchSizes();
    const now = measure();
    if (!now) return;
    const { width, height, area, lip } = now, to = placeOf(share, width, height, area);
    const seat = nearestSeat(to.x, to.y, width, height, area, blocked(now));
    if (seat) put(seat.x, seat.y + lip); else home();
    tell(Boolean(seat));
  }
  /** 화면이 바뀐 다음 배치가 끝나면 맞춘다. 저장한 자리가 없으면 아무것도 재지 않는다. */
  function later() {
    if (waiting || !store.getItem(keyNow()) && !watch.hasAttribute('data-moved')) return;
    waiting = true;
    setTimeout(() => { waiting = false; settle(); });
  }

  function begin() {
    const x = watch.offsetLeft, y = watch.offsetTop;
    home();
    drag.home = { x: watch.offsetLeft, y: watch.offsetTop };
    put(x, y);
    drag.now = measure();
    if (!drag.now) return false;
    drag.fromX = x; drag.fromY = y; drag.x = x; drag.y = y;
    watch.toggleAttribute('data-dragging', true);
    document.body.toggleAttribute('data-clock-drag', true);
    return drag.on = true;
  }
  function move(event) {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (!drag.on && (Math.hypot(dx, dy) <= slip || !begin())) return;
    const { area, width, height, lip } = drag.now;
    drag.x = clamp(drag.fromX + dx, area.left, area.right - width);
    drag.y = clamp(drag.fromY + dy, area.top + lip, area.bottom - height + lip);
    put(drag.x, drag.y);
  }
  function end(event) {
    if (event.pointerId !== drag?.id) return;
    const done = drag;
    drag = undefined;
    if (!done.on) return;
    watch.toggleAttribute('data-dragging', false);
    document.body.toggleAttribute('data-clock-drag', false);
    swallow = true;
    // 손을 뗀 것이 아니면 끌기 전으로 돌아간다.
    if (event.type !== 'pointerup') { home(); tell(false); return settle(); }
    const key = keyNow();
    const now = measure();
    const seat = now && Math.hypot(done.x - done.home.x, done.y - done.home.y) > homeReach
      ? nearestSeat(done.x, done.y - now.lip, now.width, now.height, now.area, blocked(now)) : undefined;
    if (!seat) {
      store.removeItem(key); store.flush();
      home(); return tell(false);
    }
    put(seat.x, seat.y + now.lip);
    store.confirm(key, JSON.stringify(shareOf(seat.x, seat.y, now.width, now.height, now.area)));
    watchSizes();
    tell(true);
  }

  for (const handle of handles) {
    handle.addEventListener('pointerdown', event => {
      if (event.button || drag) return;
      swallow = false;
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, on: false };
      handle.setPointerCapture?.(event.pointerId);
    });
    handle.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) handle.addEventListener(type, end);
    // 끌고 난 손가락의 누름은 펴기나 흐르게 하기가 아니다.
    handle.addEventListener('click', event => {
      if (!swallow || !event.detail) return;
      swallow = false;
      event.stopImmediatePropagation();
    });
  }
  globalThis.addEventListener?.('resize', later);
  // 전투 화면은 시계보다 늦게 선다. 로딩이 끝나거나 전투에 드나들거나 타격 단추를 펴고 접으면 다시 맞춘다.
  if (globalThis.MutationObserver) new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['data-boot', 'data-battle', 'data-tools'] });
  later();
  return { settle, later, get dragging() { return Boolean(drag?.on); } };
}
