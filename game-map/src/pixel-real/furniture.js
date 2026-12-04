import { pixelFace } from './evening-paint.js';
import { hashId } from '../mapped/spatial.js';

const paints = ['#e8e8e4', '#d9dbda', '#3a3e45', '#7b8187', '#f2f1ec', '#3f5f8f', '#a63a33', '#b9bcbd'];

/** A parked car as two stacked blocks. */
export function drawCar(ctx, { point: [x, z], axis: [ax, az], seed, baseY }, camera, dusk) {
  if (camera.scale < .34) return;
  const at = (u, v, y) => camera.project(x + ax * u - az * v, z + az * u + ax * v, baseY + y);
  const slab = (wide, long, low, high, color) => {
    const corners = [[-wide, -long], [wide, -long], [wide, long], [-wide, long]];
    const top = corners.map(([u, v]) => at(u, v, high)), foot = corners.map(([u, v]) => at(u, v, low));
    const outline = [...foot, ...top], left = Math.min(...outline.map(point => point[0])), right = Math.max(...outline.map(point => point[0]));
    if (right < 0 || left > camera.canvas.width) return;
    ctx.fillStyle = pixelFace(color, .2, dusk);
    ctx.beginPath();
    for (let side = 0; side < 4; side++) {
      const next = (side + 1) % 4;
      for (const [index, point] of [foot[side], foot[next], top[next], top[side]].entries()) ctx[index ? 'lineTo' : 'moveTo'](...point);
    }
    ctx.fill('nonzero');
    ctx.fillStyle = pixelFace(color, .9, dusk);
    ctx.beginPath();
    top.forEach((point, index) => ctx[index ? 'lineTo' : 'moveTo'](...point));
    ctx.fill();
  };
  slab(.9, 2.1, .2, .95, paints[seed % paints.length]);
  slab(.78, 1.05, .95, 1.45, '#31404a');
}

export function drawLamp(ctx, { point: [x, z], toRoad: [dx, dz], baseY, heightM = 7 }, camera, dusk) {
  if (camera.scale < .3) return;
  const foot = camera.project(x, z, baseY), top = camera.project(x, z, baseY + heightM), head = camera.project(x + dx * 1.7, z + dz * 1.7, baseY + heightM);
  if (top[0] < -20 || top[0] > camera.canvas.width + 20 || foot[1] < 0 || top[1] > camera.canvas.height) return;
  ctx.strokeStyle = dusk ? '#59636b' : '#5c6a69';
  ctx.lineWidth = Math.max(.7, .2 * camera.scale);
  ctx.beginPath();
  ctx.moveTo(...foot);
  ctx.lineTo(...top);
  ctx.lineTo(...head);
  ctx.stroke();
  ctx.fillStyle = dusk ? '#ffe2a6' : '#eef0e6';
  ctx.fillRect(Math.round(head[0]) - 1, Math.round(head[1]), 2, 1);
}

/** Pools of lamp light on the streets, added once over the dusk ground. */
export function paintLampLight(ctx, lamps, camera) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const { point: [x, z], toRoad: [dx, dz], baseY, heightM = 7 } of lamps) {
    const [px, py] = camera.project(x + dx * 2, z + dz * 2, baseY), size = heightM * 1.5 * camera.scale;
    if (px < -size || py < -size || px > camera.canvas.width + size || py > camera.canvas.height + size) continue;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, .5);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
    glow.addColorStop(0, '#c98f4a88');
    glow.addColorStop(.5, '#8a5f3040');
    glow.addColorStop(1, '#00000000');
    ctx.fillStyle = glow;
    ctx.fillRect(-size, -size, size * 2, size * 2);
    ctx.restore();
  }
  ctx.restore();
}

export function drawSignal(ctx, { point: [x, z], toRoad: [dx, dz], baseY, id }, camera, dusk) {
  if (camera.scale < .42) return;
  const top = camera.project(x, z, baseY + 5.6), arm = camera.project(x + dx * 3.6, z + dz * 3.6, baseY + 5.6);
  ctx.strokeStyle = dusk ? '#48525a' : '#4a5857';
  ctx.lineWidth = Math.max(.8, .22 * camera.scale);
  ctx.beginPath();
  ctx.moveTo(...camera.project(x, z, baseY));
  ctx.lineTo(...top);
  ctx.lineTo(...arm);
  ctx.stroke();
  ctx.fillStyle = '#1f2a2c';
  ctx.fillRect(Math.round(arm[0]) - 2, Math.round(arm[1]), 4, 2);
  ctx.fillStyle = hashId(id) % 2 ? '#45d07c' : '#ef5547';
  ctx.fillRect(Math.round(arm[0]) + (hashId(id) % 2 ? 1 : -2), Math.round(arm[1]), 1, 2);
}

export function drawStop(ctx, { point: [x, z], toRoad: [dx, dz], baseY }, camera, dusk) {
  if (camera.scale < .34) return;
  const at = (u, v, y) => camera.project(x + dx * v - dz * u, z + dz * v + dx * u, baseY + y);
  ctx.fillStyle = dusk ? '#3d566e' : '#7ea4b4';
  ctx.beginPath();
  [at(-2, -.5, .3), at(2, -.5, .3), at(2, -.5, 2.4), at(-2, -.5, 2.4)].forEach((point, index) => ctx[index ? 'lineTo' : 'moveTo'](...point));
  ctx.fill();
  ctx.fillStyle = dusk ? '#2f6db0' : '#2a6fb8';
  ctx.beginPath();
  [at(-2.2, -.7, 2.5), at(2.2, -.7, 2.5), at(2.2, 1, 2.5), at(-2.2, 1, 2.5)].forEach((point, index) => ctx[index ? 'lineTo' : 'moveTo'](...point));
  ctx.fill();
}
