// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import { ink } from './ink.js';
import { lockMark, lockScale, lockStatus, switchKeyScale } from './lock-mark.js';
import { projectSubject } from './subject.js';
import { stencilWidth, traceStencil } from './stencil.js';
import { boxOf, screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';

const colors = { TRACK: '#ffa633', LOCKED: '#33ff33', 'OUT OF RANGE': '#8c8c8c' };
/** 표적 글자가 비켜 가는 자리. 나중에 붙는 단추는 `data-lock-clear` 를 단다. */
export const lockKeepOut = '#battle-meter, #battle-map, #battle-cam, #battle-log, #battle-ticker, #battle-hints, [data-lock-clear]';

/** `talkBox()` 는 떠 있는 말풍선의 화면 자리이고, 없으면 null 이다. */
export function openLockOverlay(field, late, camera, talkBox = () => null) {
  const project = projectSubject(), mark = {};
  const targetButton = document.querySelector('[data-touch=target]');
  const body = document.body;
  const feeds = [], talk = { left: 0, right: 0, top: 0, bottom: 0, feed: false };
  let selectable, aimed, held, wide, tall, fixed = 0;
  function sizeFeeds() {
    wide = screenWidth(); tall = screenHeight();
    const scale = lockScale(wide, tall);
    feeds.length = 0;
    for (const element of document.querySelectorAll(lockKeepOut)) {
      const { left, right, top, bottom, width, height } = boxOf(element);
      if (width && height) feeds.push({
        left: left / scale, right: right / scale, top: top / scale, bottom: bottom / scale,
        feed: element.id === 'battle-map' || element.id === 'battle-cam',
      });
    }
    fixed = feeds.length;
  }
  const observer = new ResizeObserver(sizeFeeds);
  // 다시 observe 해도 자리를 한 번 더 알릴 뿐이다. sizeFeeds 안에서는 부르지 않는다(알림이 끝없이 돈다).
  function watch() {
    for (const element of document.querySelectorAll(lockKeepOut)) observer.observe(element);
    sizeFeeds();
  }
  // 전투 화면을 연 뒤에 붙는 단추도 잰다.
  const added = new MutationObserver(watch);
  added.observe(document.getElementById('battle-hud'), { childList: true });
  addEventListener('resize', sizeFeeds);
  watch();
  let target, acquired, name = '';
  function write(label, x, y, shift) {
    traceStencil(ink, label, x, y);
    traceStencil(ink, name, mark.nameX + shift, y + 11);
    if (mark.switchX !== null) traceStencil(ink, 'R', mark.switchX + shift, y, switchKeyScale);
  }
  return {
    /** `outside`면 가장자리 화살표가 대신 가리킨다. */
    draw(outside) {
      const next = late.mainTarget?.alive ? late.mainTarget : null;
      const canSwitch = Boolean(next && field.targetLock.canSwitch);
      if (selectable !== canSwitch) {
        selectable = canSwitch;
        targetButton.classList.toggle('target-ready', selectable);
        targetButton.setAttribute('aria-disabled', String(!selectable));
      }
      const label = lockStatus(!field.targetLock.outOfRange, field.mainInRange && field.mainAligned);
      const locked = Boolean(next) && label === 'LOCKED';
      if (aimed !== Boolean(next)) targetButton.toggleAttribute('data-aimed', aimed = Boolean(next));
      if (held !== locked) targetButton.toggleAttribute('data-locked', held = locked);
      if (target !== next) {
        target = next;
        acquired = field.clock;
        name = target?.country && target?.name ? `[${target.country}] ${target.name}`.toUpperCase() : '';
      }
      if (!target || outside) return;
      const scale = lockScale(wide, tall), width = wide / scale, height = tall / scale;
      // 말풍선은 전차를 따라 움직이므로 그릴 때마다 자리를 받는다.
      const bubble = talkBox();
      feeds.length = fixed;
      if (bubble) {
        talk.left = bubble.left / scale; talk.right = bubble.right / scale; talk.top = bubble.top / scale; talk.bottom = bubble.bottom / scale;
        feeds.push(talk);
      }
      const subject = project(target, camera, width, height);
      const showSwitch = canSwitch && body.dataset.device === 'desktop' && body.dataset.input !== 'touch';
      lockMark(mark, subject, width, height, field.clock - acquired, label, name, feeds, showSwitch);
      if (mark.arrow) return;
      const { x, y, left, top, right, bottom } = mark, color = colors[label];
      ink.pen(color, 2, 1, scale);
      ink.bend(left, top + 8, left, top, left + 8, top);
      ink.bend(right - 8, top, right, top, right, top + 8);
      ink.bend(left, bottom - 8, left, bottom, left + 8, bottom);
      ink.bend(right - 8, bottom, right, bottom, right, bottom - 8);
      ink.bend(mark.anchorX, mark.anchorY, mark.elbowX, mark.elbowY, mark.endX, mark.elbowY);
      ink.pen('#0f1414', 2, 1, scale);
      write(label, x + .7, y + .7, .7);
      ink.pen(mark.flash ? '#ffffff' : color, 2, 1, scale);
      write(label, x, y, 0);
    },
    dispose() { added.disconnect(); observer.disconnect(); removeEventListener('resize', sizeFeeds); },
  };
}
