import { applyNamsanHeights } from './namsan-heights.js';
import { GeometryBatch, PaintedBatch, addBatch, ownership } from './geometry.js';
import { drain } from './steps.js';
import { buildingStyle, districtPalette, hashId } from '../mapped/spatial.js';
import { paletteOf, skinOf } from './factory/exterior.js';
import { drawRoof, riseOf } from './factory/roof-shapes.js';
import { finishes } from './factory/exterior.js';
import { offset as insetRing } from './jongno/facade-kit.js';
import { drawGable, gable, lowHome } from './residential-roofs.js';
import { Color } from 'three';

// The colours of tiled roofs on the photographed concrete, as onConcrete in materials.js makes them.
const _tmpRoof = new Color();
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

// 고친 외곽선·높이와 전용 모형은 모두 타워에서 이 거리 안의 조각에 있다(namsan-move.test.js).
const namsanReach = 3000;

/** 조각에서 본 정상 타워의 자리. 먼 조각에는 없다. 지도를 어느 동네로 열었는지와 상관없이 조각의 자리로만 정한다. */
export function namsanTowerFrom({ anchor: [east, south] }, grid, [towerEast, towerNorth]) {
  const x = towerEast - grid.west - east, z = grid.north - towerNorth - south;
  return Math.hypot(x, z) < namsanReach ? [x, z] : undefined;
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
    ownership.id = item.id;
    if (replaced?.has(item.id)) continue;
    // 설정이 있는 건물은 마감 배열 재질(12번부터), 없으면 지금 팔레트 12종이다.
    const skin = facades.length > districtPalette.length ? skinOf(item) : undefined, palette = skin ? paletteOf(item) : districtPalette[buildingStyle(item)], style = skin ? districtPalette.length + skin.window : buildingStyle(item);
    const home = lowHome(item), tone = hashId('roof' + item.id);
    // Match the model top to A16. Keep the roof type of each corrected footprint.
    const ridge = roofTile && (!item.vworldTop || item.roof === 'pitched') && gable(item);
    const tiled = roofTile && !ridge && tiledRoof(item);
    const rise = item.vworldTop ? Math.min(ridge?.rise ?? tiled?.[0]?.rise ?? 0, item.heightM * .14) : 0;
    const shell = rise ? { ...item, heightM: item.heightM - rise } : item;
    const roofY = shell.baseY + shell.heightM;
    const tile = home ? tileColors[tone % 4 < 2 ? 5 : 3 + tone % 2] : tileColors[hashId(item.id) % 3];
    const settingsRoof = item.settings?.roof?.shape;
    if (settingsRoof && roofTile) {
      // 설정이 정한 지붕 열 종류(설계 1.6): flat이면 지금 평지붕, 나머지는 factory/roof-shapes.js가 그린다.
      const color = _tmpRoof.set(0xffffff).set(item.settings.roof.color ?? '#8b8e88');
      color.setRGB(color.r / concreteAverage.r, color.g / concreteAverage.g, color.b / concreteAverage.b);
      drawRoof(settingsRoof, item, item.baseY + item.heightM, item.settings.roof.riseM ?? riseOf(settingsRoof, item), { tiles: tileBatch.in(color), ends: tileBatch.in(palette.facade), flatBatch: roofBatch.in(home && !skin ? flatColors[tone % 4] : palette.roof) });
    } else if (ridge) {
      drawGable(shell, rise ? { ...ridge, rise } : ridge, tileBatch.in(tile), roofBatch.in(palette.facade));
    } else if (tiled) {
      const batch = tileBatch.in(tile);
      for (const { a, b, top, end, rise: pitch } of tiled) {
        const liftY = rise || pitch;
        const [p, q, r, s] = [[a, 0], [b, 0], [top, liftY], [end, liftY]].map(([[x, z], lift]) => [x, roofY + lift, z]);
        batch.triangle(p, q, r);
        if (top !== end) batch.triangle(q, s, r);
      }
    } else roofBatch.in(home && !skin ? flatColors[tone % 4] : palette.roof).floor(item, () => roofY);
    // 기단(설계 5.3): 설정이 있는 건물은 벽 아래 0.45~0.9 m를 다른 마감으로 4 cm 도드라지게 두른다.
    if (skin && item.settings.facade.base !== null) {
      const base = item.settings.facade.base ?? { finish: item.year && item.year < 1998 ? 'concrete' : 'stone-rough', heightM: .6, color: item.year && item.year < 1998 ? '#9d9c97' : '#8f897d' };
      const layer = finishes.find(f => f.id === base.finish)?.layer ?? 0, hex = [1, 3, 5].map(i => parseInt(base.color.slice(i, i + 2), 16));
      const ring = insetRing(item.ring, -.04), swelled = { ...item, ring, holes: [] };
      wallBatches[districtPalette.length].walls(swelled, item.baseY - facadeSkirt, item.baseY + (base.heightM ?? .6), { base: item.baseY, height: storeys(shell).height, tone: .5, skin: [layer, 0, 20, 0], tint: [...hex, skin.tint[3]], trim: [...skin.trim.slice(0, 3), skin.trim[3]] });
    }
    // 평지붕 난간벽: 자료의 층 높이에 맞춰 낮추고(층 높이의 1/3 안), 벽과 같은 마감으로 올린다.
    const raised = skin && !settingsRoof?.match(/gable|hip|shed|vault|dome|mansard|sawtooth|pyramid|hanok/) && !ridge && !tiled ? Math.min(item.settings.roof?.parapetM ?? .9, Math.max(.45, item.heightM * .12), storeys(shell).height / 3) : 0;
    wallBatches[style].walls(item, item.baseY - facadeSkirt, roofY + raised, { base: item.baseY, height: storeys(shell).height, tone: hashId('tone' + item.id) % 100 / 100, ...skin && { seed: hashId('rooms' + item.id), skin: skin.skin, tint: skin.tint, trim: skin.trim } });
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
    ownership.id = item.id;
    if (replaced?.has(item.id)) continue;
    const top = item.baseY - facadeSkirt + .02;
    const low = Math.min(...item.ring.map(([x, z]) => ground(x, z)));
    if (low < top) batch.walls(item, low - .3, top);
  }
  const mesh = addBatch(group, batch, material, { cast: true });
  if (mesh) mesh.name = 'Building foundations';
}
