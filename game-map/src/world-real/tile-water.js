// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 조각의 물과 젖은 물가, 물가의 물건과 빛.
import * as THREE from 'three';
import { shoreDetailSteps } from '../mapped/shore-details.js';
import { hanRiver } from '../mapped/water-level.js';
import { bankJoinSteps } from './bank-join.js';
import { assembleShoreDetails } from './shore-detail.js';
import { shoreHighlightSteps } from './shore.js';
import { markMoving } from './static-cache.js';
import { streamCells, waterCells } from './water-cells.js';
import { mappedWaterSteps } from './water.js';

const wide = item => item.role !== 'stream' || item.sourceId === hanRiver;

/** `level(x, z)` 는 강의 높이, `profile()` 은 지금의 빛이다. `watch(mesh)` 는 거울을 읽는 물을 맡긴다. `planDrawn()` 은 평면도가 올라갈 때까지 기다리고, `keepRipples(texture)` 는 함께 쓰는 물결 그림을 맡긴다. `dry(x, z)` 는 물가 물건을 놓을 수 있는 자리다. */
export function* tileWaterSteps(group, tile, { level, mats, mirror, watch, seoul, profile, planDrawn, keepRipples, dry }) {
  const { data, slot, terrainAt } = tile, { water: waters } = data.surface;
  if (!waters.length) return;
  // Wide water lies at the city's level, which runs down with the river from tile to tile.
  const water = yield* mappedWaterSteps(data, { reflection: false, mirror, resolution: 640, bedColor: mats.riverbed, materialLayers: mats.detail, riverLevel: level, hanLevel: tile.water, tiled: true, seoul });
  if (waters.some(wide)) tile.river = true;
  // The squares of the water that reads the mirror, to draw the mirror only while one of them is in view.
  if (mirror) {
    const [ox, oz] = tile.offset, y = data.elevation.waterY, box = (low, high) => new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
    tile.waterBoxes = waterCells(waters.filter(wide)).map(([x0, z0, x1, z1]) => ({ area: (x1 - x0) * (z1 - z0), box: box([ox + x0, y - 12, oz + z0], [ox + x1, y + 12, oz + z1]) }));
    const streams = water.meshes.filter(mesh => mesh.userData.stream);
    if (streams.length) tile.streams = streams.flatMap(mesh => streamCells(mesh, tile.offset)).map(({ area, level, corners }) => ({ area, level, box: box(...corners) }));
    for (const mesh of water.meshes) if (mesh.userData.readsMirror) watch(mesh);
  }
  group.add(...water.meshes.map(markMoving));
  water.light(profile());
  tile.light.push(() => water.light(profile()));
  tile.waterTick = water.tick;
  tile.tick.push((seconds, camera) => tile.waterTick(seconds, camera.zoom, false, camera.userData.mapHeight));
  for (const mesh of water.meshes) keepRipples(mesh.material.uniforms.detailNormals.value);
  tile.lifetime.push(() => water.dispose());
  yield;
  // The wet bank reads the slot's plan like the ground, so this group too joins after the plan's pictures have gone up.
  yield* planDrawn();
  yield* bankJoinSteps(group, data, terrainAt, slot.ground.wetBank, mats.gardenWall, tile.water, level, seoul);
  yield;
  const details = yield* shoreDetailSteps(data);
  yield;
  assembleShoreDetails(group, details.filter(({ x, z }) => dry(x, z)), terrainAt);
  yield;
  const shore = yield* shoreHighlightSteps(data, tile.water, level);
  group.add(markMoving(shore.mesh));
  tile.light.push(() => shore.light(profile().glow));
  tile.tick.push(seconds => shore.tick(seconds));
}
