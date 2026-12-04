import { profiles, projectShadow } from '../lighting.js';
import { treeForm } from '../mapped/spatial.js';
import { polygonPath } from './projection.js';

function face(ctx, points) {
  ctx.beginPath();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function blockShadow(ctx, feature, at, displaced) {
  polygonPath(ctx, feature, displaced, () => 0);
  ctx.fill('evenodd');
  for (const ring of [feature.ring, ...feature.holes]) {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      face(ctx, [at(...a), at(...b), displaced(...b), displaced(...a)]);
    }
  }
}

export function paintCastShadows(receiver, mask, data, camera, ground, dusk, level = () => data.elevation.waterY) {
  const { width, height } = mask.canvas;
  const light = profiles[dusk ? 'dusk' : 'day'];
  const bottom = (x, z) => camera.project(x, z, ground(x, z));
  const shadowAt = (x, z, y) => bottom(...projectShadow(x, z, y, light.sun.position));
  mask.clearRect(0, 0, width, height);
  mask.fillStyle = light.pixels.cast.slice(0, 7);
  for (const building of data.structures.buildings) {
    const [x, y] = bottom(...building.point), reach = (90 + building.heightM * 2) * camera.scale;
    if (x < -reach || y < -reach || x > width + reach || y > height + reach) continue;
    blockShadow(mask, building, bottom, (x, z) => shadowAt(x, z, building.heightM));
  }
  for (const tree of data.vegetation.trees) {
    const [x, z] = tree.point;
    const form = treeForm(tree);
    const foot = bottom(x, z), head = shadowAt(x, z, form.height * .7);
    mask.lineWidth = Math.max(.55, camera.scale * .28);
    mask.strokeStyle = mask.fillStyle;
    mask.beginPath();
    mask.moveTo(...foot);
    mask.lineTo(...head);
    mask.stroke();
    mask.beginPath();
    mask.ellipse(...head, Math.max(1, form.radius * camera.scale * 1.48),
      Math.max(.7, form.radius * camera.scale * .79),
      Math.atan2(head[1] - foot[1], head[0] - foot[0]), 0, Math.PI * 2);
    mask.fill();
  }
  for (const bridge of data.mobility.bridges) {
    const overGround = Math.max(.7, bridge.deckY - level(...bridge.point));
    blockShadow(mask, bridge, bottom, (x, z) => shadowAt(x, z, overGround));
  }
  mask.save();
  mask.globalCompositeOperation = 'destination-out';
  for (const water of data.surface.water) {
    polygonPath(mask, water, camera.project, level);
    mask.fill('evenodd');
  }
  mask.restore();
  receiver.save();
  receiver.globalAlpha = Number.parseInt(light.pixels.cast.slice(7), 16) / 255;
  receiver.drawImage(mask.canvas, 0, 0);
  receiver.restore();
}
