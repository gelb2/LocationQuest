// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import { clearBehindHud, lockMark, lockScale, lockStatus, switchKeyScale } from './lock-mark.js';
import { fitOverlay } from './overlay-size.js';
import { projectSubject } from './subject.js';
import { stencilWidth, traceStencil } from './stencil.js';

const colors = { TRACK: '#ffa633', LOCKED: '#33ff33', 'OUT OF RANGE': '#8c8c8c' };

export function openLockOverlay(field, late, camera) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.id = 'battle-lock';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;top:0;transform-origin:0 0;pointer-events:none;z-index:3';
  document.body.append(canvas);
  const project = projectSubject(), mark = {};
  const targetButton = document.querySelector('[data-touch=target]');
  const body = document.body;
  const windows = document.querySelectorAll('#battle-map, #battle-cam, #battle-log, #battle-ticker, #battle-hints');
  const feeds = [];
  let dirty = false, selectable = false, x0, y0, x1, y1;
  function sizeFeeds() {
    const scale = lockScale(innerWidth, innerHeight);
    feeds.length = 0;
    for (const element of windows) {
      const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
      if (width && height) feeds.push({
        left: left / scale, right: right / scale, top: top / scale, bottom: bottom / scale,
        feed: element.id === 'battle-map' || element.id === 'battle-cam',
      });
    }
    if (dirty) clearBehindHud(ctx, feeds, x0, y0, x1, y1);
  }
  const observer = new ResizeObserver(sizeFeeds);
  for (const element of windows) observer.observe(element);
  addEventListener('resize', sizeFeeds);
  sizeFeeds();
  let width, height, logicalWidth, logicalHeight, ratio, target, acquired, name = '';
  function clear() {
    if (dirty) ctx.clearRect(x0, y0, x1 - x0, y1 - y0);
    dirty = false;
  }
  function line(ax, ay, bx, by) { ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
  return {
    draw() {
      const next = late.mainTarget?.alive ? late.mainTarget : null;
      const canSwitch = Boolean(next && field.targetLock.canSwitch);
      if (selectable !== canSwitch) {
        selectable = canSwitch;
        targetButton.classList.toggle('target-ready', selectable);
      }
      if (target !== next) {
        target = next;
        acquired = field.clock;
        name = target?.country && target?.name ? `[${target.country}] ${target.name}`.toUpperCase() : '';
      }
      clear();
      if (!target) return;
      const dpr = Math.min(2, devicePixelRatio);
      if (width !== innerWidth || height !== innerHeight || ratio !== dpr) {
        width = innerWidth; height = innerHeight; ratio = dpr;
        fitOverlay(canvas, width, height, ratio);
        const scale = lockScale(width, height);
        logicalWidth = width / scale; logicalHeight = height / scale;
        ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
        ctx.lineWidth = 2; ctx.lineCap = 'round';
      }
      const label = lockStatus(!field.targetLock.outOfRange, field.mainInRange && field.mainAligned);
      const subject = project(target, camera, logicalWidth, logicalHeight);
      const showSwitch = canSwitch && body.dataset.device === 'desktop' && body.dataset.input !== 'touch';
      lockMark(mark, subject, logicalWidth, logicalHeight, field.clock - acquired, label, name, feeds, showSwitch);
      const { arrow, x, y, left, top, right, bottom } = mark, color = colors[label];
      ctx.strokeStyle = color;
      ctx.beginPath();
      if (arrow) {
        const dx = Math.cos(mark.angle), dy = Math.sin(mark.angle);
        line(x - 10 * dx + 6 * dy, y - 10 * dy - 6 * dx, x, y);
        line(x, y, x - 10 * dx - 6 * dy, y - 10 * dy + 6 * dx);
        x0 = x - 15; x1 = x + 15; y0 = y - 15; y1 = y + 15;
      } else {
        line(left, top + 8, left, top); line(left, top, left + 8, top);
        line(right - 8, top, right, top); line(right, top, right, top + 8);
        line(left, bottom - 8, left, bottom); line(left, bottom, left + 8, bottom);
        line(right - 8, bottom, right, bottom); line(right, bottom, right, bottom - 8);
        line(mark.anchorX, mark.anchorY, mark.elbowX, mark.elbowY);
        line(mark.elbowX, mark.elbowY, mark.endX, mark.elbowY);
        x0 = Math.max(0, Math.floor(Math.min(left, x, mark.nameX) - 3));
        x1 = Math.min(logicalWidth, Math.ceil(Math.max(right, mark.labelRight, mark.nameX + stencilWidth(name)) + 3));
        y0 = Math.max(0, Math.floor(Math.min(top, y - 6) - 3));
        y1 = Math.min(logicalHeight, Math.ceil(Math.max(bottom, y + 13) + 3));
      }
      ctx.stroke();
      if (!arrow) {
        ctx.beginPath();
        ctx.strokeStyle = '#0f1414';
        traceStencil(ctx, label, x + .7, y + .7);
        traceStencil(ctx, name, mark.nameX + .7, y + 11.7);
        if (mark.switchX !== null) traceStencil(ctx, 'R', mark.switchX + .7, y + .7, switchKeyScale);
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = mark.flash ? '#fff' : color;
        traceStencil(ctx, label, x, y);
        traceStencil(ctx, name, mark.nameX, y + 11);
        if (mark.switchX !== null) traceStencil(ctx, 'R', mark.switchX, y, switchKeyScale);
        ctx.stroke();
      }
      clearBehindHud(ctx, feeds, x0, y0, x1, y1);
      dirty = true;
    },
    show(on) { canvas.hidden = !on; if (on) sizeFeeds(); },
    dispose() { observer.disconnect(); removeEventListener('resize', sizeFeeds); canvas.remove(); },
  };
}
