const bodies = ['#e9e6dc', '#3b4047', '#b8bbb8', '#b23c32', '#3d5f92', '#d9d7cf', '#e0a832', '#57616a'], roofs = ['#fffaf0', '#555c64', '#d6d8d4', '#d95a4a', '#5a80b5', '#f4f1e6', '#f6c95a', '#76828c'], clothes = ['#e8e2d2', '#4a63a0', '#c0443a', '#4f8a5c', '#e0b04a', '#8a5aa0', '#59b0b8'];

/** The point a distance along a line, with the direction there. */
function along(line, distance) {
  const total = line.at(-1)[3], at = (distance % total + total) % total;
  let low = 1, high = line.length - 1;
  while (low < high) { const middle = low + high >> 1; if (line[middle][3] < at) low = middle + 1; else high = middle; }
  const a = line[low - 1], b = line[low], span = b[3] - a[3] || 1, part = (at - a[3]) / span;
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part, (b[0] - a[0]) / span, (b[1] - a[1]) / span];
}

/** Cars and people of the streets, pixel by pixel, so a building in front hides them. */
export function drawLife(ctx, camera, { drives, walks }, seconds, dusk, covered) {
  const { metres } = camera, { width, height } = ctx.canvas;
  if (metres > 2) return;
  const seen = (x, y) => x > -9 && y > -9 && x < width + 9 && y < height + 9;
  const dot = (x, y, color, wide = 1, tall = 1) => {
    if (covered(x, y)) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, wide, tall);
  };
  drives.forEach((line, lane) => {
    const total = line.at(-1)[3], count = Math.max(1, Math.floor(total / 85));
    for (let index = 0; index < count; index++) {
      const [x, z, y, dx, dz] = along(line, index * total / count + lane * 31 + seconds * (8 + lane % 4 * .7)), [px, py] = camera.project(x, z, y), paint = (lane * 5 + index * 3) % bodies.length;
      if (!seen(px, py)) continue;
      const half = Math.max(.95, metres * .8), reach = Math.ceil(2.6 / metres), cx = Math.floor(px), cy = Math.floor(py);
      for (let row = -reach; row <= reach; row++) for (let col = -reach; col <= reach; col++) {
        const mx = (cx + col + .5 - px) * metres, mz = (cy + row + .5 - py) * metres, front = mx * dx + mz * dz, side = Math.abs(mz * dx - mx * dz);
        if (side > half || Math.abs(front) > 2.2) continue;
        dot(cx + col, cy + row + 1, '#15181d');
        const cabin = Math.abs(front) < .75, pane = !cabin && Math.abs(front) < 1.4;
        dot(cx + col, cy + row, dusk && front > 2.2 - metres ? '#fff0c0' : dusk && front < metres - 2.2 ? '#e8473a' : pane ? '#2c3f4c' : (cabin ? roofs : bodies)[paint]);
      }
      if (dusk) for (let step = 1; step < 6; step++) dot(Math.round(px + dx * (2.6 / metres + step)), Math.round(py + dz * (2.6 / metres + step)), '#ffe3a03a', 2, 2);
    }
  });
  if (metres > 1.3) return;
  walks.forEach((line, index) => {
    const total = line.at(-1)[3], count = Math.ceil(total / 45);
    for (let one = 0; one < count; one++) {
      const round = (index * 17 % 60 + one * 41 + seconds * (1.1 + (index + one) % 5 * .09)) % (total * 2), [x, z, y] = along(line, Math.min(round < total ? round : total * 2 - round, total - .01)), [px, py] = camera.project(x, z, y).map(Math.floor);
      if (!seen(px, py)) continue;
      const tall = Math.max(1, Math.round(1 / metres)), step = Math.floor(seconds * 5 + one) % 2;
      if (metres < .7) dot(px + step, py, '#20242c');
      dot(px, py - tall, clothes[(index * 3 + one) % clothes.length], metres < .5 ? 2 : 1, tall);
      dot(px, py - tall - 1, '#2a211d', metres < .5 ? 2 : 1);
    }
  });
}
