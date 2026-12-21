// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import { stencilWidth } from './stencil.js';

export const switchKeyScale = .75;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const noFeeds = [];
export const lockStatus = (inRange, aligned) => !inRange ? 'OUT OF RANGE' : aligned ? 'LOCKED' : 'TRACK';
export const lockScale = (width, height) => clamp(Math.min(width, height) / 450, 1.25, 2.2);

function covered(feeds, left, top, right, bottom) {
  for (const box of feeds) {
    if (left < box.right && right > box.left && top < box.bottom && bottom > box.top) return true;
  }
  return false;
}

function placeArrow(out, subject, width, height, feeds) {
  const x = clamp(subject.x, 12, width - 12), y = clamp(subject.y, 12, height - 12);
  out.x = x; out.y = y;
  // 화살표의 날개와 선 굵기까지 창 밖에 둔다.
  const pad = 13;
  if (covered(feeds, x - pad, y - pad, x + pad, y + pad)) {
    let distance = Infinity;
    for (const box of feeds) for (let edge = 0; edge < 4; edge++) {
      const atX = edge === 0 ? box.left - pad : edge === 1 ? box.right + pad : x;
      const atY = edge === 2 ? box.top - pad : edge === 3 ? box.bottom + pad : y;
      // 오른쪽 창 아래의 시각 단추를 피하도록 창 옆을 먼저 쓴다.
      const shift = edge < 2 ? Math.abs(atX - x) : width + Math.abs(atY - y);
      if (shift >= distance || atX < 12 || atX > width - 12 || atY < 12 || atY > height - 12) continue;
      if (covered(feeds, atX - pad, atY - pad, atX + pad, atY + pad)) continue;
      distance = shift; out.x = atX; out.y = atY;
    }
  }
  out.angle = Math.atan2(subject.y - out.y, subject.x - out.x);
}

export function lockMark(out, subject, width, height, elapsed, label, name = '', feeds = noFeeds, showSwitch = false) {
  const progress = clamp(elapsed / .15, 0, 1), gap = 16 - 12 * progress;
  const left = out.left = subject.left - gap, right = out.right = subject.right + gap;
  const top = out.top = subject.top - gap, bottom = out.bottom = subject.bottom + gap;
  out.arrow = !subject.inside;
  out.switchX = null;
  if (out.arrow) {
    placeArrow(out, subject, width, height, feeds);
    return out;
  }
  const labelWidth = stencilWidth(label);
  const length = labelWidth + (showSwitch ? 6 + stencilWidth('R') * switchKeyScale : 0);
  const space = Math.max(length, stencilWidth(name));
  let onRight = right + space + 24 < width;
  const anchorY = out.anchorY = clamp(top, 20, height - 4);
  const anchor = clamp(onRight ? right : left, 4, width - 4);
  let start = clamp(onRight ? anchor + 12 : anchor - 12 - space, 6, width - space - 6);
  let y = clamp(anchorY - 15, 12, height - 76);
  if (covered(feeds, start - 2, y - 8, start + space + 2, y + 14)) {
    let beside = -Infinity, below = Infinity;
    for (const box of feeds) {
      const x = box.left - space - 6, down = box.bottom + 12;
      if (x >= 6 && x < start && x > beside && !covered(feeds, x - 2, y - 8, x + space + 2, y + 14)) beside = x;
      if (down > y && down < below && down + 14 <= height - 6 && !covered(feeds, start - 2, down - 8, start + space + 2, down + 14)) below = down;
    }
    if (beside >= 6) {
      start = beside;
      onRight = start >= right;
    } else if (below < Infinity) y = below;
  }
  const anchorX = out.anchorX = clamp(onRight ? right : left, 4, width - 4);
  out.x = onRight ? start : start + space - length;
  out.labelRight = out.x + length;
  if (showSwitch) out.switchX = out.x + labelWidth + 6;
  out.nameX = onRight ? start : start + space - stencilWidth(name);
  out.y = y;
  out.elbowX = anchorX + ((onRight ? out.x : out.x + length) - anchorX) * progress;
  out.elbowY = anchorY + (out.y + 3 - anchorY) * progress;
  out.endX = anchorX + ((onRight ? out.x + length : out.x) - anchorX) * progress;
  out.flash = elapsed >= .15 && elapsed < .24;
  return out;
}
