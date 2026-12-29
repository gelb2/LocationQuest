// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 조각의 물과 젖은 물가, 물가의 물건과 빛.
import * as THREE from 'three';
import { shoreDetailSteps } from '../mapped/shore-details.js';
import { hanRiver, isBrook, isLake, isWide } from '../mapped/water-level.js';
import { bankJoinSteps } from './bank-join.js';
import { assembleShoreDetails } from './shore-detail.js';
import { shoreHighlightSteps } from './shore.js';
import { markMoving } from './static-cache.js';
import { mirrorBand } from './mirror-choice.js';
import { streamCells, waterCells } from './water-cells.js';
import { currentAt } from './water-mesh.js';
import { bankSteps, cutCount, fullDepth } from './water-shader.js';
import { mappedWaterSteps } from './water.js';

// 같은 지도의 이웃끼리 공유하는 조각 변. 한쪽을 내리면 다른 쪽은 자기 물가 거리를 다시 쓴다.
const boundaries = new WeakMap();

/** 지도 좌표에서 수면을 찾는다. 한강은 이웃 조각과 공유하는 동서 방향 수위를 따른다. */
export function tileWaterHeight(tile, x, z) {
  if (!tile) return -Infinity;
  const localX = x - tile.offset[0], localZ = z - tile.offset[1];
  const water = tile.wet(localX, localZ);
  if (!water) return -Infinity;
  if (water.sourceId === hanRiver) return tile.water(localX);
  return tile.waterAt?.(localX, localZ) ?? water.level ?? tile.riverLevel(localX, localZ);
}

// build_tiles.py는 조각의 흐름선을 첫 물에 모은다. 물을 나눠 그릴 때도 흐름선이 없는 묶음에 한 번씩 넘긴다.
function shareCurrents(data) {
  const { water } = data.surface;
  if (water.length < 2) return data;
  const lines = water.flatMap(w => w.flows ?? []);
  if (!lines.length) return data;
  const kind = w => w.sourceId === hanRiver ? 'han' : isLake(w) ? 'lake' : isWide(w) ? 'wide' : isBrook(w) ? 'brook' : 'river';
  const supplied = new Set(water.filter(w => w.flows?.length).map(kind));
  let copy;
  for (const [i, item] of water.entries()) {
    const group = kind(item);
    if (group === 'han' || group === 'lake' || supplied.has(group)) continue;
    supplied.add(group);
    copy ??= water.slice();
    copy[i] = { ...item, flows: lines };
  }
  return copy ? { ...data, surface: { ...data.surface, water: copy } } : data;
}

function cutsOn(waters, axis, edge) {
  const along = 1 - axis, cuts = [], spans = [];
  for (const water of waters) for (const ring of [water.ring, ...water.holes]) {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      // 수면 메시가 이 변에 장막을 내리는 기준과 같다.
      if (Math.abs(a[axis] - edge) >= .05 || Math.abs(b[axis] - edge) >= .05) continue;
      cuts.push([Math.min(a[along], b[along]), Math.max(a[along], b[along])]);
    }
  }
  for (const cut of cuts.sort((a, b) => a[0] - b[0])) {
    const prev = spans.at(-1);
    if (prev && cut[0] <= prev[1]) prev[1] = Math.max(prev[1], cut[1]);
    else spans.push(cut);
  }
  return spans;
}

// 양쪽 조각에서 물이 겹치는 구간의 양 끝과 가운데의 흐름을 한 벌로 적는다.
function crossings(a, b) {
  const result = [];
  for (const left of a.spans) for (const right of b.spans) {
    const from = Math.max(left[0], right[0]), to = Math.min(left[1], right[1]);
    if (from >= to) continue;
    const mid = (from + to) / 2, [x, z] = a.flow(mid), [u, v] = b.flow(mid);
    const length = Math.hypot(x + u, z + v) || 1;
    result.push(from, to, (x + u) / length, (z + v) / length);
  }
  return result;
}

function joinBanks(mats, tile, waters) {
  const values = new Float32Array(cutCount * 4), ends = new Int32Array(4), parts = [[], [], [], []];
  const { bounds, tile: id } = tile.data.manifest;
  if (id) {
    if (!boundaries.has(mats)) boundaries.set(mats, new Map());
    const sides = boundaries.get(mats);
    let at;
    for (const [side, edge] of bounds.entries()) {
      const axis = side % 2, spans = cutsOn(waters, axis, edge);
      if (!spans.length) continue;
      at ??= currentAt(tile.data.surface.water.flatMap(w => w.flows ?? []));
      // 서·북·동·남 순서. 동쪽 변과 이웃의 서쪽 변은 같은 번호다.
      const key = [axis, id[0] + (side === 2 ? 1 : 0), id[1] + (side === 3 ? 1 : 0)].join(',');
      if (!sides.has(key)) sides.set(key, new Set());
      const pair = sides.get(key);
      const entry = { side, spans, flow: t => axis ? at(t, edge) : at(edge, t), put(shared) {
        parts[side] = shared;
        let cursor = 0;
        for (let i = 0; i < 4; i++) {
          for (const v of parts[i]) if (cursor < values.length) values[cursor++] = v;
          ends[i] = cursor / 4;
        }
      } };
      for (const other of pair) if (other.side !== side) {
        const shared = crossings(entry, other);
        entry.put(shared);
        other.put(shared);
      }
      pair.add(entry);
      tile.lifetime.push(() => {
        pair.delete(entry);
        if (!pair.size) sides.delete(key);
        else if (pair.size === 1) for (const other of pair) other.put([]);
      });
    }
  }
  return { bankCuts: { value: values }, cutEnds: { value: ends } };
}

// 높이만 다른 물 장막은 물가 거리가 40m로 들어온다. 평면 넓이가 있는 삼각형만 읽는다.
function* surfaceFaces(mesh, visit) {
  const at = mesh.geometry.attributes.position.array;
  for (let p = 0; p < at.length; p += 9) {
    if (p && p % (1024 * 9) === 0) yield;
    if ((at[p + 3] - at[p]) * (at[p + 7] - at[p + 1]) === (at[p + 4] - at[p + 1]) * (at[p + 6] - at[p])) continue;
    visit((at[p] + at[p + 3] + at[p + 6]) / 3, -(at[p + 1] + at[p + 4] + at[p + 7]) / 3,
      mesh.position.y + (at[p + 2] + at[p + 5] + at[p + 8]) / 3, p / 3);
  }
}

// 수면을 나눈 간격(8m)으로 거울 높이를 기록한다. 경사가 큰 칸만 중점들을 남긴다.
function sampleHeights(tile) {
  const [x, z] = tile.offset, [west, north, east] = tile.data.manifest.bounds;
  const pitch = 8, across = Math.ceil((east - west) / pitch), rows = [], steep = new Map();
  const key = (px, pz) => Math.floor((px - west) / pitch) + Math.floor((pz - north) / pitch) * across;
  let low = new Float32Array(across * across).fill(Infinity);
  tile.streamHeight = (px, pz) => {
    const dx = px - x, dz = pz - z;
    const i = Math.floor((dx - west) / pitch), j = Math.floor((dz - north) / pitch);
    const high = rows[j]?.[i];
    if (!Number.isFinite(high) || !steep.size) return high;
    const points = steep.get(i + j * across);
    if (!points) return high;
    let distance = Infinity, y = high;
    for (let k = 0; k < points.length; k += 3) {
      const d = (points[k] - dx) ** 2 + (points[k + 1] - dz) ** 2;
      if (d < distance) { distance = d; y = points[k + 2]; }
    }
    return y;
  };
  return {
    add(px, pz, y) {
      const i = Math.floor((px - west) / pitch), j = Math.floor((pz - north) / pitch), k = i + j * across;
      const row = rows[j] ??= new Float32Array(across).fill(-Infinity);
      row[i] = Math.max(row[i], y);
      low[k] = Math.min(low[k], y);
      if (row[i] - low[k] > mirrorBand && !steep.has(k)) steep.set(k, []);
    },
    *finish(meshes) {
      low = undefined;
      if (!steep.size) return;
      const keep = (px, pz, y) => steep.get(key(px, pz))?.push(px, pz, y);
      for (const mesh of meshes) if (mesh.userData.stream) yield* surfaceFaces(mesh, keep);
      for (const [k, points] of steep) steep.set(k, new Float32Array(points));
    },
  };
}

// 물가에서 가장 먼 꼭짓점까지의 거리를 반폭으로 본다. 그 점을 둘러싼 네 칸에 함께 적어 굽은 물길과 칸 가장자리도 잇는다.
function* fitChannel(mesh, [x, z], [west, , east], sample) {
  const { uniforms } = mesh.material, { position, bankDistance } = mesh.geometry.attributes;
  const widths = new Float32Array(bankSteps * bankSteps), step = bankSteps / (east - west);
  const index = value => Math.max(0, Math.min(bankSteps - 2, Math.floor(value * step + (bankSteps - 1) * .5)));
  const at = position.array, bank = bankDistance.array;
  yield* surfaceFaces(mesh, (px, pz, y, i) => {
    sample?.add(px, pz, y);
    const j = bank[i] > bank[i + 1] ? i : i + 1, k = bank[j] > bank[i + 2] ? j : i + 2;
    const width = Math.min(fullDepth, bank[k]), cell = index(at[k * 3]) + index(-at[k * 3 + 1]) * bankSteps;
    widths[cell] = Math.max(widths[cell], width);
    widths[cell + 1] = Math.max(widths[cell + 1], width);
    widths[cell + bankSteps] = Math.max(widths[cell + bankSteps], width);
    widths[cell + bankSteps + 1] = Math.max(widths[cell + bankSteps + 1], width);
  });
  uniforms.bankWidths = { value: widths };
  uniforms.bankGrid = { value: new THREE.Vector3(x, z, step) };
  if (mesh.userData.stream === false) {
    // 일반 강 자료인 홍제천과 탄천도 한강과 높이가 다르다. 한강의 거울이 보일 때도 높이 차이를 따진다.
    mesh.userData.stream = true;
    const read = mesh.onBeforeRender;
    mesh.onBeforeRender = () => { read(); uniforms.mirrorFit.value.z = 1; };
  }
}

const box = (low, high) => new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));

/** `level(x, z)` 는 강의 높이, `profile()` 은 지금의 빛이다. `watch(mesh)` 는 거울을 읽는 물을 맡긴다. `planDrawn()` 은 평면도가 올라갈 때까지 기다리고, `keepRipples(texture)` 는 함께 쓰는 물결 그림을 맡긴다. `dry(x, z)` 는 물가 물건을 놓을 수 있는 자리다. */
export function* tileWaterSteps(group, tile, { level, mats, mirror, watch, seoul, profile, planDrawn, keepRipples, dry }) {
  const { slot, terrainAt } = tile, data = seoul ? shareCurrents(tile.data) : tile.data, { water: waters } = data.surface;
  if (!waters.length) return;
  // Wide water lies at the city's level, which runs down with the river from tile to tile.
  const water = yield* mappedWaterSteps(data, { reflection: false, mirror, resolution: 640, bedColor: mats.riverbed, materialLayers: mats.detail, riverLevel: level, hanLevel: tile.water, tiled: true, seoul });
  tile.waterAt = water.heightAt;
  tile.lifetime.push(() => water.dispose());
  const channels = water.meshes.filter(mesh => mesh.material.uniforms.channel.value);
  if (channels.length) {
    yield;
    const sample = mirror ? sampleHeights(tile) : undefined;
    for (const mesh of channels) yield* fitChannel(mesh, tile.offset, data.manifest.bounds, sample);
    if (sample) yield* sample.finish(channels);
    yield;
    if (mirror) {
      const streams = [];
      for (const mesh of channels) {
        for (const { area, level, corners } of streamCells(mesh, tile.offset)) {
          // streamCells가 시야 판정용 상자 위아래에 더한 1m씩은 수면의 높이 차이에서 뺀다.
          const range = Math.max(0, corners[1][1] - corners[0][1] - 2);
          streams.push({ area, level, range, box: box(...corners) });
        }
        yield;
      }
      tile.streams = streams;
    }
    // 한쪽만 준비된 동안은 이미 그리는 이웃의 물가를 바꾸지 않는다.
    const cuts = joinBanks(mats, tile, waters.filter(w => w.sourceId !== hanRiver));
    for (const mesh of channels) Object.assign(mesh.material.uniforms, cuts);
  }
  const rivers = waters.filter(item => item.sourceId === hanRiver || !seoul && item.role !== 'stream');
  if (rivers.length) tile.river = true;
  // The squares of the water that reads the mirror, to draw the mirror only while one of them is in view.
  if (mirror) {
    const [ox, oz] = tile.offset, y = data.elevation.waterY;
    tile.waterBoxes = waterCells(rivers).map(([x0, z0, x1, z1]) => ({ area: (x1 - x0) * (z1 - z0), box: box([ox + x0, y - 12, oz + z0], [ox + x1, y + 12, oz + z1]) }));
    for (const mesh of water.meshes) if (mesh.userData.readsMirror) watch(mesh);
  }
  // 물도 땅처럼 32m 칸으로 나눠, 화면 밖이거나 건물에 가린 칸은 보내지 않는다(part-spans.js).
  for (const mesh of water.meshes) mesh.userData.laid = true;
  group.add(...water.meshes.map(markMoving));
  const relight = () => { tile.waterLight = profile(); water.light(tile.waterLight); };
  relight();
  tile.light.push(relight);
  tile.waterTick = water.tick;
  tile.tick.push((seconds, camera) => tile.waterTick(seconds, camera.zoom, false, camera.userData.mapHeight));
  for (const mesh of water.meshes) keepRipples(mesh.material.uniforms.detailNormals.value);
  yield;
  // The wet bank reads the slot's plan like the ground, so this group too joins after the plan's pictures have gone up.
  yield* planDrawn();
  yield* bankJoinSteps(group, data, terrainAt, slot.ground.wetBank, mats.brookWall, tile.water, level, seoul);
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
