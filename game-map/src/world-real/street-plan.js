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
  // 다 그린 뒤 픽셀을 꺼내므로 페이지 메모리에 그린다.
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  inMetres(ctx, bounds);
  // Neighbouring records share an edge. Adding their cover leaves no seam between them.
  ctx.globalCompositeOperation = 'lighter';
  const open = mobility.roads.filter(road => !road.recorded && road.source === 'osm'), ribbons = open.filter(road => !road.block);
  // 리본 층과 블러가 같은 캔버스를 차례로 쓴다.
  const soft = makeCanvas(width, height), mix = soft.getContext('2d', { alpha: false, willReadFrequently: true });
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
  const footways = street.roadSurfaces.filter(shape => shape.role === 'sidewalk'), crossings = street.crosswalks.filter(row => !row.unpainted);
  fill(ctx, [...carriageway, ...crossings], '#f00');
  fill(ctx, footways, '#0f0');
  fill(ctx, mobility.bikePaths, '#00f');
  // 미등록 리본은 측량이 비운 곳에만 칠한다. 추가 포장은 리본을 뺀 나머지로 구운 도형이라 지우지 않는다.
  if (ribbons.length) {
    inMetres(mix, bounds);
    mix.globalCompositeOperation = 'lighter';
    fill(mix, ribbons.filter(road => !roadIsFootpath(road)), '#f00');
    fill(mix, ribbons.filter(road => roadIsFootpath(road) && road.role !== 'cycleway'), '#0f0');
    fill(mix, ribbons.filter(road => road.role === 'cycleway'), '#00f');
    mix.globalCompositeOperation = 'source-over';
    fill(mix, [...carriageway, ...crossings, ...footways, ...mobility.bikePaths], '#000');
    mix.setTransform(1, 0, 0, 1, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(soft, 0, 0);
    inMetres(ctx, bounds);
  }
  // Block-paved lanes lie over whatever asphalt the survey records under them.
  const blocks = open.filter(road => road.block);
  if (blocks.length) {
    ctx.globalCompositeOperation = 'source-over';
    fill(ctx, blocks, '#0f0');
    ctx.globalCompositeOperation = 'lighter';
  }
  // The mean of four copies shifted by half a texel: weights .25 .5 .25 along each axis, so a way 1.6 texels wide stays unbroken.
  // The unshifted picture goes underneath first, so the outermost row of the tile is not mixed with black.
  mix.globalAlpha = 1;
  mix.globalCompositeOperation = 'source-over';
  mix.drawImage(canvas, 0, 0);
  for (const [index, [x, z]] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]].entries()) {
    mix.globalAlpha = 1 / (index + 1);
    mix.drawImage(canvas, x, z);
  }
  canvas.width = canvas.height = 0;
  return soft;
}

const plotReaches = [15, 11.5, 8.5, 6, 4, 2.4, 1.2], [r1, r2, r3, r4, r5, r6, r7] = plotReaches.map(reach => reach * reach);
let plots;
/** 다음 조각까지 들고 있던 필지 배열(1024 화소에서 5MB)을 놓는다. 다음 조각이 새로 만든다. */
export const dropPlots = () => { plots = undefined; };
/** 화소마다 그 땅의 주인인 건물의 밝기를 적는다. 담에서 가장 좁은 폭에 든 건물이 주인이고, 같은 폭에 여럿이면 목록의 뒤에 있는 건물이다.
 * 폭마다 외곽선을 겹쳐 그으면 조각 하나에 붓질이 14,392번까지 간다. 배열에서 한 번에 셈한다. */
export function paintPlots(ctx, buildings) {
  const { width, height } = ctx.canvas, { a, d, e, f } = ctx.getTransform(), size = width * height;
  let kept = plots;
  if (kept?.image.width !== width || kept.image.height !== height) {
    const image = ctx.createImageData(width, height);
    kept = { image, levels: new Uint32Array(image.data.buffer), bands: new Uint8Array(size) };
    // 조각의 평면도 크기까지만 남겨 다음 조각에 다시 쓴다.
    if (size <= 2 ** 20) plots = kept;
  }
  const { image, levels, bands } = kept, far = plotReaches[0];
  levels.fill(0xff000000);
  bands.fill(0);
  for (const { id, ring } of buildings) {
    const level = (0xff000000 | (20 + hashId('plot' + id) % 190) * 0x10101) >>> 0;
    for (let i = 1; i < ring.length; i++) {
      const ax = ring[i - 1][0], az = ring[i - 1][1], bx = ring[i][0], bz = ring[i][1];
      const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz, over = length ? 1 / length : 0;
      const left = Math.max(0, Math.ceil((Math.min(ax, bx) - far) * a + e - .5)), right = Math.min(width - 1, Math.floor((Math.max(ax, bx) + far) * a + e - .5));
      const top = Math.max(0, Math.ceil((Math.min(az, bz) - far) * d + f - .5)), bottom = Math.min(height - 1, Math.floor((Math.max(az, bz) + far) * d + f - .5));
      for (let row = top; row <= bottom; row++) {
        const z = (row + .5 - f) / d - az;
        for (let column = left, at = row * width + left; column <= right; column++, at++) {
          const x = (column + .5 - e) / a - ax;
          let along = (x * dx + z * dz) * over;
          along = along < 0 ? 0 : along > 1 ? 1 : along;
          const px = x - along * dx, pz = z - along * dz, away = px * px + pz * pz;
          if (away > r1) continue;
          const band = away > r4 ? away > r2 ? 1 : away > r3 ? 2 : 3 : away > r6 ? away > r5 ? 4 : 5 : away > r7 ? 6 : 7;
          if (band >= bands[at]) { bands[at] = band; levels[at] = level; }
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);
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
