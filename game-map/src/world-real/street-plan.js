import { makeCanvas } from '../mapped/canvas.js';
import { areaIndex } from '../mapped/area-index.js';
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

// The survey includes the full width of the road. Preserve the city's recorded trunks within
// the additional asphalt. The opening is a display estimate, not a surveyed tree-pit size.
export function treePits(trees, additions) {
  if (!trees?.length || !additions.length) return [];
  const inside = areaIndex(additions);
  return trees.filter(({ source, point }) => source === 'street_trees' && inside(...point));
}

/** One picture of every paved way: carriageways in red, footways in green, bicycle paths in blue. The ground is coloured from it. */
export function drawStreetPlan(data, width, bounds = data.manifest.bounds) {
  const { street, mobility } = data;
  const height = Math.round(width * (bounds[3] - bounds[1]) / (bounds[2] - bounds[0]));
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: false });
  inMetres(ctx, bounds);
  // Neighbouring records share an edge. Adding their cover leaves no seam between them.
  ctx.globalCompositeOperation = 'lighter';
  const open = mobility.roads.filter(road => !road.recorded && road.source === 'osm');
  const additions = [], carriageway = [];
  for (const shape of street.roadSurfaces) {
    if (shape.role === 'sidewalk') continue;
    if (shape.id?.startsWith('street_objects/ngii-fill/')) additions.push(shape);
    else carriageway.push(shape);
  }
  if (additions.length) {
    fill(ctx, additions, '#f00');
    const pits = treePits(data.vegetation?.trees, additions);
    if (pits.length) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      for (const { point: [x, z] } of pits) {
        ctx.moveTo(x + .85, z);
        ctx.arc(x, z, .85, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
    }
  }
  fill(ctx, [...carriageway, ...street.crosswalks, ...open.filter(road => !roadIsFootpath(road))], '#f00');
  fill(ctx, [...street.roadSurfaces.filter(shape => shape.role === 'sidewalk'), ...open.filter(road => roadIsFootpath(road) && road.role !== 'cycleway')], '#0f0');
  fill(ctx, [...mobility.bikePaths, ...open.filter(road => road.role === 'cycleway')], '#00f');
  // Block-paved lanes lie over whatever asphalt the survey records under them.
  const blocks = open.filter(road => road.block);
  if (blocks.length) {
    ctx.globalCompositeOperation = 'source-over';
    fill(ctx, blocks, '#0f0');
    ctx.globalCompositeOperation = 'lighter';
  }
  // The mean of four shifted copies. It widens each edge to two and a half texels, so edges stay straight when enlarged.
  const soft = makeCanvas(width, height), mix = soft.getContext('2d', { alpha: false });
  for (const [index, [x, z]] of [[-.75, -.75], [.75, -.75], [-.75, .75], [.75, .75]].entries()) {
    mix.globalAlpha = 1 / (index + 1);
    mix.drawImage(canvas, x, z);
  }
  canvas.width = canvas.height = 0;
  return soft;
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
