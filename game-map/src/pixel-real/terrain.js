import { hashId } from '../mapped/spatial.js';
import { pixelFace } from './evening-paint.js';
import { coverAt } from '../mapped/surroundings.js';
import { coverColors } from './cover-colors.js';
import { polygonPath } from './projection.js';
import { paintPixelContacts } from './contact-layer.js';
import { fillSurface, worldPattern } from './surfaces.js';
import { paintDampShore, projectedBank } from './shore-material.js';
import { roadLift } from '../mapped/bridge-approach.js';
import { traceRoadApproach } from './road-approach.js';

const plus = 0.28;
const cellsOf = new WeakMap();

/** Every ground cell from back to front, with its paint by day and by evening. */
function terrainCells(data) {
  if (cellsOf.has(data)) return cellsOf.get(data);
  const { origin: [west, north], pitch, cols, rows, heights, surroundings } = data.elevation, covered = coverAt(surroundings.cover), cells = [];
  for (let row = 0; row < rows - 1; row++) for (let col = 0; col < cols - 1; col++) {
    const at = row * cols + col, [nw, ne, sw, se] = [at, at + 1, at + cols, at + cols + 1].map(index => heights[index]);
    const x = west + col * pitch, z = north + row * pitch, cover = covered(x + pitch / 2, z + pitch / 2);
    const slope = (ne + se - nw - sw - (se + sw - ne - nw) * .6) / pitch, grain = hashId(col + ',' + row) % 11 / 160;
    const light = Math.max(.26, Math.min(.85, .55 + slope * .74 + grain)), paint = coverColors[cover] ?? coverColors[5];
    cells.push({
      corners: [[x, z, nw], [x + pitch, z, ne], [x + pitch, z + pitch, se], [x, z + pitch, sw]], order: col + row,
      colors: [false, true].map(dusk => pixelFace(paint, light, dusk)), kind: cover === '4' ? 'paved' : '01238'.includes(cover) ? 'green' : 'soil',
    });
  }
  cells.sort((a, b) => a.order - b.order);
  cellsOf.set(data, cells);
  return cells;
}
export function pixelTerrain(ctx, data, camera, ground, dusk, materials, banks, contacts, approach, paintOutskirts, streets) {
  const { project, canvas } = camera;
  const texture = name => worldPattern(ctx, materials[name], camera);
  const opacity = dusk ? .34 : .63;
  ctx.fillStyle = dusk ? '#34434b' : '#bac9b9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  paintOutskirts(ctx, camera, dusk);
  const extents = { paved: new Path2D(), green: new Path2D(), soil: new Path2D() };
  for (const { corners, colors, kind } of terrainCells(data)) {
    const points = corners.map(([x, z, y]) => project(x, z, y));
    if (!inFrame(points, canvas)) continue;
    ctx.fillStyle = ctx.strokeStyle = colors[Number(dusk)];
    ctx.beginPath();
    points.forEach(([px,py],index) => index ? ctx.lineTo(px,py) : ctx.moveTo(px,py));
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 0.85;
    ctx.stroke();
    extents[kind].moveTo(...points[0]);
    for (const point of points.slice(1)) extents[kind].lineTo(...point);
    extents[kind].closePath();
  }
  const trail = texture('path'), street = texture('street');
  const grass = texture('grass'), patches = texture('grassPatches');
  if (camera.scale > .16) {
    fillSurface(ctx, texture('soil'), opacity * .6, extents.soil);
    fillSurface(ctx, street, opacity * .34, extents.paved);
    fillSurface(ctx, grass, opacity * .8, extents.green);
  }
  for (const item of data.surface.green) {
    polygonPath(ctx, item, project, (x,z) => ground(x,z)+plus);
    ctx.fillStyle = dusk ? '#485b51' : item.role === 'pitch' ? '#81975c' : item.role === 'wood' ? '#577a54' : '#799a69';
    ctx.fill('evenodd');
    if (camera.scale > .17) {
      fillSurface(ctx, grass, opacity);
      fillSurface(ctx, patches, opacity * .74);
    }
    ctx.strokeStyle = dusk ? '#69745c' : '#a2aa81';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
  const damp = projectedBank(banks, project, ground);
  paintDampShore(ctx, damp, camera.scale, texture('dampSoil'), dusk);
  const streetColor = dusk ? '#474c54' : '#7b7a75';
  streets.surfaces(ctx, camera, dusk, () => {
    ctx.fillStyle = streetColor;
    ctx.fill();
    if (camera.scale > .21) {
      ctx.globalAlpha = opacity * .5;
      ctx.fillStyle = street;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  });
  for (const feature of [...data.mobility.roads, ...data.mobility.bikePaths]) {
    const isTrail = ['footway','cycleway','pedestrian','path','steps','west_sidewalk','east_sidewalk','terminal_paving'].includes(feature.role);
    const link = approach?.links.find(item => item.roadId === feature.id);
    const outline = link ? { ...feature, ring: link.roadRing } : feature;
    const roadHeight = link ? (x, z) => approach.surface(x, z) + roadLift : (x, z) => ground(x, z) + plus + .08;
    polygonPath(ctx, outline, project, roadHeight);
    ctx.fillStyle = isTrail ? (dusk ? '#7f756b' : '#c1a882') : streetColor;
    ctx.fill('evenodd');
    if (camera.scale > .21) {
      fillSurface(ctx, isTrail ? trail : street, opacity);
    }
    if (link) {
      ctx.save();
      ctx.clip('evenodd');
    }
    if (feature.markings && camera.scale > .28) {
      for (const { type, points } of feature.markings) {
        ctx.beginPath();
        points.forEach(([x, z], index) => ctx[index ? 'lineTo' : 'moveTo'](...project(x, z, roadHeight(x, z) + .16)));
        ctx.strokeStyle = type === 'median' ? (dusk ? '#a08b62' : '#c6bb90') : (dusk ? '#b7b4a5' : '#dfdcc9');
        ctx.lineWidth = .58;
        ctx.setLineDash(type === 'median' ? [] : [2.5, 3.5]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    } else if (feature.widthM >= 6 && camera.scale > .28) {
      ctx.beginPath();
      for (const line of feature.centerlines ?? []) for (const [index,[x,z]] of line.entries()) {
        const p = project(x, z, roadHeight(x, z) + .16);
        ctx[index ? 'lineTo' : 'moveTo'](...p);
      }
      ctx.strokeStyle = dusk ? '#a08b62' : '#c6bb90';
      ctx.lineWidth = .58;
      ctx.setLineDash([2.5,3.5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (link) ctx.restore();
  }
  for (const link of approach?.links ?? []) {
    traceRoadApproach(ctx, link, project);
    ctx.fillStyle = streetColor;
    ctx.fill();
    if (camera.scale > .21) fillSurface(ctx, street, opacity);
  }
  paintPixelContacts(ctx, contacts, camera, ground, dusk, texture('stones'));
}

function inFrame(points, canvas) {
  return !(points.every(([x])=>x < 0) || points.every(([x])=>x > canvas.width) ||
    points.every(([,y])=>y < 0) || points.every(([,y])=>y > canvas.height));
}
