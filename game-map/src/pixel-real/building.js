import { buildingStyle, districtPalette, hashId } from '../mapped/spatial.js';
import { profiles } from '../lighting.js';
import { pixelFace } from './evening-paint.js';
import { edgeQuads, paintRoof, paintWall, segment } from './block-shape.js';

const boards = ['#e9e4d2', '#b5402f', '#e0a526', '#2b5d9c', '#2f7d4f', '#2d7f9a', '#3a3d44'];

function quad(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.fill();
}

// The three buildings modelled in 3D keep their own colours here.
const modelled = {
  'osm/way/280058713:0': { facade: '#3d7f9e', roof: '#62696b', trim: '#c9cdc9', pattern: 'glass' },
  'osm/way/750882342:0': { facade: '#eef0ec', roof: '#57605f', trim: '#2f9183', pattern: 'glass' },
  'osm/way/1574990981:0': { facade: '#39657a', roof: '#5b5f5f', trim: '#e0a526', pattern: 'glass' },
};

const kinds = {
  hanok: { facade: '#c8ae84', roof: '#50524f', trim: '#7d4330', pattern: 'timber' },
  greenhouse: { facade: '#c9d3ce', roof: '#e3eae6', trim: '#f6f8f5', pattern: 'plain' },
};

/** One storey band of a wall, between two heights given as parts of the wall. */
const band = ([a, b, c, d], low, high) => [segment(a, d, low), segment(b, c, low), segment(b, c, high), segment(a, d, high)];

function windows(ctx, [a, b, c, d], { rows, floors, light, palette, scale, dusk, seed }) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), columns = Math.min(22, Math.floor(length / Math.max(3.4, scale * 3.3)));
  const tall = Math.max(1, Math.round(scale * 1.55)), wide = Math.max(1, Math.round(scale * 1.5));
  const glass = pixelFace('#34484f', .3 + light * .5, dusk), sky = pixelFace('#86a5ab', .4 + light * .6, dusk);
  for (let floor = floors; floor < rows; floor++) {
    const part = (floor + .55) / rows, start = segment(a, d, part), end = segment(b, c, part);
    if (palette.pattern === 'glass') quad(ctx, band([a, b, c, d], (floor + .22) / rows, (floor + .82) / rows), glass);
    for (let column = 0; column < columns; column++) {
      const [x, y] = segment(start, end, (column + .5) / columns), lit = dusk && (column * 5 + floor * 3 + seed) % 7 < 3;
      const px = Math.round(x - wide / 2), py = Math.round(y - tall / 2);
      ctx.fillStyle = lit ? '#ffcf83' : glass;
      ctx.fillRect(px, py, wide, tall);
      if (wide > 1 && !lit) {
        ctx.fillStyle = sky;
        ctx.fillRect(px, py, wide, 1);
      }
    }
  }
}

function block(ctx, camera, x, z, half, low, high, color, dusk) {
  const at = (dx, dz, y) => camera.project(x + dx * half, z + dz * half, y);
  quad(ctx, [at(-1, 1, low), at(1, 1, low), at(1, 1, high), at(-1, 1, high)], pixelFace(color, .45, dusk));
  quad(ctx, [at(1, -1, low), at(1, 1, low), at(1, 1, high), at(1, -1, high)], pixelFace(color, .05, dusk));
  quad(ctx, [at(-1, -1, high), at(1, -1, high), at(1, 1, high), at(-1, 1, high)], pixelFace(color, .95, dusk));
}

export function drawBuilding(ctx, item, camera, dusk) {
  const minY = item.baseY, maxY = item.baseY + item.heightM, { scale, canvas } = camera;
  const [cx, cy] = camera.project(...item.point, minY), reach = 90 * scale;
  if (cx < -reach || cx > canvas.width + reach || cy < -reach || cy - item.heightM * 1.2 * scale > canvas.height + reach) return;
  const palette = modelled[item.id] ?? kinds[item.roof] ?? kinds[item.role] ?? districtPalette[buildingStyle(item)], seed = hashId(item.id);
  const sun = profiles[dusk ? 'dusk' : 'day'].sun.position;
  const rows = Math.max(1, Math.min(26, Math.round(item.heightM / 3.1))), shops = item.shops?.length > 0;
  for (const edge of edgeQuads([item.ring, ...item.holes], camera, minY, maxY)) {
    const direct = paintWall(ctx, edge, palette, sun, dusk);
    if (direct === null) continue;
    const light = Math.max(0, direct), { quad: wall } = edge;
    if (scale < .22) continue;
    // Streets shade the foot of a wall and the roof edge catches the sky.
    quad(ctx, band(wall, 0, Math.min(.5, 2.4 / item.heightM)), dusk ? '#10182655' : '#1d24262e');
    const floors = shops && rows > 1 ? 1 : 0;
    if (palette !== kinds.greenhouse) windows(ctx, wall, { rows, floors, light, palette, scale, dusk, seed });
    const length = Math.hypot(wall[1][0] - wall[0][0], wall[1][1] - wall[0][1]);
    if (shops && length > 5) {
      const top = Math.min(1, 3.3 / item.heightM), sign = Math.min(1, 2.5 / item.heightM);
      quad(ctx, band(wall, 0, sign), dusk ? '#a9743f' : '#33474c');
      const count = Math.max(1, Math.round(length / scale / 5.2));
      for (let bay = 0; bay < count; bay++) {
        const strip = band(wall, sign, top), from = (bay + .06) / count, to = (bay + .94) / count;
        quad(ctx, [segment(strip[0], strip[1], from), segment(strip[0], strip[1], to), segment(strip[3], strip[2], to), segment(strip[3], strip[2], from)],
          pixelFace(boards[(seed + bay * 3) % boards.length], dusk ? 1 : .35 + light * .5, dusk));
      }
    }
  }
  paintRoof(ctx, item, camera, maxY, palette, sun, dusk, Math.max(.75, scale * .9));
  if (scale < .34 || palette.pattern === 'timber' || palette.pattern === 'plain') return;
  const [x, z] = item.point;
  if (item.heightM < 40 && item.ring.length < 14 && seed % 5) {
    block(ctx, camera, x, z, 1.5, maxY, maxY + 2.5, '#c2b7a4', dusk);
    if (seed % 3 === 0) block(ctx, camera, x + 3.4, z + 1, .8, maxY, maxY + 1.7, '#dba93a', dusk);
  }
}
