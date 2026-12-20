const overlap = (ax, ay, aw, bx, by, bw) => Math.abs(ax - bx) < (aw + bw) / 2 + 6 && Math.abs(ay - by) < 16;
const font = '600 12px system-ui', bold = '750 13px system-ui';

export function mapDongLabels(ctx) {
  let labels = [], chosen = [], current = 0, name = '', nameWidth = 0;
  let own, hereX, hereY;
  let lastX, lastZ, lastScale, lastWidth, lastHeight;
  const layout = (x, z, scale, width, height) => {
    lastX = x; lastZ = z; lastScale = scale; lastWidth = width; lastHeight = height;
    chosen.length = 0;
    for (const item of labels) {
      const { id, x: east, z: south, span, size } = item;
      if (id === current || span * scale < Math.max(18, size * .78)) continue;
      const a = (east - x) * scale, b = (south - z) * scale;
      if (a < size / 2 + 4 || a > width - size / 2 - 4 || b < 8 || b > height - 8) continue;
      if (chosen.some(other => overlap(a, b, size, other.a, other.b, other.size))) continue;
      item.a = a; item.b = b; chosen.push(item);
    }
  };
  return {
    dongs(value) {
      ctx.font = font;
      labels = value.map(item => ({ ...item, size: ctx.measureText(item.name).width }));
      lastScale = undefined;
    },
    current(id, text) {
      current = id; name = text;
      ctx.font = bold; nameWidth = ctx.measureText(text).width;
      lastScale = undefined;
    },
    draw(x, z, scale, width, height, tankX, tankY) {
      if (x !== lastX || z !== lastZ || scale !== lastScale || width !== lastWidth || height !== lastHeight) layout(x, z, scale, width, height);
      own = name && tankX >= 0 && tankX <= width && tankY >= 0 && tankY <= height;
      hereX = tankX + (tankX + nameWidth + 13 < width ? 1 : -1) * (9 + nameWidth / 2);
      hereY = Math.max(8, Math.min(height - 8, tankY));
      ctx.font = font; ctx.fillStyle = '#b8c0baaa'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const item of chosen) if (!own || !overlap(item.a, item.b, item.size, hereX, hereY, nameWidth)) ctx.fillText(item.name, item.a, item.b);
    },
    tank() {
      if (!own) return;
      ctx.font = bold; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111916'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      ctx.strokeText(name, hereX, hereY); ctx.fillText(name, hereX, hereY);
    },
  };
}
