import { bankBands } from '../mapped/surface-detail.js';

export function projectedBank(banks, project, height) {
  const path = new Path2D();
  for (const { a, b } of banks) {
    path.moveTo(...project(...a, height(...a)));
    path.lineTo(...project(...b, height(...b)));
  }
  return path;
}

export function paintDampShore(ctx, path, scale, pattern, dusk) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = pattern;
  for (const { width, value } of bankBands) {
    ctx.lineWidth = Math.max(1, width * scale * 1.16);
    ctx.globalAlpha = (dusk ? .32 : .58) * value;
    ctx.stroke(path);
  }
  ctx.restore();
}
