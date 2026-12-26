// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { fetchChecked, fetchLayer, readJson } from '../mapped/load-scene.js';
import { detailLayer } from './detail-range.js';
import { cellSpans } from './part-spans.js';
import { farGroundEdge } from './far-ground-edge.js';
import { dropOnUpload } from '../webgl-resources.js';
import { packedPicture } from './packed-picture.js';
import { packsLetters } from '../pictures/pack.js';
import { tier, touch } from './picture-size.js';
import { lightWater } from './water.js';
import { boxReach, farBoxes } from './far-boxes.js';
import { groundSquares } from './far-ground-grid.js';
import { ridgeOuter, ringGeometry } from './far-ridges.js';
import { boxPaint, groundPaint, ridgePaint, squeezeFrom } from './far-shaders.js';

export { boxPick } from './far-boxes.js';
export { builtAt, paintedWater, wetness } from './far-shaders.js';

// One grid of cells × cells nodes, a node on every height of the city's grid, moved with where the camera looks.
const cells = 96;
// The heights come from a texture in the shader, so a square of the ridges is as tall as the city's lowest and highest ground (m).
const landHeights = [-120, 1000];

const localGroup = (meta, origin, aim) => aim && meta.districts && (meta.districts.groups.find(group => insideGroup(group, origin, aim, 300))
  ?? districtAt(meta.districts.grid, origin, aim));

/** 땅에 내려선 화면이 받는 먼 땅의 파일. 투입을 기다리는 2D 지도가 받아 둔다. */
export async function farFiles(base, origin, aim, { signal, fetcher = fetchAgain } = {}) {
  const meta = readJson(await fetchChecked(base + 'far/ground.json', fetcher, signal, 10_000)), local = localGroup(meta, origin, aim), group = local || meta.boxes;
  // fetchLayer 가 부르는 압축본의 이름은 .gz 가 붙는다.
  const layer = file => file + '.gz', picture = meta.picture[tier] ?? meta.picture.file;
  return [
    local ? layer(meta.districts.heights) : meta.heights.file, picture,
    ...group.cells ? group.cells.map(cell => layer(cell.file)) : [local || group.packed ? layer(group.file) : group.file],
    'han.json', packsLetters() ? 'han.r11.gz' : 'han.webp',
  ].map(file => base + 'far/' + file);
}

/** The city and 4 km around it at 75 m, as tools/geography/build_far_ground.py made it: heights, one picture and a box for each building.
 * `origin` is the EPSG:5186 easting and northing of the scene's origin. */
export async function loadFarGround(base, origin, { aim, overhead, overviewRadius, towerCamera, signal, anisotropy = 4, detail, windows, han, models, flight, compress, fetcher = fetchAgain } = {}) {
  const meta = readJson(await fetchChecked(base + 'far/ground.json', fetcher, signal, 10_000));
  const { size, pitch } = meta.heights;
  if (meta.schemaVersion !== 1 || meta.projection !== 'EPSG:5186' || !(size > 2) || !(pitch > 0) || !Number.isInteger(meta.boxes?.count)) throw new Error('먼 땅 자료의 형식이 다릅니다.');
  const local = localGroup(meta, origin, aim);
  const opening = overhead && local?.overview && overviewRadius <= local.overview.radius - 120 ? local.overview : undefined;
  const tower = towerCamera && towerWindow(towerCamera, aim, origin, local?.tower?.center) ? local.tower : undefined;
  const group = tower || opening || local || meta.boxes, crop = overhead && group.crop;
  const side = opening?.terrain.side ?? size;
  const length = 2 * (tower?.samples ?? side * side);
  const path = base + 'far/';
  const read = (file, length) => (local ? fetchLayer : fetchChecked)(path + file, fetcher, signal, length);
  const [bytes, image, boxBytes, river, landmarks] = await Promise.all([
    read(tower?.heights ?? opening?.terrain.file ?? (local ? meta.districts.heights : meta.heights.file), length),
    fetchChecked(path + (tower?.picture ?? (crop ? crop.file : meta.picture[tier] ?? meta.picture.file)), fetcher, signal, 8_000_000),
    group.cells ? readDistrict(group, read) : group.packed ? fetchLayer(path + group.file, fetcher, signal, group.count * 9)
      : read(group.file, group.count * 9),
    han, models,
  ]);
  if (bytes.byteLength !== length || boxBytes.byteLength !== group.count * 9) throw new Error('먼 땅 자료의 크기가 다릅니다.');
  const values = local ? restoreHeights(bytes) : new Uint16Array(bytes.slice().buffer);
  const raw = tower ? new Uint16Array(side * side) : values;
  if (tower) {
    const ring = ringGeometry();
    const { mask } = towerNodes(meta, tower.center, ring);
    ring.dispose();
    let i = 0;
    mask.forEach((keep, j) => { if (keep) raw[j] = values[i++]; });
    if (i !== tower.samples) throw new Error('남산 능선의 고도 개수가 다릅니다.');
  }
  const heights = Float32Array.from(raw, value => value / 10);
  // 터치 기기의 먼 땅 그림은 작업 스레드가 ASTC 4×4 로 담는다.
  const picture = compress ? await packedPicture(image, signal) : await createImageBitmap(new Blob([image], { type: 'image/webp' }));
  const ground = makeFarGround(meta, heights, picture, readBoxes(boxBytes, group.count, !!local, group.positionDelta), origin, { anisotropy, detail, windows, crop, han: river, models: landmarks?.models, terrain: opening?.terrain, flight });
  ground.opening = opening;
  ground.tower = tower;
  ground.local = local;
  ground.cropped = !!crop;
  return ground;
}

// A complete circle of boxes, with the same travel margin as a fixed pack.
// Outside this grid a partial circle would leave a hole. Use the full city there.
export function districtAt(grid, [east, north], aim) {
  if (!grid) return;
  const center = [east + aim.x, north - aim.z], radius = boxReach + 800;
  const x = center[0] - grid.west, z = grid.north - center[1], { size, side } = grid;
  if (Math.min(x, z, side * size - x, side * size - z) < radius) return;
  const cells = grid.cells.filter((cell, i) => {
    if (!cell) return false;
    const dx = Math.abs(x - (i % side + .5) * size) - size / 2;
    const dz = Math.abs(z - (Math.floor(i / side) + .5) * size) - size / 2;
    return Math.hypot(Math.max(0, dx), Math.max(0, dz)) <= radius;
  });
  return { center, radius, cells, count: cells.reduce((total, cell) => total + cell.count, 0) };
}

// Each block is columnar, with two 16-bit coordinates followed by five byte planes.
export async function readDistrict({ count, cells }, read) {
  const result = new Uint8Array(count * 9);
  let next = 0;
  await Promise.all(cells.map(async ({ file, count: n }) => {
    const offset = next;
    next += n;
    const block = await read(file, n * 9);
    if (block.length !== n * 9) throw new Error('먼 건물 조각의 크기가 다릅니다.');
    for (const k of [0, 2, 4, 5, 6, 7, 8]) {
      const width = k < 4 ? 2 : 1;
      result.set(block.subarray(k * n, (k + width) * n), k * count + offset * width);
    }
  }));
  return result;
}

export function restoreHeights(bytes) {
  const values = new Uint16Array(bytes.length / 2);
  let last = 0;
  for (let i = 0; i < values.length; i++) {
    last = (last + bytes[i] + (bytes[i + values.length] << 8)) & 65535;
    values[i] = last;
  }
  return values;
}

export function insideGroup(group, [east, north], target, margin = 0) {
  return Math.hypot(east + target.x - group.center[0], north - target.z - group.center[1]) + boxReach + margin <= group.radius;
}

/** The boxes' planes as boxes-<hash>.bin holds them. */
export function readBoxes(bytes, count, local = false, positionDelta = false) {
  const at = new Uint8Array(bytes).buffer;
  if (positionDelta) new Uint16Array(at, 0, count * 2).set(restoreHeights(bytes.subarray(0, count * 4)));
  return { count, local, x: new Uint16Array(at, 0, count), z: new Uint16Array(at, count * 2, count), width: new Uint8Array(at, count * 4, count),
    depth: new Uint8Array(at, count * 5, count), turn: new Uint8Array(at, count * 6, count), height: new Uint8Array(at, count * 7, count), roof: new Uint8Array(at, count * 8, count) };
}

/** 높이와 그림을 GPU 에 올릴 텍스처로 만든다. 올린 뒤 이 화면은 사본을 갖지 않는다. */
function groundTextures(heights, size, picture, anisotropy) {
  const field = new THREE.DataTexture(heights, size, size, THREE.RedFormat, THREE.FloatType);
  field.needsUpdate = true;
  dropOnUpload(field);
  let map;
  if (picture.mipmaps) {
    map = dropOnUpload(new THREE.CompressedTexture(picture.mipmaps, picture.width, picture.height, THREE.RGBA_ASTC_4x4_Format));
    Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter });
    // 블록은 텍스처만 갖는다.
    picture.mipmaps = null;
  } else map = dropOnUpload(new THREE.Texture(picture));
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy, needsUpdate: true });
  return { field, map };
}

export function makeFarGround(meta, heights, picture, boxes, [east0, north0], { anisotropy = 4, detail, windows, crop, han, models, terrain, flight, phone = touch } = {}) {
  const { pitch } = meta.heights, size = terrain?.side ?? meta.heights.size;
  const { field, map } = groundTextures(heights, size, picture, anisotropy);
  // Scene x and z of the first height and of the picture's north-west corner.
  const first = new THREE.Vector2(meta.west - east0 + pitch / 2, north0 - meta.north + pitch / 2);
  if (terrain) first.add(new THREE.Vector2(terrain.col * pitch, terrain.row * pitch));
  const corner = new THREE.Vector2(meta.west - east0, north0 - meta.north);
  const pixel = meta.span / meta.picture.size;
  const imageCorner = crop ? corner.clone().add(new THREE.Vector2(crop.left * pixel, crop.top * pixel)) : corner;
  const uniforms = {
    farHeights: { value: field }, farFirst: { value: first }, farCorner: { value: imageCorner }, farSpan: { value: crop ? pixel * crop.width : meta.span },
    farPitch: { value: pitch }, farSize: { value: size }, farAim: { value: new THREE.Vector2() }, farInner: { value: 800 }, farOuter: { value: 1e9 }, farDetail: { value: detail },
    farCells: { value: 0 }, farCellCorner: { value: new THREE.Vector2() }, farCellSize: { value: 960 },
    farFlight: { value: false },
    farLift: { value: 0 },
    farWindows: { value: windows }, farGlow: { value: 0 },
    ...han?.uniforms,
    farRidgeInner: { value: 800 },
  };
  // 그림의 물이 가까운 물과 함께 바뀌도록 같은 빛을 받는다.
  const water = { color: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, skyTop: { value: new THREE.Color() },
    skyLow: { value: new THREE.Color() }, fogColor: { value: new THREE.Color() }, waterDusk: { value: 0 }, softDusk: { value: false } };
  const material = groundPaint(map, uniforms, han, water);
  const extent = (size - 1) * pitch, aerialSegments = Math.ceil(size / 2);
  const aerialGround = flight ? new THREE.Mesh(
    new THREE.PlaneGeometry(extent, extent, aerialSegments, aerialSegments).rotateX(-Math.PI / 2), material) : undefined;
  if (aerialGround) {
    aerialGround.name = 'Flight terrain';
    aerialGround.position.set(first.x + extent / 2, 0, first.y + extent / 2);
    aerialGround.layers.set(detailLayer);
    aerialGround.frustumCulled = false;
  }
  const geometry = new THREE.PlaneGeometry(cells * pitch, cells * pitch, cells, cells).rotateX(-Math.PI / 2);
  const squares = geometry.index.array.slice(), drawnFor = {};
  geometry.index.setUsage(THREE.DynamicDrawUsage);
  /** 지은 조각에 덮인 칸과 그리는 끝 밖의 칸을 뺀다. 거리는 100m 단위로 넉넉히 잡아 그리는 끝이 조금씩 바뀌는 동안 다시 모으지 않는다. */
  function thin(x, z, cellMask, west, north, size, inner, outer) {
    inner = Math.floor(inner / 100) * 100; outer = Math.ceil(outer / 100) * 100;
    if (drawnFor.x === x && drawnFor.z === z && drawnFor.cells === cellMask && drawnFor.west === west && drawnFor.north === north &&
        drawnFor.size === size && drawnFor.inner === inner && drawnFor.outer === outer) return;
    Object.assign(drawnFor, { x, z, cells: cellMask, west, north, size, inner, outer });
    const index = geometry.index;
    const count = groundSquares(index.array, squares, { count: cells, pitch, middle: [x, z], cells: cellMask, corner: [west, north], size, inner, outer });
    geometry.setDrawRange(0, count);
    index.clearUpdateRanges();
    if (count) { index.addUpdateRange(0, count); index.needsUpdate = true; }
  }
  const mesh = new THREE.Mesh(geometry, material);
  Object.assign(mesh, { frustumCulled: false, name: 'Far ground' });
  // The river's mirror leaves out this layer.
  mesh.layers.set(detailLayer);
  const edge = farGroundEdge(first, pitch, material);
  edge.mesh.layers.set(detailLayer);

  const standing = farBoxes(meta, boxes, [east0, north0], models, { veil: cells * pitch / 2, phone }), box = standing.geometry, boxMaterial = boxPaint(uniforms, windows);
  // The ridges past the end of what is drawn on the ground: the heights alone, no buildings and no shadows; the air pales them towards the sky.
  const ridgeGeometry = ringGeometry(), ridgeMaterial = ridgePaint(map, uniforms, han);
  ridgeGeometry.userData.spans = Object.assign(cellSpans(ridgeGeometry, 2400, landHeights), { beyond: true, squeezed: true });
  const ridge = new THREE.Mesh(ridgeGeometry, ridgeMaterial);
  Object.assign(ridge, { frustumCulled: false, name: 'Far ridges', visible: false });
  ridge.layers.set(detailLayer);

  const buildings = new THREE.Mesh(box, boxMaterial);
  Object.assign(buildings, { frustumCulled: false, name: 'Far buildings' });
  buildings.layers.set(detailLayer);
  // The boxes stand in scene metres; the grid moves under them.
  const group = new THREE.Group();
  group.add(mesh, buildings, ridge, edge.mesh);
  if (aerialGround) group.add(aerialGround);
  group.visible = false;

  return {
    mesh: group,
    flight: Boolean(aerialGround),
    /** Reach of the grid from where the camera looks. */
    reach: cells * pitch / 2,
    /** How far from the eye the farthest ridge is drawn, after it is drawn nearer along its sight line. */
    ridgeReach: squeezeFrom + 3000 * (1 - Math.exp(-(ridgeOuter - squeezeFrom) / 6000)),
    /** Drawn past `inner` metres of the aim and where a tile is not built yet (`cells`, whose north-west corner is at `corner`),
     * out to `outer` metres. On the ground it is drawn only while a tile near the camera is not built. The grid's nodes stay on the heights' nodes. */
    update(camera, target, { inner, outer = 1e9, cells, corner, size, shown, ridges = 0, battle = false }) {
      const flight = camera.userData.seoulFlight === true;
      const aerial = flight || (han && !boxes.local && camera.userData.mapAerial === true);
      uniforms.farFlight.value = flight;
      group.visible = shown || ridges > 0;
      mesh.visible = shown && !(flight && aerialGround);
      if (shown && !flight) edge.update(cells, corner, size);
      edge.mesh.visible = shown && !flight && edge.mesh.geometry.drawRange.count > 0;
      buildings.visible = shown;
      if (aerialGround) aerialGround.visible = shown && flight;
      ridge.visible = ridges > 0;
      if (!group.visible) return;
      const sx = first.x + Math.round((target.x - first.x) / pitch) * pitch;
      const sz = first.y + Math.round((target.z - first.y) / pitch) * pitch;
      if (ridges > 0) {
        ridge.position.set(sx, 0, sz);
        uniforms.farRidgeInner.value = ridges;
        uniforms.farAim.value.set(target.x, target.z);
      }
      // 휴대폰 전투는 먼 땅을 끈 동안에도 상자를 나눠 골라 둔다.
      if (!shown && !(battle && phone)) return;
      mesh.position.set(sx, 0, sz);
      if (mesh.visible) thin(sx, sz, cells, corner[0], corner[1], size, inner, outer);
      standing.follow(camera, target, { inner, outer, cells, corner, size, battle, flight, aerial });
      uniforms.farAim.value.set(target.x, target.z);
      uniforms.farInner.value = inner;
      uniforms.farOuter.value = outer;
      uniforms.farCells.value = cells;
      uniforms.farCellCorner.value.set(...corner);
      uniforms.farCellSize.value = size;
    },
    light(profile) {
      lightWater(water, profile, Boolean(han));
      uniforms.farGlow.value = profile.glow * 3.6;
      uniforms.farLift.value = profile.sky.lift ?? 0;
    },
    dispose() {
      for (const item of [geometry, edge.mesh.geometry, material, box, boxMaterial, ridgeGeometry, ridgeMaterial, field, map]) item.dispose();
      aerialGround?.geometry.dispose();
      picture.close?.();
    },
  };
}

// Enclose both ends of every parallel ray between the lowest ground and the
// highest possible local roof. Include a half-diagonal for buildings at the edge.
export function namsanViewRadius(camera, target) {
  if (!camera.isOrthographicCamera || !(camera.position.y > target.y)) return Infinity;
  const slope = Math.hypot(camera.position.x - target.x, camera.position.z - target.z) / (camera.position.y - target.y);
  const tall = Math.max(Math.abs(target.y + 8), Math.abs(420 - target.y));
  const along = camera.top / camera.zoom * Math.hypot(1, slope) + tall * slope;
  return Math.hypot(target.x, target.z) + Math.hypot(camera.right / camera.zoom, along) + 180;
}

// The ridge follows the nearest height node. Only use this data while it
// stays on the very same node and the view remains within the tower descent.
export function towerWindow(camera, target, origin, center) {
  if (!camera.isPerspectiveCamera || !center || Math.hypot(origin[0] + target.x - center[0], origin[1] - target.z - center[1]) > .1) return false;
  const dx = camera.position.x - target.x, dz = camera.position.z - target.z;
  const yaw = Math.atan2(dx, dz);
  return yaw >= -.51 && yaw <= .70 && camera.position.y >= towerMinEye(yaw) &&
    Math.hypot(dx, dz) <= 1550 && target.y >= 370 && target.y <= 380 &&
    Math.tan(camera.fov * Math.PI / 360) * camera.aspect / camera.zoom <= .37;
}

export function towerMinEye(yaw) {
  return 400 + Math.max(0, yaw + .43) * 900;
}

// Bilinear samples at the vertex and one pitch to either side for the normal.
// Keep the whole central square for the temporary ground mesh and its boxes.
export function towerNodes(meta, center, geometry) {
  const { pitch, size } = meta.heights;
  const col = Math.round((center[0] - meta.west) / pitch - .5);
  const row = Math.round((meta.north - center[1]) / pitch - .5);
  const mask = new Uint8Array(size * size);
  const clamp = i => Math.max(0, Math.min(size - 1, i));
  const keep = (x, z) => { mask[clamp(x) + size * clamp(z)] = 1; };
  const reach = Math.ceil(1600 / pitch) + 4;
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) keep(col + i, row + j);
  const vertices = geometry.attributes.position.array;
  for (let i = 0; i < vertices.length; i += 3) {
    const u = col + vertices[i] / pitch, v = row + vertices[i + 2] / pitch;
    // A vertex on a cell boundary can round either way in the GPU.
    const x = Math.floor(u - .001), z = Math.floor(v - .001);
    const right = Math.floor(u + .001) + 1, bottom = Math.floor(v + .001) + 1;
    for (let a = x - 1; a <= right + 1; a++) for (let b = z - 1; b <= bottom + 1; b++) {
      if ((a >= x && a <= right) || (b >= z && b <= bottom)) keep(a, b);
    }
  }
  return { col, row, mask };
}
