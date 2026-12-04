import { trace } from './raster.js';

/** The walk as a path of pixels, with lights that run towards the goal. */
export function drawRoute(ctx, camera, points, ground, time) {
  if (!(points?.length > 1)) return;
  const path = points.map(([x, z]) => camera.project(x, z, ground(x, z))), lights = [], { width, height } = ctx.canvas;
  const seen = (x, y) => x > -4 && y > -4 && x < width + 4 && y < height + 4;
  ctx.fillStyle = '#172c31';
  trace(path, (x, y) => { if (seen(x, y)) ctx.fillRect(x - 2, y - 2, 5, 5); });
  ctx.fillStyle = '#fac84d';
  const run = time / 90;
  trace(path, (x, y, length) => {
    if (!seen(x, y)) return;
    ctx.fillRect(x - 1, y - 1, 3, 3);
    if ((length - run % 14 + 14) % 14 < 1.2) lights.push([x, y]);
  });
  ctx.fillStyle = '#fffbe9';
  for (const [x, y] of lights) ctx.fillRect(x - 1, y - 1, 3, 3);
}
