import { applyNamsanHeights } from './namsan-heights.js';
import { GeometryBatch, PaintedBatch, addBatch } from './geometry.js';
import { drain } from './steps.js';
import { buildingStyle, districtPalette, hashId } from '../mapped/spatial.js';
import { drawGable, gable, lowHome } from './residential-roofs.js';
import { Color } from 'three';

// The colours of tiled roofs on the photographed concrete, as onConcrete in materials.js makes them.
const concreteAverage = new Color('#8b826e');
const flatColors = ['#668b72', '#d5d1c4', '#98948b', '#98948b'];
const tileColors = ['#4a545c', '#7b4b3a', '#3f5d68', '#b15741', '#904937', '#616873'].map(hex => { const color = new Color(hex); return color.setRGB(color.r / concreteAverage.r, color.g / concreteAverage.g, color.b / concreteAverage.b); });
import { facadeSkirt, storeys } from '../mapped/facade-grid.js';

/** Hips every edge up to a ridge along the longest side. Returns nothing for outlines a simple roof would not cover. */
export function tiledRoof({ ring, holes, roof }) {
  if (roof !== 'pitched' || holes.length) return undefined;
  const points = ring.slice(0, -1), count = points.length;
  const turn = index => {
    const [a, b, c] = [0, 1, 2].map(step => points[(index + step) % count]);
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  };
  const turns = points.map((_, index) => turn(index));
  if (Math.min(...turns) < -1.2 && Math.max(...turns) > 1.2) return undefined;
  const [from, to] = points.map((point, index) => [point, points[(index + 1) % count]])
    .reduce((best, edge) => Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]) > Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]) ? edge : best);
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), axis = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const along = points.map(([x, z]) => x * axis[0] + z * axis[1]), across = points.map(([x, z]) => z * axis[0] - x * axis[1]);
  const [low, high, left, right] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
  const width = right - left, reach = Math.max(0, (high - low - width) / 2), middle = (low + high) / 2, side = (left + right) / 2;
  const ridge = [middle - reach, middle + reach].map(u => [u * axis[0] - side * axis[1], u * axis[1] + side * axis[0]]);
  const nearest = index => along[index] < middle ? 0 : 1;
  return points.map((point, index) => {
    const next = (index + 1) % count;
    return { a: point, b: points[next], top: ridge[nearest(index)], end: ridge[nearest(next)], rise: Math.min(2.6, width * .28) };
  });
}

import outlines from './namsan-outlines.json' with { type: 'json' };

// First value is the new vertex count, or zero for sparse [index, dx, dz] edits.
// The tile owns the building. Adjacent tiles may also carry a copy for occlusion.
function restoreOutline(item, [x,z]) {
  if (!item.ring || item.source !== 'gis_buildings' || !item.sourceId) return;
  const values = outlines[item.sourceId.split('/')[1]];
  if (!values) return;
  const count = values[0];
  const points = count ? [] : item.ring.slice(0, -1);
  for (let i = 1; i < values.length;) {
    const index = count ? points.length : values[i++];
    points[index] = [+(x + values[i++] / 1000).toFixed(3), +(z + values[i++] / 1000).toFixed(3)];
  }
  points.push(points[0]);
  item.ring = points;
  item.vworldOutline = true;
}

export function prepareNamsanBuildings(data) {
  if (!data.manifest.namsanTower) return;
  for (const b of data.structures.buildings) restoreOutline(b, data.manifest.namsanTower);
  for (const b of data.edge?.buildings ?? []) restoreOutline(b, data.manifest.namsanTower);
  applyNamsanHeights(data.structures.buildings);
  if (data.edge?.buildings) applyNamsanHeights(data.edge.buildings);
  markNamsanRoofs(data);
}

// 정본: 남산 정상 부위별 정본 · 남산 주택가
// Only the owning tile has the full footprint. Keep existing hips and simple gables.
export function markNamsanRoofs(data) {
  const center = data.manifest.namsanTower;
  if (!center) return;
  for (const item of data.structures.buildings) {
    if (item.roof !== 'pitched' || item.holes.length || Math.abs(item.point[0] - center[0]) >= 1000 ||
        Math.abs(item.point[1] - center[1]) >= 1000 || gable(item) || tiledRoof(item)) continue;
    item.followRidge = true;
  }
}

export const assembleBuildings = (...args) => drain(buildingSteps(...args));

/** The walls and roofs of `buildings`, one building a step. */
export function* buildingSteps(group, buildings, { roof, facades, roofTile }, replaced) {
  const roofBatch = new PaintedBatch();
  const wallBatches = facades.map(() => new GeometryBatch());
  const tileBatch = new PaintedBatch();
  for (const item of buildings) {
    yield;
    if (replaced?.has(item.id)) continue;
    const style = buildingStyle(item);
    const home = lowHome(item), tone = hashId('roof' + item.id);
    // Match the model top to A16. Keep the roof type of each corrected footprint.
    const ridge = roofTile && (!item.vworldTop || item.roof === 'pitched') && gable(item);
    const tiled = roofTile && !ridge && tiledRoof(item);
    const rise = item.vworldTop ? Math.min(ridge?.rise ?? tiled?.[0]?.rise ?? 0, item.heightM * .14) : 0;
    const shell = rise ? { ...item, heightM: item.heightM - rise } : item;
    const roofY = shell.baseY + shell.heightM;
    const tile = home ? tileColors[tone % 4 < 2 ? 5 : 3 + tone % 2] : tileColors[hashId(item.id) % 3];
    if (ridge) {
      drawGable(shell, rise ? { ...ridge, rise } : ridge, tileBatch.in(tile), roofBatch.in(districtPalette[style].facade));
    } else if (tiled) {
      const batch = tileBatch.in(tile);
      for (const { a, b, top, end, rise: pitch } of tiled) {
        const liftY = rise || pitch;
        const [p, q, r, s] = [[a, 0], [b, 0], [top, liftY], [end, liftY]].map(([[x, z], lift]) => [x, roofY + lift, z]);
        batch.triangle(p, q, r);
        if (top !== end) batch.triangle(q, s, r);
      }
    } else roofBatch.in(home ? flatColors[tone % 4] : districtPalette[style].roof).floor(item, () => roofY);
    wallBatches[style].walls(item, item.baseY - facadeSkirt, roofY, { base: item.baseY, height: storeys(shell).height, tone: hashId('tone' + item.id) % 100 / 100 });
  }
  addBatch(group, roofBatch, roof, { cast: true });
  if (roofTile) addBatch(group, tileBatch, roofTile, { cast: true });
  wallBatches.forEach((batch, i) => addBatch(group, batch, facades[i], { cast: true }));
}

/** Walls from the lowest ground around a building up to its first floor, so none floats on a slope. */
export const assembleFoundations = (...args) => drain(foundationSteps(...args));

export function* foundationSteps(group, buildings, ground, material, replaced) {
  const batch = new GeometryBatch();
  for (const item of buildings) {
    yield;
    if (replaced?.has(item.id)) continue;
    const top = item.baseY - facadeSkirt + .02;
    const low = Math.min(...item.ring.map(([x, z]) => ground(x, z)));
    if (low < top) batch.walls(item, low - .3, top);
  }
  const mesh = addBatch(group, batch, material, { cast: true });
  if (mesh) mesh.name = 'Building foundations';
}
