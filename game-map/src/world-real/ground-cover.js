// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) · [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 카메라 둘레의 풀. 16m 칸마다 심은 자리를 한 번 구해 두고, 화면에 드는 칸의 포기만 골라 버퍼에 채운다.
import * as THREE from 'three';
import { containsAt } from '../mapped/polygon-coverage.js';
import { recordsOf } from '../mapped/street-records-of.js';
import { onBallast, railPieceSteps } from '../mapped/rail-lines.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules } from '../shared/draw-rules.js';
import { awayFrom, cellSight, coverWatch, moved, sightWatch } from './cell-sight.js';
import { touch } from './picture-size.js';
import { sendRange } from './prop-sets.js';
import { drain } from './steps.js';

const { grass } = drawRules({ touch }), [plainFrom] = grass.lod.m, end = Math.min(grass.impostor.m, grass.end.m);
/** 카메라에서 이만큼(m) 안에 든 칸을 미리 심는다. 다시 고르기 전까지 움직이는 거리와 심는 동안 가는 거리를 더했다. */
export const grassReach = end + moved + 8;
// Tufts stand closer within the first level, where single blades can be made out. Past `thinFrom` they thin out until they are as sparse as the plain ones beyond.
const spacing = 1.25, closeSpacing = .72, thinFrom = plainFrom * 4 / 7, sparse = (closeSpacing / spacing) ** 2;
/** 칸 하나의 폭(m)과, 심은 포기 하나가 쓰는 칸 수: 자리 셋, 두 난수, 색 번호. */
const cellSize = 16, stride = 6;
const tones = ['#93a650', '#849a48', '#a6b060', '#7a9144'].map(value => new THREE.Color(value));
// Uncut grass on banks and fields is darker and greener than a mown lawn.
const rough = ['#5f7f30', '#56762b', '#6c8a37', '#4c6a26'].map(value => new THREE.Color(value));
// A tuft in six is partly dry.
const straw = ['#8f8a4a', '#7d7a3e'].map(value => new THREE.Color(value));
/** 색 번호: 깎은 풀과 깎지 않은 풀, 섞는 두 색, 마른 색(없음, 첫째, 둘째). */
const colors = Float32Array.from([tones, rough].flatMap(own => own.flatMap(one => own.flatMap(other => [undefined, ...straw].flatMap(dry => {
  const color = one.clone().lerp(other, .5);
  return (dry ? color.lerp(dry, .65) : color).toArray();
})))));

/** `every` 번째 잎만 두고 그만큼 넓힌다. 먼 단계는 잎이 넷으로 줄어도 덮는 넓이가 같다. */
function tuft(every = 1) {
  const vertices = [], normals = [], shades = [], blades = 14, broad = blades / Math.ceil(blades / every);
  // Blades rise from a clump; the inner ones stand taller. Their feet are in the shade of the others.
  for (let blade = 0; blade < blades; blade += every) {
    const angle = blade * 2.39996, reach = .03 + (blade % 5) * .07;
    const x = Math.cos(angle), z = Math.sin(angle);
    const height = .34 - (blade % 5) * .04 + (blade % 3) * .03, width = .022 * broad, lean = .05 + (blade % 4) * .045;
    const left = [x * reach - z * width, 0, z * reach + x * width], right = [x * reach + z * width, 0, z * reach - x * width];
    const tip = [x * (reach + lean), height, z * (reach + lean)];
    // Both windings share the upward normal, so the back of a blade is lit like the lawn.
    vertices.push(...left, ...right, ...tip, ...right, ...left, ...tip);
    for (let corner = 0; corner < 6; corner++) normals.push(x * .16, 1, z * .16);
    for (let side = 0; side < 2; side++) shades.push(.30, .30, .30, .30, .30, .30, 1.10, 1.10, 1.10);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  return geometry;
}

function scatter(x, z) {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// ESA WorldCover classes as the cover grid keeps them (class / 10 - 1): shrubs, grassland and herbaceous wetland, as on river banks.
const grassy = new Set(['1', '2', '8']);

/** Whether the satellite cover under a point is grass, and whether any of it is in a square. */
function grassCover(cover) {
  if (!cover?.cells) return { at: () => false, within: () => false };
  const { origin: [west, north], pitch, cols, rows, cells } = cover, column = x => Math.round((x - west) / pitch), line = z => Math.round((z - north) / pitch);
  const grown = (col, row) => col >= 0 && row >= 0 && col < cols && row < rows && grassy.has(cells[row * cols + col]);
  return {
    at: (x, z) => grown(column(x), line(z)),
    within(x0, z0, x1, z1) {
      for (let row = line(z0); row <= line(z1); row++) for (let col = column(x0); col <= column(x1); col++) if (grown(col, row)) return true;
      return false;
    },
  };
}

/** 칸을 다 담는 배열. 카메라가 떠난 칸의 배열을 다음 칸이 다시 쓴다. */
const spare = [], fullest = ((cellSize / closeSpacing + 2) ** 2 + (cellSize / spacing + 2) ** 2 | 0) * stride;
let sown = new Float32Array(fullest);

/** 한 묶음의 메시. `room` 은 카메라가 바로 아래를 볼 때 들 수 있는 가장 많은 포기 수다. */
function tufts(name, geometry, material, room) {
  const mesh = new THREE.InstancedMesh(geometry, material, room);
  mesh.name = name;
  // 색 버퍼가 나중에 생기면 셰이더를 전투 도중에 다시 만든다.
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.receiveShadow = true;
  mesh.count = 0;
  mesh.boundingSphere = new THREE.Sphere();
  return { mesh, room, count: 0, low: [0, 0, 0], high: [0, 0, 0] };
}

/** Grass around the close camera: on lawns, and where the satellite cover is grass. Instances move with the view, so the map keeps two small meshes. */
export const makeGroundCover = (...args) => drain(groundCoverSteps(...args));
/** 길과 건물의 테두리를 세는 일이 길어 600개마다 넘긴다. `few` 가 있으면(전투) 칸을 한 장에 그 밀리초만큼씩 나눠 심는다. */
export function* groundCoverSteps(data, ground, paved = [], few) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const close = tufts('Close grass', tuft(), material, 3850), plain = tufts('Close grass plain', tuft(4), material, 850), sets = [close, plain];
  const boxed = shape => {
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (const [x, z] of shape.ring) { west = Math.min(west, x); east = Math.max(east, x); north = Math.min(north, z); south = Math.max(south, z); }
    return { shape, west, east, north, south };
  };
  const lawns = data.surface.green.filter(shape => shape.role !== 'wood').map(boxed);
  // The river zone outside the water is the grassy bank and floodplain the city's river map draws. Its grass is left to grow.
  const wilds = (data.surface.riverZone ?? []).map(boxed);
  yield;
  const paths = [];
  for (const shapes of [data.mobility.roads, data.mobility.bikePaths, data.mobility.bridges, data.structures.buildings, data.surface.water,
    data.street?.roadSurfaces ?? [], data.street?.parkingLots ?? [], paved]) for (const shape of shapes) if (paths.push(boxed(shape)) % 600 === 0) yield;
  yield;
  const rails = yield* railPieceSteps(recordsOf(data)), track = rails.pieces.length ? onBallast(rails) : () => false;
  const covered = grassCover(data.elevation.cover);
  const inside = ({ shape, west, east, north, south }, x, z) =>
    x >= west && x <= east && z >= north && z <= south && containsAt(shape, x, z);
  const within = (boxes, x, z) => { for (let i = 0; i < boxes.length; i++) if (inside(boxes[i], x, z)) return true; return false; };
  const touching = (boxes, x0, z0) => boxes.filter(({ west, east, north, south }) => west < x0 + cellSize && east > x0 && north < z0 + cellSize && south > z0);

  const cells = new Map(), waiting = [], eye = new THREE.Vector3(), watch = sightWatch(), sight = cellSight();
  const behind = coverWatch((view, { hull }) => coveredByBuildings(view, hull[0], hull[1], hull[2], hull[3], hull[4], hull[5]));
  let planting, fresh = 0;

  /** 칸 하나를 심는다. 격자의 자리와 난수는 칸을 나누기 전과 같다. */
  function* sow(cell, [ox, oz]) {
    const { x0, z0, hull } = cell, x1 = x0 + cellSize, z1 = z0 + cellSize;
    const nearLawns = touching(lawns, x0, z0), nearWilds = touching(wilds, x0, z0);
    if (!nearLawns.length && !nearWilds.length && !covered.within(x0, z0, x1, z1)) return;
    const nearPaths = touching(paths, x0, z0);
    let filled = 0, looked = 0, low = Infinity, high = -Infinity;
    for (const step of [closeSpacing, spacing]) {
      for (let column = Math.floor(x0 / step - .5); column <= Math.ceil(x1 / step + .5); column++) for (let row = Math.floor(z0 / step - .5); row <= Math.ceil(z1 / step + .5); row++) {
        const a = scatter(column + step, row), b = scatter(row, column + step), x = (column + a - .5) * step, z = (row + b - .5) * step;
        if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
        if (few && ++looked % 48 === 0) yield;
        const lawn = within(nearLawns, x, z), wild = !lawn && (covered.at(x, z) || within(nearWilds, x, z));
        if (!lawn && !wild || track(x, z) || within(nearPaths, x, z) || filled + stride > fullest) continue;
        const y = ground(x, z) - .02, dry = Math.floor(a * 97) % 6 === 0 ? 1 + Math.floor(b * 2) : 0;
        sown[filled++] = x; sown[filled++] = y; sown[filled++] = z; sown[filled++] = a; sown[filled++] = b;
        sown[filled++] = ((wild ? 16 : 0) + Math.floor(a * 4) * 4 + Math.floor(b * 4)) * 3 + dry;
        if (y < low) low = y;
        if (y > high) high = y;
      }
      if (step === closeSpacing) cell.close = filled;
    }
    if (!filled) return;
    hull[0] = x0 + ox - .5; hull[1] = low; hull[2] = z0 + oz - .5; hull[3] = x1 + ox + .5; hull[4] = high + .8; hull[5] = z1 + oz + .5;
    // 다 심은 배열을 칸에 주고 다음 칸은 남는 배열에 심는다.
    cell.list = sown;
    cell.filled = filled;
    sown = spare.pop() ?? new Float32Array(fullest);
  }
  /** 멀어진 칸을 놓고, 새로 가까워진 칸을 가까운 것부터 심을 차례로 적는다. */
  function want() {
    for (const [key, cell] of cells) {
      if (Math.max(Math.abs(cell.x0 + cellSize / 2 - eye.x), Math.abs(cell.z0 + cellSize / 2 - eye.z)) < grassReach + cellSize * 1.5) continue;
      if (cell.list) spare.push(cell.list);
      cells.delete(key);
    }
    waiting.length = 0;
    for (let i = Math.floor((eye.x - grassReach) / cellSize); i * cellSize < eye.x + grassReach; i++) for (let j = Math.floor((eye.z - grassReach) / cellSize); j * cellSize < eye.z + grassReach; j++) {
      const key = i * 4096 + j, x0 = i * cellSize, z0 = j * cellSize, mx = x0 + cellSize / 2, mz = z0 + cellSize / 2;
      if (cells.has(key) || planting?.cell.key === key) continue;
      const away = Math.hypot(Math.max(0, Math.abs(mx - eye.x) - cellSize / 2), Math.max(0, Math.abs(mz - eye.z) - cellSize / 2), eye.y - ground(mx, mz));
      if (away < grassReach) waiting.push({ key, x0, z0, away, hull: new Float64Array(6), close: 0, filled: 0, list: undefined });
    }
    waiting.sort((a, b) => b.away - a.away);
  }
  /** 기다리는 칸을 심는다. */
  function plant(offset) {
    const until = performance.now() + few;
    while (planting || waiting.length) {
      if (!planting) { const cell = waiting.pop(); planting = { cell, steps: sow(cell, offset) }; }
      if (planting.steps.next().done) {
        cells.set(planting.cell.key, planting.cell);
        if (planting.cell.filled) fresh++;
        planting = undefined;
      }
      if (few && performance.now() >= until) break;
    }
  }

  function put(set, list, at, scale) {
    if (set.count >= set.room) return;
    const { mesh, low, high } = set, m = mesh.instanceMatrix.array, c = mesh.instanceColor.array, o = set.count * 16, k = set.count++ * 3;
    const x = list[at], y = list[at + 1], z = list[at + 2], angle = list[at + 4] * 6.283, own = list[at + 5], wild = own >= 48, wide = scale * (wild ? 2 : 1.35), cos = Math.cos(angle) * wide, sin = Math.sin(angle) * wide;
    m[o] = cos; m[o + 1] = 0; m[o + 2] = -sin; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = scale * (wild ? 1.45 : 1); m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = sin; m[o + 9] = 0; m[o + 10] = cos; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    c[k] = colors[own * 3]; c[k + 1] = colors[own * 3 + 1]; c[k + 2] = colors[own * 3 + 2];
    if (x < low[0]) low[0] = x; if (x > high[0]) high[0] = x;
    if (y < low[1]) low[1] = y; if (y > high[1]) high[1] = y;
    if (z < low[2]) low[2] = z; if (z > high[2]) high[2] = z;
  }
  /** 칸을 거리 끝, 화면 밖, 건물에 가림의 차례로 빼고 남은 칸의 포기를 고른다. 단계는 점묘 대신 빽빽함과 크기로 잇는다. 한 포기는 이 거리에서 열 화소쯤이다. */
  function fill(view, time) {
    sight.aim(view);
    behind.start(time);
    fresh = 0;
    for (const set of sets) { set.count = 0; set.low.fill(Infinity); set.high.fill(-Infinity); }
    for (const cell of cells.values()) {
      if (!cell.filled || awayFrom(view.position, cell.hull) >= end * end) continue;
      const shown = sight.box(cell.hull);
      if (!shown || behind.hides(view, cell)) continue;
      const { list } = cell, ox = view.position.x - eye.x, oz = view.position.z - eye.z;
      for (let at = 0; at < cell.filled; at += stride) {
        const near = at < cell.close, x = list[at], y = list[at + 1], z = list[at + 2], away = Math.sqrt((x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2);
        if (near !== away < plainFrom || away >= end) continue;
        const share = near ? Math.min(1, 1 - (1 - sparse) * (away - thinFrom) / (plainFrom - thinFrom)) : (end - away) / (end - plainFrom);
        if (list[at + 4] > share || shown === 1 && !sight.ball(x + ox, y + .3, z + oz, .7)) continue;
        put(near ? close : plain, list, at, (.46 + list[at + 3] * .52) * (near ? 1 : Math.min(1, .4 + share * 1.2)));
      }
    }
    for (const { mesh, count, low, high } of sets) {
      mesh.count = count;
      mesh.visible = count > 0;
      sendRange(mesh.instanceMatrix, count * 16);
      sendRange(mesh.instanceColor, count * 3);
      if (!count) continue;
      const { center } = mesh.boundingSphere;
      center.set((low[0] + high[0]) / 2, (low[1] + high[1]) / 2 + .4, (low[2] + high[2]) / 2);
      mesh.boundingSphere.radius = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2 + 1;
    }
  }

  const hide = () => { for (const { mesh } of sets) mesh.visible = false; watch.forget(); };
  return {
    meshes: sets.map(({ mesh }) => mesh), hide,
    /** 카메라가 볼 풀을 고른다. `view` 는 화면을 그리는 카메라이고 `offset` 은 이 풀을 담은 조각의 자리(지도 좌표, m)다. */
    update(view, offset = [0, 0]) {
      if (!view.isPerspectiveCamera || view.userData.mapHigh) { hide(); return; }
      const time = performance.now() / 1000, stale = watch.stale(view, view.position);
      if (stale) {
        watch.take(view, view.position);
        eye.set(view.position.x - offset[0], view.position.y, view.position.z - offset[1]);
        want();
      }
      if (planting || waiting.length) plant(offset);
      // 심는 동안에는 여섯 칸이 모일 때마다, 다 심으면 바로 채운다.
      if (stale || fresh >= 6 || fresh && !planting && !waiting.length || behind.stale(view, time)) fill(view, time);
    },
  };
}
