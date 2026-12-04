import { pixelFace } from './evening-paint.js';

const height = 4.2, longest = 12;

/** The fortress wall in short pieces, so each is drawn in its place among the trees. */
export function ramparts(fences, ground) {
  return fences.filter(row => row.role === 'city_wall').flatMap(({ path }) => path.slice(1).flatMap((b, index) => {
    const a = path[index], count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / longest);
    const at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    return Array.from({ length: count }, (_, piece) => {
      const ends = [at(piece / count), at((piece + 1) / count)].map(([x, z]) => [x, z, ground(x, z)]);
      return { point: at((piece + .5) / count), ends };
    });
  }));
}

export function drawRampart(ctx, { ends: [a, b] }, { project, canvas, scale }, dusk) {
  const [p, q] = [a, b].map(([x, z, y]) => project(x, z, y - 1)), [r, s] = [b, a].map(([x, z, y]) => project(x, z, y + height));
  if (Math.max(p[0], q[0]) < 0 || Math.min(p[0], q[0]) > canvas.width || p[1] < 0 || s[1] > canvas.height) return;
  ctx.fillStyle = pixelFace('#b3a88f', a[1] + a[0] < b[0] + b[1] ? .75 : .45, dusk);
  ctx.beginPath();
  for (const [x, y] of [p, q, r, s]) ctx.lineTo(x, y);
  ctx.fill();
  ctx.strokeStyle = pixelFace('#55584f', .6, dusk);
  ctx.lineWidth = Math.max(1, scale * 1.4);
  ctx.beginPath();
  ctx.moveTo(...s);
  ctx.lineTo(...r);
  ctx.stroke();
}
