// 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 광고판을 걸 건물이 지도에 실제로 어떤 모양으로 서는지 삼각형으로 돌려주고, 벽 앞쪽 면과 지붕 높이를 잰다.
// 건물 자료의 윤곽과 높이만 보면 부품 모형·명소 모형으로 바뀐 건물에서 판이 벽 속에 묻히거나 다리가 뜬다. 자리 도구와 시험이 함께 쓴다.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { applyBuildingSettings, markRidges, partsHash } from '../../src/mapped/building-settings.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { recordedWorks } from '../../src/mapped/record-cover.js';
import { overRoad } from '../../src/mapped/over-road.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { assembleBuildingDetails } from '../../src/world-real/building-details.js';
import { assembleBuildings } from '../../src/world-real/buildings.js';
import { facadePropSteps, streetIndex } from '../../src/world-real/facade-props.js';
import { partsModel } from '../../src/world-real/factory/index.js';
import { faithSights } from '../../src/world-real/factory/models/sights/index-faith.js';
import { hotel4 } from '../../src/world-real/factory/models/sights/index-hotel4.js';
import { large } from '../../src/world-real/factory/models/sights/index-large.js';
import { modernSights } from '../../src/world-real/factory/models/sights/index-modern.js';
import { palaces } from '../../src/world-real/factory/models/sights/index-palace.js';
import { pilotisItems } from '../../src/world-real/factory/pilotis.js';
import { assembleGroundFloors } from '../../src/world-real/ground-floor.js';
import { hanokPlans } from '../../src/world-real/hanok.js';
import { signPool } from '../../src/world-real/letters.js';
import { partsMaterial } from '../../src/world-real/parts.js';
import { assembleSeoulBuildings, civicLandmarks, seoulPlans, standsIn } from '../../src/world-real/seoul-landmarks.js';
import { drain } from '../../src/world-real/steps.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';

const unpack = file => JSON.parse(existsSync(file) ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file + '.gz')).toString('utf8'));

/** 조각 하나의 장면 자료. 지도와 같은 차례로 건물 설정까지 건다. */
export function sceneOf(root, index, settings, id) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, unpack(join(root, 'tiles', id, `${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`))])));
  if (settings.tiles[id]) { applyBuildingSettings(data, unpack(join(root, 'buildings/tiles', `${id}-${settings.tiles[id]}.json`)).buildings); markRidges(data); }
  return data;
}
export const settingsOf = root => JSON.parse(readFileSync(join(root, 'buildings/current.json'), 'utf8'));

// 간판 그림은 쓰지 않는다. 글자를 그리는 캔버스 자리에 빈 것을 준다.
const blank = new Uint8ClampedArray(4096 * 64 * 4), nothing = () => {};
const pen = new Proxy({ getImageData: () => ({ data: blank }), measureText: () => ({ width: 1 }) }, { get: (own, name) => own[name] ?? nothing, set: () => true });
const paint = { roof: {}, roofTile: {}, facades: Array.from({ length: 64 }, () => ({})) }, signs = signPool();
const never = () => false;

/** 삼각형을 모으는 자리. 간판은 따로 모은다. */
class Soup {
  body = []; signs = [];
  add(positions, index, matrix, into = this.body, lift = 0) {
    const p = new THREE.Vector3(), count = index ? index.count : positions.count;
    for (let i = 0; i < count; i++) { p.fromBufferAttribute(positions, index ? index.getX(i) : i); if (matrix) p.applyMatrix4(matrix); into.push(p.x, p.y + lift, p.z); }
  }
  addCutBatch(batch, material) {
    const into = material?.name === 'Shop signs' || material?.name === 'Blade signs' ? this.signs : this.body;
    for (const value of batch.vertices) into.push(value);
  }
  children = [];
}

// 광고를 걸지 않는 건물(SKY-ADS-CANON.md): 종교 건물과 국가유산(no-ads.mjs가 뽑은 목록), 사진대로 지은 명소·호텔 전용 모형, 교회·절·한옥으로 지은 명소.
const noAds = JSON.parse(readFileSync(new URL('./seoul-no-ads.json', import.meta.url), 'utf8')), sacred = new Set([...noAds.faith, ...noAds.heritage]);
const portraits = new Set([faithSights, modernSights, hotel4, palaces, large].flatMap(Object.keys)).add('hamilton-hotel'), solemn = new Set(['church', 'temple', 'faith', 'hanok']);
/** 문화재지정구역 안인가. `point`는 중부원점 좌표(동, 북)다. */
const zones = noAds.zones.flat().map(([ring, ...holes]) => ({ ring, holes, box: [0, 1].flatMap(axis => [Math.min(...ring.map(point => point[axis])), Math.max(...ring.map(point => point[axis]))]) }));
export const designated = point => zones.some(zone => point[0] >= zone.box[0] && point[0] <= zone.box[1] && point[1] >= zone.box[2] && point[1] <= zone.box[3] && containsPoint(zone, point));

/** 조각의 건물마다 실제로 서는 모양. `barred(item)`은 광고를 걸지 않는 건물인지 답한다. `shapeOf(item)`은 `{ kind, body, signs }`(9칸마다 삼각형 하나)이고, 지도에 서지 않는 건물이면 undefined다. */
export function tileShapes(root, data) {
  const { terrainAt } = tileGrounds(data), buildings = data.structures.buildings;
  const plans = seoulPlans(data, terrainAt), owned = new Set(standsIn(plans, buildings));
  const absent = new Set([...recordedWorks(data), ...overRoad(data), ...hanokPlans(data, terrainAt).map(({ id }) => id).filter(Boolean)]);
  for (const { id, roof, role } of buildings) if (roof === 'hanok' || role === 'greenhouse') absent.add(id);
  // 종로 명소 모형은 건물 자료와 다른 윤곽(OpenStreetMap)과 바닥 높이로 선다. 벽을 찾을 때 모형의 것을 쓴다.
  for (const { rings, shells, floor } of plans) if (rings && shells) for (const item of buildings.filter(({ id }) => shells.some(shell => shell.id === id))) {
    const middle = ring => [0, 1].map(k => ring.reduce((sum, point) => sum + point[k], 0) / ring.length), gap = ring => Math.hypot(middle(ring)[0] - item.point[0], middle(ring)[1] - item.point[1]);
    const ring = rings.reduce((a, b) => gap(b) < gap(a) ? b : a), [first, last] = [ring[0], ring.at(-1)];
    // `plot`은 건물 자료의 윤곽. 땅에 까는 천은 모형과 자료의 윤곽을 모두 피한다.
    Object.assign(item, { plot: item.ring, ring: Math.hypot(first[0] - last[0], first[1] - last[1]) < .01 ? ring : [...ring, first], baseY: floor });
  }
  const cache = new Map();
  let streets;
  function landmark(item) {
    const plan = civicLandmarks(plans).find(({ shells, removed }) => shells.some(({ id }) => id === item.id) || removed?.includes(item.id));
    if (!plan) return undefined;
    const group = new THREE.Group(), soup = new Soup(), matrix = new THREE.Matrix4();
    assembleSeoulBuildings(group, [plan], data.manifest, terrainAt, partsMaterial('shape', undefined, [0, -1000, 0]));
    group.updateMatrixWorld(true);
    group.traverse(mesh => {
      const position = mesh.isMesh && mesh.geometry.attributes.position;
      if (!position) return;
      if (mesh.isInstancedMesh) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, matrix); soup.add(position, mesh.geometry.index, matrix.premultiply(mesh.matrixWorld)); }
      else soup.add(position, mesh.geometry.index, mesh.matrixWorld);
    });
    return { kind: 'landmark', body: Float32Array.from(soup.body), signs: new Float32Array() };
  }
  function plain(item) {
    const soup = new Soup(), [raised] = pilotisItems([item]), alone = { ...data, structures: { ...data.structures, buildings: [item] } }, none = new Set();
    globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
    assembleBuildings(soup, [raised], paint);
    assembleBuildingDetails(soup, { ...alone, structures: { ...alone.structures, buildings: [raised] } }, none, never);
    assembleGroundFloors(soup, alone, terrainAt, none, never, signs);
    // 벽에 붙는 실외기와 차양. 창틀과 배관은 판과 벽 사이에 들어간다.
    const lists = drain(facadePropSteps([raised], none, never, { ground: terrainAt, built: never, street: streets ??= streetIndex(data) }));
    for (const kind of ['unit', 'hood', 'rail', 'guard']) for (let i = 0; i < lists[kind].length; i += 7) {
      const [x, y, z, turn, wide] = lists[kind].slice(i, i + 5), half = kind === 'unit' ? .4 : .85 * wide, [low, high] = kind === 'unit' ? [-.35, .3] : [-.3, .3], deep = kind === 'unit' ? .38 : .3;
      const at = (u, h, w) => [x + Math.cos(turn) * u + Math.sin(turn) * w, y + h, z - Math.sin(turn) * u + Math.cos(turn) * w];
      const [a, b, c, d] = [at(-half, low, deep), at(half, low, deep), at(half, high, deep), at(-half, high, deep)];
      soup.body.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    return { kind: 'plain', body: Float32Array.from(soup.body), signs: Float32Array.from(soup.signs) };
  }
  function parts(item, hash) {
    const soup = new Soup(), texts = [];
    const made = partsModel(unpack(join(root, 'buildings/models', hash + '.json')), { outlines: [item.ring], holes: item.holes, year: item.year, use: item.use, heightM: item.heightM, floors: item.floors, texts });
    for (const geometry of [made.parts, made.wall]) if (geometry) { soup.add(geometry.attributes.position, geometry.index, undefined, soup.body, item.baseY); geometry.dispose(); }
    for (const [[ax, ay, az], [bx, by, bz]] of texts) { const [a, b, c, d] = [[ax, ay, az], [bx, ay, bz], [bx, by, bz], [ax, by, az]].map(([x, y, z]) => [x, y + item.baseY, z]); soup.signs.push(...a, ...b, ...c, ...a, ...c, ...d); }
    return { kind: 'parts', body: Float32Array.from(soup.body), signs: Float32Array.from(soup.signs) };
  }
  const bars = new Map();
  return {
    absent, owned,
    barred(item) {
      if (!bars.has(item.id)) { const hash = partsHash(item.settings); bars.set(item.id, sacred.has(item.sourceId) || !!hash && unpack(join(root, 'buildings/models', hash + '.json')).ops?.some(({ op, id, args }) => op === 'module' && (portraits.has(id) || solemn.has(args?.type)))); }
      return bars.get(item.id);
    },
    shapeOf(item) {
      if (absent.has(item.id)) return undefined;
      if (!cache.has(item.id)) { const hash = partsHash(item.settings); cache.set(item.id, owned.has(item.id) ? landmark(item) : hash ? parts(item, hash) : plain(item)); }
      return cache.get(item.id);
    },
  };
}

/** 삼각형을 벽 앞에서 본 좌표(가로 u, 높이 y, 벽에서 나온 거리 w)로. `n`은 벽 바깥쪽. */
export function wallView(list, [x, z], [nx, nz]) {
  const out = new Float32Array(list.length);
  for (let i = 0; i < list.length; i += 3) { const dx = list[i] - x, dz = list[i + 2] - z; out[i] = dx * nz - dz * nx; out[i + 1] = list[i + 1]; out[i + 2] = dx * nx + dz * nz; }
  return out;
}
/** 삼각형을 위에서 본 좌표(along 방향, face 방향, 높이)로. */
export function topView(list, [x, z], along, face) {
  const out = new Float32Array(list.length);
  for (let i = 0; i < list.length; i += 3) { const dx = list[i] - x, dz = list[i + 2] - z; out[i] = dx * along[0] + dz * along[1]; out[i + 1] = dx * face[0] + dz * face[1]; out[i + 2] = list[i + 1]; }
  return out;
}
const clipped = (points, axis, edge, keep) => {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], p = (a[axis] - edge) * keep, q = (b[axis] - edge) * keep;
    if (p >= 0) out.push(a);
    if (p >= 0 !== q >= 0) { const t = p / (p - q); out.push(a.map((v, k) => v + (b[k] - v) * t)); }
  }
  return out;
};
/** 네모 [u0, u1, y0, y1] 안에 걸친 삼각형마다 그 안에서 가장 앞으로 나온 거리와 가장 뒤 거리. */
export function* insideOf(view, [u0, u1, y0, y1]) {
  for (let i = 0; i < view.length; i += 9) {
    if (Math.min(view[i], view[i + 3], view[i + 6]) >= u1 || Math.max(view[i], view[i + 3], view[i + 6]) <= u0 || Math.min(view[i + 1], view[i + 4], view[i + 7]) >= y1 || Math.max(view[i + 1], view[i + 4], view[i + 7]) <= y0) continue;
    let points = [[view[i], view[i + 1], view[i + 2]], [view[i + 3], view[i + 4], view[i + 5]], [view[i + 6], view[i + 7], view[i + 8]]];
    for (const [axis, edge, keep] of [[0, u0, 1], [0, u1, -1], [1, y0, 1], [1, y1, -1]]) if (points.length) points = clipped(points, axis, edge, keep);
    if (points.length) yield [Math.min(...points.map(p => p[2])), Math.max(...points.map(p => p[2]))];
  }
}
/** (a, b) 자리를 지나는 축 방향 선이 만나는 면 가운데 `limit` 아래에서 가장 앞(위)의 값. axes는 두 자리 축과 재는 축. */
function first(list, a, b, [ka, kb, kc], limit) {
  let best = -Infinity;
  for (let i = 0; i < list.length; i += 9) {
    const ax = list[i + ka], ay = list[i + kb], bx = list[i + 3 + ka], by = list[i + 3 + kb], cx = list[i + 6 + ka], cy = list[i + 6 + kb];
    if ((a < ax && a < bx && a < cx) || (a > ax && a > bx && a > cx) || (b < ay && b < by && b < cy) || (b > ay && b > by && b > cy)) continue;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-7) continue;
    const s = ((a - ax) * (cy - ay) - (b - ay) * (cx - ax)) / area, t = ((bx - ax) * (b - ay) - (by - ay) * (a - ax)) / area;
    if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
    const c = list[i + kc] + (list[i + 3 + kc] - list[i + kc]) * s + (list[i + 6 + kc] - list[i + kc]) * t;
    if (c <= limit && c > best) best = c;
  }
  return best;
}
export const frontAt = (view, u, y, limit = Infinity) => first(view, u, y, [0, 1, 2], limit);
/** 그 자리에서 실제로 그려지는 가장 높은 면. 아무것도 없으면 -Infinity. */
export const roofAt = ({ body }, x, z) => first(body, x, z, [0, 2, 1], Infinity);
