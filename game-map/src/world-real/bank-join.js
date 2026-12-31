import { drain } from './steps.js';
import { Color, Float32BufferAttribute } from 'three';
import { GeometryBatch, addBatch } from './geometry.js';
import { areaIndex } from '../mapped/area-index.js';
import { shoreline } from '../mapped/shoreline.js';
import { waterFallSteps } from '../mapped/water-falls.js';
import { recordedBank } from '../mapped/water-walls.js';
import { embanked, isBrook, isWide, waterLevel, wideLevels, hanRiver } from '../mapped/water-level.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';
import { groundTextureSpan, groundTint } from './ground-surface.js';

// 조각은 제 변을 따라 0.5m 안에서 잘린다. 두 수면이 `weir` 보다 더 벌어지면 물 커튼 대신 둑이 보인다(m).
const tileCut = .5, weir = 1;
// 쉬지 않고 재는 물가의 자리, 벽이 설 물가, 칠할 점의 수.
const stationsAtOnce = 24, shoresAtOnce = 32, tintsAtOnce = 200;
// 조각 변에서 끝나는 물가의 단면을 막는 벽이 물가 밑으로 내려가는 깊이(m).
const seamDrop = 3;

export const bankStations = (...args) => drain(bankStationSteps(...args));

function* bankStationSteps(a, b, ground, levelAt) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  if (length < .09) return [];
  const count = Math.ceil(length / 2.6);
  const nx = dz / length, nz = -dx / length;
  const stations = [];
  for (let i = 0; i <= count; i++) {
    if (i && i % stationsAtOnce === 0) yield;
    const x = a[0] + dx * (i / count), z = a[1] + dz * (i / count);
    const level = levelAt(x, z);
    const [landX, landZ] = [x + nx * 2.6, z + nz * 2.6];
    stations.push({
      wet: [x - nx * .65, level - .19, z - nz * .65],
      edge: [x, Math.max(level - .04, ground(x, z) + .035), z],
      land: [landX, Math.max(level - .035, ground(landX, landZ) + .048), landZ],
    });
  }
  return stations;
}

/** Calls `stand(wall, brook, foot, top)` for every length of the masonry that holds both sides of a brook between streets. Its height is a display estimate.
 * With `recordedOnly` it stands only along a recorded retaining wall or embankment, and beside a photographed bridge. */
function* brookWallRuns(data, ground, level, recordedOnly, stand) {
  const recorded = recordedOnly && recordedBank(data.street.fences);
  const natural = areaIndex(data.surface.riverZone ?? []), held = embanked(data);
  let shores = 0;
  for (const brook of [true, false]) for (const { a, b } of shoreline(data.surface.water.filter(water => isBrook(water) === brook), data.manifest.bounds)) {
    if (++shores % shoresAtOnce === 0) yield;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.ceil(length / (brook ? 5 : 1.1)), middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (length < .3 || (natural(...middle) || !brook) && !held(...middle)) continue;
    const at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    for (let piece = 0; piece < count; piece++) {
      if (recorded && !held(...middle) && !recorded(at(piece / count), at((piece + 1) / count))) continue;
      const wall = wallFrame(at(piece / count), at((piece + 1) / count)), [x, , z] = wall.at(wall.length / 2, 0), foot = level(x, z), [bx, , bz] = wall.at(wall.length / 2, 0, brook ? 0 : 1), top = Math.max(ground(x, z), ground(bx, bz), ground(...at(piece / count)), ground(...at((piece + 1) / count))) + .16;
      // A street beside a photographed bridge stands on a quay where it meets the river.
      if (brook || top - foot > 2.4) stand(wall, brook, foot, top);
    }
  }
}

function* brookWalls(group, data, ground, level, material, recordedOnly) {
  const batch = new GeometryBatch();
  yield* brookWallRuns(data, ground, level, recordedOnly, (wall, brook, foot, top) => relief(batch, wall, brook ? -.2 : 0, wall.length + (brook ? .2 : 0), foot - .9, top, -.55, -.1));
  const mesh = addBatch(group, batch, material);
  if (mesh) mesh.name = 'Brook walls';
}

/** 꼭짓점마다 그 자리의 땅 색. 삼각형 여럿이 함께 쓰는 점은 한 번만 잰다. 다리가 있는 조각에서는 땅 높이를 읽는 값이 비싸다. */
function* wetTints(vertices, corners, ground) {
  const colors = new Float32Array(vertices.length), first = new Map(), tint = new Color();
  for (let i = 0; i < colors.length; i += 3) {
    const corner = corners[i / 3], seen = first.get(corner);
    if (seen !== undefined) { colors.copyWithin(i, seen, seen + 3); continue; }
    first.set(corner, i);
    const x = vertices[i], z = vertices[i + 2];
    groundTint(tint, x, ground(x, z), z).toArray(colors, i);
    if (first.size % tintsAtOnce === 0) yield;
  }
  return colors;
}

export const assembleBankJoin = (...args) => drain(bankJoinSteps(...args));

/** `hanLevel(x)` and `riverLevel(x, z)` are the heights a tile draws the Han and its other rivers at.
 * `recordedOnly` leaves out the brook walls no record stands behind (Seoul). */
export function* bankJoinSteps(group, data, ground, material, masonry, hanLevel, riverLevel, recordedOnly = false) {
  const batch = new GeometryBatch(), level = waterLevel(data, riverLevel, hanLevel), levels = wideLevels(data);
  // A shore of wide water takes that water's own level; the shore knows which water it belongs to.
  const owners = new Map(data.surface.water.map(item => [item.id, item])), levelOf = ({ id }) => {
    const item = owners.get(id.slice(0, id.lastIndexOf(':', id.lastIndexOf(':') - 1)));
    if (hanLevel && item?.sourceId === hanRiver) return hanLevel;
    return item && (isWide(item) || item.level !== undefined) ? levels(item) : level;
  };
  const moisture = [], corners = [];
  const endAt = new Map();
  const startAt = new Map();
  function triangle(a, b, c, aWet, bWet, cWet) {
    batch.triangle(a, b, c, [a, b, c].map(([x, , z]) => [x / groundTextureSpan, z / groundTextureSpan]));
    moisture.push(aWet, bWet, cWet);
    corners.push(a, b, c);
  }
  const onSide = point => data.manifest.bounds.some((edge, index) => Math.abs(point[index % 2] - edge) < tileCut);
  function closeSeam({ wet, edge, land }) {
    const under = [wet[0], wet[1] - seamDrop, wet[2]];
    // 어느 조각에서 보아도 막히게 앞뒤 두 면을 둔다.
    for (const [p, q] of [[wet, edge], [edge, land]]) { triangle(under, p, q, 1, .65, .65); triangle(under, q, p, 1, .65, .65); }
  }
  // A tile is cut exactly along its sides, so a shore that only runs near one still gets its bank.
  for (const edge of shoreline(data.surface.water, data.manifest.bounds, data.manifest.tile ? tileCut : undefined)) {
    yield;
    const { a, b } = edge, sections = yield* bankStationSteps(a, b, ground, levelOf(edge));
    if (!sections.length) continue;
    for (let i = 1; i < sections.length; i++) {
      const previous = sections[i - 1], next = sections[i];
      triangle(previous.wet, next.wet, previous.edge, 1, 1, .65);
      triangle(previous.edge, next.wet, next.edge, .65, 1, .65);
      triangle(previous.edge, next.edge, previous.land, .65, .65, 0);
      triangle(previous.land, next.edge, next.land, 0, .65, 0);
    }
    // 이웃 조각은 같은 물을 다른 수면으로 그릴 수 있다. 조각 변에서 끝나는 단면 밑을 막지 않으면 두 둑 사이로 하늘이 보인다.
    if (data.manifest.tile) for (const [point, section] of [[a, sections[0]], [b, sections.at(-1)]]) if (onSide(point)) closeSeam(section);
    startAt.set(a.join(','), sections[0]);
    endAt.set(b.join(','), sections.at(-1));
  }
  // Between two waters more than `weir` apart in level the ground shows as a bank: a low crest over the higher one and a slope into the lower.
  const slopeStart = new Map(), slopeEnd = new Map();
  if (data.manifest.tile) for (const { a, b, high, low } of yield* waterFallSteps(data, riverLevel, hanLevel)) {
    if (Math.max(high[0] - low[0], high[1] - low[1]) <= weir) continue;
    yield;
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), count = Math.ceil(length / 5.2), nx = dz / length, nz = -dx / length;
    const rows = Array.from({ length: count + 1 }, (_, i) => {
      const part = i / count, x = a[0] + dx * part, z = a[1] + dz * part, up = high[0] + (high[1] - high[0]) * part, down = low[0] + (low[1] - low[0]) * part, run = Math.min(6, Math.max(1.3, (up - down) * 1.2));
      return { wet: [x - nx * .65, up - .19, z - nz * .65], crest: [x, up + .12, z], toe: [x + nx * run, Math.min(up, down) - .19, z + nz * run] };
    });
    for (let i = 1; i < rows.length; i++) {
      const p = rows[i - 1], n = rows[i];
      triangle(p.wet, n.wet, p.crest, 1, 1, .65);
      triangle(p.crest, n.wet, n.crest, .65, 1, .65);
      triangle(p.crest, n.crest, p.toe, .65, .65, 1);
      triangle(p.toe, n.crest, n.toe, 1, .65, 1);
    }
    slopeStart.set(a.join(','), { ...rows[0], under: [a[0], rows[0].toe[1], a[1]], nx, nz });
    slopeEnd.set(b.join(','), { ...rows.at(-1), under: [b[0], rows.at(-1).toe[1], b[1]], along: [dx / length, dz / length] });
  }
  // Where the crest turns outward a wedge fills the slope; where the slope stops its side is closed.
  for (const [node, { crest, toe, under, along }] of slopeEnd) {
    const next = slopeStart.get(node);
    if (!next) triangle(toe, crest, under, 1, .65, 1);
    else if (along[0] * next.nx + along[1] * next.nz > 0) triangle(toe, crest, next.toe, 1, .65, 1);
  }
  for (const [node, { crest, toe, under }] of slopeStart) if (!slopeEnd.has(node)) triangle(under, crest, toe, 1, .65, 1);
  for (const [node, end] of endAt) {
    const start = startAt.get(node);
    if (!start) continue;
    // Two shores whose waters lie at different levels meet at the slope between them, not across the drop.
    if (Math.abs(end.wet[1] - start.wet[1]) <= weir) triangle(end.wet, start.wet, end.edge, 1, 1, .65);
    triangle(end.edge, start.land, end.land, .65, 0, 0);
  }
  yield;
  yield* brookWalls(group, data, ground, level, masonry, recordedOnly);
  yield;
  const colors = yield* wetTints(batch.vertices, corners, ground);
  const mesh = addBatch(group, batch, material);
  if (mesh) {
    mesh.geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    mesh.geometry.setAttribute('bankMoisture', new Float32BufferAttribute(moisture, 1));
    mesh.name = 'Wet banks';
    // 원(stand-ring.js) 밖의 물가는 땅과 함께 먼 땅이 맡는다. 구역만 연 지도에는 원이 없어 그대로다.
    mesh.userData.ringed = true;
  }
  return mesh;
}
