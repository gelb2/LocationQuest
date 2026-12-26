import { applyNamsanHeights } from './namsan-heights.js';
import { GeometryBatch, PaintedBatch, addBatch, ownership } from './geometry.js';
import { drain } from './steps.js';
import { districtPalette, hashId } from '../mapped/spatial.js';
import { bayOf, paletteOf, wallOf } from './factory/exterior.js';
import { kindById } from './factory/window-geometry.js';
import { drawRoof, riseOf } from './factory/roof-shapes.js';
import { finishes } from './factory/exterior.js';
import { offset as insetRing } from './jongno/facade-kit.js';
import { wallFrame } from './street-buildings/exterior-geometry.js';
import { drawGable } from './residential-roofs.js';
import { gable, lowHome, tiledRoof } from '../mapped/roof-forms.js';
import { ringArea } from './roof-plan.js';
import { Color } from 'three';

// The colours of tiled roofs on the photographed concrete, as onConcrete in materials.js makes them.
const _tmpRoof = new Color();
const concreteAverage = new Color('#8b826e');
const flatColors = ['#668b72', '#d5d1c4', '#98948b', '#98948b'];
const tileTones = ['#4a545c', '#7b4b3a', '#3f5d68', '#b15741', '#904937', '#616873'];
const tileColors = tileTones.map(hex => { const color = new Color(hex); return color.setRGB(color.r / concreteAverage.r, color.g / concreteAverage.g, color.b / concreteAverage.b); });
import { facadeSkirt, storeys } from '../mapped/facade-grid.js';
import { baseTop, groundGlass, plates, shutWindows } from './factory/base-course.js';
import { beamDepth } from './factory/pilotis.js';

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

const turnedTo = (ring, sign) => ringArea(ring) * sign < 0 ? [...ring].reverse() : ring;
/** 윤곽의 점이 거꾸로 적힌 건물(국토지리정보원·OSM)이 있다. 벽은 재질이 양면이라 보이지만 등진 면을 뺄 때(part-spans.js) 앞벽이 빠지므로, 그리는 동안만 윤곽을 바깥을 보게 돌린다. 변 번호로 적힌 설정은 원래 윤곽을 쓴다. */
export function facingOut(item) {
  const ring = turnedTo(item.ring, 1), holes = item.holes.map(hole => turnedTo(hole, -1));
  return ring === item.ring && holes.every((hole, i) => hole === item.holes[i]) ? item : { ...item, ring, holes };
}

/** 지붕 기와의 번호. */
const tileOf = (item, home, tone) => home ? tone % 4 < 2 ? 5 : 3 + tone % 2 : hashId(item.id) % 3;

/** `buildingSteps` 가 이 건물의 지붕에 칠하는 색. 먼 건물 상자가 같은 색을 쓴다. */
export function roofTone(item) {
  const home = lowHome(item), tone = hashId('roof' + item.id), shape = item.settings?.roof?.shape, bare = home && !item.settings?.facade;
  if (shape && shape !== 'flat') return item.settings.roof.color ?? '#8b8e88';
  if (!shape && ((!item.vworldTop || item.roof === 'pitched') && gable(item) || tiledRoof(item))) return tileTones[tileOf(item, home, tone)];
  return bare ? flatColors[tone % 4] : paletteOf(item).roof;
}

export const assembleBuildings = (...args) => drain(buildingSteps(...args));

/** The walls and roofs of `buildings`, one building a step. With `ground`, a wall whose windows a slope would cut is closed by the base course. */
export function* buildingSteps(group, buildings, { roof, facades, roofTile }, replaced, ground) {
  const roofBatch = new PaintedBatch();
  const wallBatches = facades.map(() => new GeometryBatch());
  const tileBatch = new PaintedBatch();
  for (const item of buildings) {
    yield;
    ownership.id = item.id;
    if (replaced?.has(item.id)) continue;
    // 설정이 있는 건물은 마감 배열 재질(12번부터), 없으면 지금 팔레트 12종이다.
    const { skin, style } = wallOf(item, facades), palette = skin ? paletteOf(item) : districtPalette[style];
    const home = lowHome(item), tone = hashId('roof' + item.id);
    // Match the model top to A16. Keep the roof type of each corrected footprint.
    const ridge = roofTile && (!item.vworldTop || item.roof === 'pitched') && gable(item);
    const tiled = roofTile && !ridge && tiledRoof(item);
    const rise = item.vworldTop ? Math.min(ridge?.rise ?? tiled?.[0]?.rise ?? 0, item.heightM * .14) : 0;
    const shell = rise ? { ...item, heightM: item.heightM - rise } : item, plan = facingOut(item);
    const roofY = shell.baseY + shell.heightM;
    const tile = tileColors[tileOf(item, home, tone)];
    const settingsRoof = item.settings?.roof?.shape;
    if (settingsRoof && roofTile) {
      // 설정이 정한 지붕 열 종류(설계 1.6): flat이면 지금 평지붕, 나머지는 factory/roof-shapes.js가 그린다.
      const color = _tmpRoof.set(0xffffff).set(item.settings.roof.color ?? '#8b8e88');
      color.setRGB(color.r / concreteAverage.r, color.g / concreteAverage.g, color.b / concreteAverage.b);
      drawRoof(settingsRoof, plan, item.baseY + item.heightM, item.settings.roof.riseM ?? riseOf(settingsRoof, item), { tiles: tileBatch.in(color), ends: tileBatch.in(palette.facade), flatBatch: roofBatch.in(home && !skin ? flatColors[tone % 4] : palette.roof) });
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
    // 기단(설계 5.3): 설정이 있는 건물은 벽 아래 0.45~0.9 m를 다른 마감으로 4 cm 도드라지게 두른다. 필로티로 들어 올린 벽은 땅에 닿지 않아 두르지 않는다.
    if (skin && !item.pilotis && item.settings.facade.base !== null) {
      const base = item.settings.facade.base ?? { finish: item.year && item.year < 1998 ? 'concrete' : 'stone-rough', heightM: .6, color: item.year && item.year < 1998 ? '#9d9c97' : '#8f897d' };
      const layer = finishes.find(f => f.id === base.finish)?.layer ?? 0, hex = [1, 3, 5].map(i => parseInt(base.color.slice(i, i + 2), 16));
      const rect = kindById(skin.exterior.window).rect, course = { base: item.baseY, height: storeys(shell).height, tone: .5, skin: [layer, 0, 20, 0], tint: [...hex, skin.tint[3]], trim: [...skin.trim.slice(0, 3), skin.trim[3]] };
      const low = baseTop(base.heightM, shell, rect), ring = insetRing(plan.ring, -.04);
      for (let i = 1; i < ring.length; i++) {
        wallBatches[districtPalette.length].walls({ ...item, ring: [ring[i - 1], ring[i]], holes: [] }, item.baseY - facadeSkirt, item.baseY + low, course);
      }
      // 오르막 땅에 잘린 1층 창은 그 창만 기단 마감의 판으로 막는다.
      const top = rect ? groundGlass(shell, rect)[1] + .1 : 0;
      for (let i = 1; top > low && i < plan.ring.length; i++) {
        const shut = shutWindows(shell, plan.ring[i - 1], plan.ring[i], rect, bayOf(item, skin.exterior), skin.skin[3] === 1, ground);
        if (!shut.length) continue;
        const wall = wallFrame(plan.ring[i - 1], plan.ring[i]);
        for (const [from, to] of plates(shut, wall.length)) wallBatches[districtPalette.length].walls({ ...item, ring: [[wall.x(from, .04), wall.z(from, .04)], [wall.x(to, .04), wall.z(to, .04)]], holes: [] }, item.baseY + low, item.baseY + top, course);
      }
    }
    // 평지붕 난간벽: 자료의 층 높이에 맞춰 낮추고(층 높이의 1/3 안), 벽과 같은 마감으로 올린다.
    const raised = skin && !settingsRoof?.match(/gable|hip|shed|vault|dome|mansard|sawtooth|pyramid|hanok/) && !ridge && !tiled ? Math.min(item.settings.roof?.parapetM ?? .9, Math.max(.45, item.heightM * .12), storeys(shell).height / 3) : 0;
    wallBatches[style].walls(plan, item.baseY - (item.pilotis ? beamDepth : facadeSkirt), roofY + raised, { base: item.baseY, height: storeys(shell).height, tone: hashId('tone' + item.id) % 100 / 100, ...skin && { seed: hashId('rooms' + item.id), skin: skin.skin, tint: skin.tint, trim: skin.trim } });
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
    // 필로티(pilotisItems가 들어 올린 건물)는 기둥이 땅까지 내려가므로 둘레에 기초 벽을 두르지 않는다.
    if (replaced?.has(item.id) || item.pilotis) continue;
    const top = item.baseY - facadeSkirt + .02;
    // 긴 변의 가운데가 꺼진 땅도 있어 꼭짓점 사이를 1m마다 잰다.
    let low = Infinity;
    for (let i = 1; i < item.ring.length; i++) {
      const [ax, az] = item.ring[i - 1], [bx, bz] = item.ring[i], steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
      for (let k = 0; k < steps; k++) low = Math.min(low, ground(ax + (bx - ax) * k / steps, az + (bz - az) * k / steps));
    }
    if (low < top) batch.walls(facingOut(item), low - .3, top);
  }
  const mesh = addBatch(group, batch, material, { cast: true });
  if (mesh) mesh.name = 'Building foundations';
}
