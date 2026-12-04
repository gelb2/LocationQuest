import { blockOutline, coverAt } from '../mapped/surroundings.js';
import { districtPalette, hashId } from '../mapped/spatial.js';
import { profiles, projectShadow } from '../lighting.js';
import { pixelFace } from './evening-paint.js';
import { coverColors } from './cover-colors.js';

const cell = 40, reach = 1900, houses = [0, 1, 2, 3, 4, 6];

const visible = (points, { width, height }) => !(points.every(([x]) => x < 0) || points.every(([x]) => x > width) ||
  points.every(([, y]) => y < 0) || points.every(([, y]) => y > height));

function path(ctx, points) {
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
}

/** The real ground, streets and river beyond the map edge, with the shadows of the blocks on it. */
export function outskirts(data, around) {
  const { surroundings } = data.elevation, [west, north, east, south] = data.manifest.bounds;
  const covered = coverAt(surroundings.farCover), cells = [];
  for (let x = -reach; x < reach; x += cell) for (let z = -reach; z < reach; z += cell) {
    if (x > west && x + cell < east && z > north && z + cell < south) continue;
    const corners = [[x, z], [x + cell, z], [x + cell, z + cell], [x, z + cell]].map(([px, pz]) => [px, pz, around(px, pz)]);
    const slope = (corners[0][2] + corners[3][2] - corners[1][2] - corners[2][2]) / cell;
    const light = Math.max(.1, Math.min(1, .44 - slope * .5 + hashId(x + ',' + z) % 9 / 90)), paint = coverColors[covered(x + cell / 2, z + cell / 2) ?? '0'] ?? coverColors[4];
    cells.push({ corners, colors: [false, true].map(dusk => pixelFace(paint, light, dusk)), order: x + z });
  }
  cells.sort((a, b) => a.order - b.order);
  const raised = shapes => shapes.map(rings => rings.map(ring => ring.map(([x, z]) => [x, z, around(x, z)])));
  const streets = raised(surroundings.streets), water = raised(surroundings.water);
  const blocks = surroundings.buildings.map(item => ({ item, foot: around(item[0], item[1]) }));
  return (ctx, camera, dusk) => {
    const at = ([x, z, y]) => camera.project(x, z, y);
    ctx.lineWidth = 1;
    for (const { corners, colors } of cells) {
      const points = corners.map(at);
      if (!visible(points, camera.canvas)) continue;
      ctx.fillStyle = ctx.strokeStyle = colors[Number(dusk)];
      ctx.beginPath();
      path(ctx, points);
      ctx.fill();
      ctx.stroke();
    }
    for (const [shapes, color] of [[streets, dusk ? '#4c5158' : '#807f78'], [water, dusk ? '#223b51' : '#2a5e68']]) {
      ctx.fillStyle = color;
      for (const rings of shapes) {
        const points = rings.map(ring => ring.map(at));
        if (!visible(points[0], camera.canvas)) continue;
        ctx.beginPath();
        for (const ring of points) path(ctx, ring);
        ctx.fill('evenodd');
      }
    }
    const light = profiles[dusk ? 'dusk' : 'day'];
    ctx.beginPath();
    for (const { item, foot } of blocks) {
      const [px, py] = camera.project(item[0], item[1], foot);
      if (px < -60 || py < -60 || px > camera.canvas.width + 60 || py > camera.canvas.height + 60) continue;
      for (const part of [.5, 1]) path(ctx, blockOutline(item, ...projectShadow(0, 0, item[5] * part, light.sun.position)).map(([x, z]) => camera.project(x, z, foot)));
    }
    ctx.fillStyle = dusk ? '#1b233566' : '#20303066';
    ctx.fill('nonzero');
  };
}

/** A distant block in the same paint as the mapped buildings, without windows. */
export function drawBlock(ctx, { item, base, style }, camera, dusk) {
  const [x, z, , , , height] = item, [px, py] = camera.project(x, z, base), { width, height: tall } = camera.canvas;
  if (px < -80 || px > width + 80 || py < -20 || py > tall + 120) return;
  const ring = blockOutline(item), sun = profiles[dusk ? 'dusk' : 'day'].sun.position, palette = districtPalette[style];
  for (let index = 1; index < ring.length; index++) {
    const a = ring[index - 1], b = ring[index], normal = [b[1] - a[1], a[0] - b[0]];
    if (normal[0] + normal[1] <= 0) continue;
    const light = (normal[0] * sun[0] + normal[1] * sun[2]) / Math.hypot(...normal) / Math.hypot(sun[0], sun[2]);
    ctx.fillStyle = pixelFace(palette.facade, .25 + Math.max(0, light) * .7, dusk);
    ctx.beginPath();
    path(ctx, [camera.project(...a, base), camera.project(...b, base), camera.project(...b, base + height), camera.project(...a, base + height)]);
    ctx.fill();
  }
  ctx.fillStyle = pixelFace(palette.roof, .62, dusk);
  ctx.beginPath();
  path(ctx, ring.map(([rx, rz]) => camera.project(rx, rz, base + height)));
  ctx.fill();
}

export function distantBlocks(data, around) {
  return data.elevation.surroundings.buildings.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < reach).map(item => ({
    item, base: around(item[0], item[1]), point: [item[0], item[1]],
    style: item[5] > 34 ? 9 : item[2] * item[3] > 620 ? 8 : houses[hashId(item[0] + ':' + item[1]) % houses.length],
  }));
}

/** Haze that starts at the map edge and hides the end of the drawn land. */
export function paintHaze(ctx, { project, canvas }, [west, north, east, south], dusk) {
  ctx.save();
  ctx.fillStyle = dusk ? '#34434b' : '#c3d0cc';
  ctx.globalAlpha = .085;
  for (let step = 0; step < 22; step++) {
    const grow = 60 + step * 62;
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    path(ctx, [[west - grow, north - grow], [east + grow, north - grow], [east + grow, south + grow], [west - grow, south + grow]].map(([x, z]) => project(x, z, 12)));
    ctx.fill('evenodd');
  }
  ctx.restore();
}
