import { stencilWidth } from './stencil.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lockStatus = (inRange, aligned) => !inRange ? 'OUT OF RANGE' : aligned ? 'LOCKED' : 'TRACK';
export const lockScale = (width, height) => clamp(Math.min(width, height) / 450, 1.25, 2.2);

export function lockMark(out, subject, width, height, elapsed, label, name = '') {
  const progress = clamp(elapsed / .15, 0, 1), gap = 16 - 12 * progress;
  const left = out.left = subject.left - gap, right = out.right = subject.right + gap;
  const top = out.top = subject.top - gap, bottom = out.bottom = subject.bottom + gap;
  out.arrow = !subject.inside;
  if (out.arrow) {
    const x = out.x = clamp(subject.x, 12, width - 12);
    const y = out.y = clamp(subject.y, 12, height - 12);
    out.angle = Math.atan2(subject.y - y, subject.x - x);
    return out;
  }
  const length = stencilWidth(label), space = Math.max(length, stencilWidth(name));
  const onRight = right + space + 24 < width;
  const anchorX = out.anchorX = clamp(onRight ? right : left, 4, width - 4);
  const anchorY = out.anchorY = clamp(top, 20, height - 4);
  const start = clamp(onRight ? anchorX + 12 : anchorX - 12 - space, 6, width - space - 6);
  out.x = onRight ? start : start + space - length;
  out.nameX = onRight ? start : start + space - stencilWidth(name);
  out.y = clamp(anchorY - 15, 12, height - 76);
  out.elbowX = anchorX + ((onRight ? out.x : out.x + length) - anchorX) * progress;
  out.elbowY = anchorY + (out.y + 3 - anchorY) * progress;
  out.endX = anchorX + ((onRight ? out.x + length : out.x) - anchorX) * progress;
  out.flash = elapsed >= .15 && elapsed < .24;
  return out;
}
