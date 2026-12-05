import * as THREE from 'three';
import { hashId } from '../mapped/spatial.js';
import { roadIsFootpath } from '../mapped/road-roles.js';

/** Puts every later draw in map metres. */
export function inMetres(ctx, [west, north, east, south]) {
  const { width, height } = ctx.canvas;
  ctx.setTransform(width / (east - west), 0, 0, height / (south - north), -west * width / (east - west), -north * height / (south - north));
}

function fill(ctx, shapes, color) {
  ctx.fillStyle = color;
  for (const shape of shapes) {
    ctx.beginPath();
    for (const ring of [shape.ring, ...shape.holes]) ring.forEach(([x, z], index) => index ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
    ctx.fill('evenodd');
  }
}

/** One picture of every paved way: carriageways in red, footways in green, bicycle paths in blue. The ground is coloured from it. */
export function streetPlan(data, width, anisotropy, bounds = data.manifest.bounds) {
  const { street, mobility } = data;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(width * (bounds[3] - bounds[1]) / (bounds[2] - bounds[0]));
  const ctx = canvas.getContext('2d', { alpha: false });
  inMetres(ctx, bounds);
  // Neighbouring records share an edge. Adding their cover leaves no seam between them.
  ctx.globalCompositeOperation = 'lighter';
  const open = mobility.roads.filter(road => !road.recorded && road.source === 'osm');
  fill(ctx, [...street.roadSurfaces.filter(shape => shape.role !== 'sidewalk'), ...street.crosswalks, ...open.filter(road => !roadIsFootpath(road))], '#f00');
  fill(ctx, [...street.roadSurfaces.filter(shape => shape.role === 'sidewalk'), ...open.filter(road => roadIsFootpath(road) && road.role !== 'cycleway')], '#0f0');
  fill(ctx, [...mobility.bikePaths, ...open.filter(road => road.role === 'cycleway')], '#00f');
  // The mean of four shifted copies. It widens each edge to two and a half texels, so edges stay straight when enlarged.
  const soft = document.createElement('canvas'), mix = soft.getContext('2d', { alpha: false });
  soft.width = canvas.width;
  soft.height = canvas.height;
  for (const [index, [x, z]] of [[-.75, -.75], [.75, -.75], [-.75, .75], [.75, .75]].entries()) {
    mix.globalAlpha = 1 / (index + 1);
    mix.drawImage(canvas, x, z);
  }
  const texture = new THREE.CanvasTexture(soft);
  texture.flipY = false;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Each plot takes the colour of the building nearest to it. */
export function paintPlots(ctx, buildings) {
  ctx.lineJoin = 'round';
  for (const reach of [15, 11.5, 8.5, 6, 4, 2.4, 1.2]) {
    ctx.lineWidth = reach * 2;
    for (const { id, ring } of buildings) {
      const level = 20 + hashId('plot' + id) % 190;
      ctx.strokeStyle = `rgb(${level},${level},${level})`;
      ctx.beginPath();
      ring.forEach(([x, z], index) => index ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
      ctx.stroke();
    }
  }
}

/** Streets narrow enough to be a lane between houses. */
export function lanes(surfaces) {
  return surfaces.filter(({ role, ring }) => {
    if (role === 'sidewalk') return false;
    let area = 0, length = 0;
    for (let index = 1; index < ring.length; index++) {
      const [[ax, az], [bx, bz]] = [ring[index - 1], ring[index]];
      area += ax * bz - bx * az;
      length += Math.hypot(bx - ax, bz - az);
    }
    return Math.abs(area) / length < 5.2;
  });
}
