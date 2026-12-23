// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import { ink } from './ink.js';
import { lockMark, lockScale, lockStatus, switchKeyScale } from './lock-mark.js';
import { projectSubject } from './subject.js';
import { stencilWidth, traceStencil } from './stencil.js';
import { boxOf, screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';

const colors = { TRACK: '#ffa633', LOCKED: '#33ff33', 'OUT OF RANGE': '#8c8c8c' };

export function openLockOverlay(field, late, camera) {
  const project = projectSubject(), mark = {};
  const targetButton = document.querySelector('[data-touch=target]');
  const body = document.body;
  const windows = document.querySelectorAll('#battle-map, #battle-cam, #battle-log, #battle-ticker, #battle-hints');
  const feeds = [];
  let selectable, aimed, held, wide, tall;
  function sizeFeeds() {
    wide = screenWidth(); tall = screenHeight();
    const scale = lockScale(wide, tall);
    feeds.length = 0;
    for (const element of windows) {
      const { left, right, top, bottom, width, height } = boxOf(element);
      if (width && height) feeds.push({
        left: left / scale, right: right / scale, top: top / scale, bottom: bottom / scale,
        feed: element.id === 'battle-map' || element.id === 'battle-cam',
      });
    }
  }
  const observer = new ResizeObserver(sizeFeeds);
  for (const element of windows) observer.observe(element);
  addEventListener('resize', sizeFeeds);
  sizeFeeds();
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
    show(on) { if (on) sizeFeeds(); },
    dispose() { observer.disconnect(); removeEventListener('resize', sizeFeeds); },
  };
}
