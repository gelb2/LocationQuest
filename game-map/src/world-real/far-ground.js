// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { fetchChecked, fetchLayer, readJson } from '../mapped/load-scene.js';
import { detailLayer } from './detail-range.js';
import { hanMask } from './far-han.js';
import { waterAerial, waterSky, waterWaves } from './water-shader.js';
import { lightWater } from './water.js';
import { farGroundEdge } from './far-ground-edge.js';
import { groundSquares, nearTiles, tileLeft } from './far-ground-grid.js';
import { dropOnUpload } from '../webgl-resources.js';
import { packedPicture } from './packed-picture.js';
import { tier, touch } from './picture-size.js';

// One grid of cells × cells nodes, a node on every height of the city's grid, moved with where the camera looks.
const cells = 96, sink = 1.5;
// Boxes stand within this many metres of the aim; a new set is picked when the aim moves a step.
const boxReach = 2600, boxStep = 240;
// 전투에서 한 프레임에 살펴보는 상자와 적는 상자의 수. 휴대폰 전투가 한 번에 고르는 상자가 들어갈 자리.
const boxesSeen = 1500, boxesWritten = 800, battleRoom = 16384;
// 이 거리(m) 안의 지은 조각만 상자를 뺀다. 조각은 560m 밖에서 내려간다.
const leaveOut = 440, leanStep = 100;
// 땅에서 보는 탐색은 이만큼 갈 때마다 상자를 다시 고른다. 간격이 짧을수록 그리는 끝 밖의 상자를 덜 보낸다.
const groundStep = 60;
/** 그림에 칠한 물색. 도구의 WATER 와 같다. */
export const paintedWater = '#0a3245';
/** 선형 색에서 (파랑 − 빨강) ÷ 세 색의 합이 앞 값이면 땅, 뒤 값이면 물이다. 휴대폰 그림은 한 화소가 37.5m 라 물가의 색이 섞인다. */
const wetBlue = [.08, .30];
/** 선형 색의 화소가 물인 정도(0~1). 셰이더의 farWet 과 같은 식이다. */
export const wetness = ({ r, g, b }) => THREE.MathUtils.smoothstep((b - r) / (r + g + b + 1e-4), ...wetBlue);
/** 첫 화면의 비행에서 먼 건물 상자를 그리는 거리(m). */
const flightBoxes = 15500;
// The ridges seen from the ground past the end of what is drawn: a ring of `ridgeRings` × `ridgeTurns` cells out to `ridgeOuter` metres.
// Past `squeezeFrom` metres a vertex is drawn nearer along its own sight line, so it stays where it is on the screen inside the camera's far plane.
export const ridgeRings = 40, ridgeTurns = 192, ridgeOuter = 20000, squeezeFrom = 6000;

/** The city and 4 km around it at 75 m, as tools/geography/build_far_ground.py made it: heights, one picture and a box for each building.
 * `origin` is the EPSG:5186 easting and northing of the scene's origin. */
export async function loadFarGround(base, origin, { aim, overhead, overviewRadius, towerCamera, signal, anisotropy = 4, detail, windows, han, models, flight, compress, fetcher = fetchAgain } = {}) {
  const meta = readJson(await fetchChecked(base + 'far/ground.json', fetcher, signal, 10_000));
  const { size, pitch } = meta.heights;
  if (meta.schemaVersion !== 1 || meta.projection !== 'EPSG:5186' || !(size > 2) || !(pitch > 0) || !Number.isInteger(meta.boxes?.count)) throw new Error('먼 땅 자료의 형식이 다릅니다.');
  const local = aim && meta.districts && (meta.districts.groups.find(group => insideGroup(group, origin, aim, 300))
    ?? districtAt(meta.districts.grid, origin, aim));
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

/** 건물 상자를 고르는 거리. 땅에서는 다시 고르기 전에 가는 거리(탐색 60m, 휴대폰 전투 100m)에 20m를 더한 만큼 그리는 끝보다 멀리 고른다.
 * 그리는 끝은 매 프레임 조금씩 바뀐다. 50m 단위로 올려 그때마다 다시 고르지 않는다. */
export function boxPick({ outer, battle, touch }) {
  if (battle) return touch ? Math.min(1850, Math.ceil((outer + leanStep + 20) / 50) * 50) : 1850;
  return outer >= 1e9 ? outer : Math.min(1850, Math.ceil((outer + groundStep + 20) / 50) * 50);
}

/** The boxes' planes as boxes-<hash>.bin holds them. */
export function readBoxes(bytes, count, local = false, positionDelta = false) {
  const at = new Uint8Array(bytes).buffer;
  if (positionDelta) new Uint16Array(at, 0, count * 2).set(restoreHeights(bytes.subarray(0, count * 4)));
  return { count, local, x: new Uint16Array(at, 0, count), z: new Uint16Array(at, count * 2, count), width: new Uint8Array(at, count * 4, count),
    depth: new Uint8Array(at, count * 5, count), turn: new Uint8Array(at, count * 6, count), height: new Uint8Array(at, count * 7, count), roof: new Uint8Array(at, count * 8, count) };
}

// Wall and roof tones of far buildings, as the tiles' facades and roofs read from above.
const walls = ['#d9d6cf', '#cfc9bd', '#e4e2dc', '#bfc3c4', '#d3c7b4'].map(hex => new THREE.Color(hex));
const roofs = ['#c6c4bd', '#c6c4bd', '#b9b8b2', '#7fa38b', '#7b98ab'].map(hex => new THREE.Color(hex)), pitched = new THREE.Color('#8b6d5c');

// Which of the 5 × 5 tiles around the tile under the aim are built: one bit for each, row by row from the north-west.
export const builtAt = `
  uniform int farCells;
  uniform vec2 farCellCorner;
  uniform float farCellSize;
  bool farBuilt(vec2 at) {
    ivec2 cell = ivec2(floor((at - farCellCorner) / farCellSize));
    if (any(lessThan(cell, ivec2(0))) || any(greaterThan(cell, ivec2(4)))) return false;
    return ((farCells >> (cell.y * 5 + cell.x)) & 1) == 1;
  }`;

const heightAt = `
  uniform highp sampler2D farHeights;
  uniform vec2 farFirst;
  uniform float farPitch, farSize;
  float farHeight(ivec2 node) { return texelFetch(farHeights, clamp(node, ivec2(0), ivec2(int(farSize) - 1)), 0).r; }
  float farGround(vec2 at) {
    vec2 grid = (at - farFirst) / farPitch, part = fract(grid);
    ivec2 node = ivec2(floor(grid));
    return mix(mix(farHeight(node), farHeight(node + ivec2(1, 0)), part.x), mix(farHeight(node + ivec2(0, 1)), farHeight(node + ivec2(1, 1)), part.x), part.y);
  }`;

export function makeFarGround(meta, heights, picture, boxes, [east0, north0], { anisotropy = 4, detail, windows, crop, han, models, terrain, flight, phone = touch } = {}) {
  const { pitch } = meta.heights, size = terrain?.side ?? meta.heights.size;
  const field = new THREE.DataTexture(heights, size, size, THREE.RedFormat, THREE.FloatType);
  field.needsUpdate = true;
  // The page keeps no copy of the heights and the picture once the GPU has them.
  dropOnUpload(field);
  let map;
  if (picture.mipmaps) {
    map = dropOnUpload(new THREE.CompressedTexture(picture.mipmaps, picture.width, picture.height, THREE.RGBA_ASTC_4x4_Format));
    Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter });
    // 블록은 텍스처만 갖는다.
    picture.mipmaps = null;
  } else map = dropOnUpload(new THREE.Texture(picture));
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy, needsUpdate: true });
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
  };
  // 그림의 물이 가까운 물과 함께 바뀌도록 같은 빛을 받는다.
  const water = { color: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, skyTop: { value: new THREE.Color() },
    skyLow: { value: new THREE.Color() }, fogColor: { value: new THREE.Color() }, waterDusk: { value: 0 }, softDusk: { value: false } };
  const material = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
  material.customProgramCacheKey = () => han ? 'far-ground-han' : 'far-ground';
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { farWater: water.color, farSun: water.sun, farSunColor: water.sunColor,
      farSkyTop: water.skyTop, farSkyLow: water.skyLow, farDusk: water.waterDusk, farSoftDusk: water.softDusk });
    shader.vertexShader = `
      ${heightAt}
      uniform vec2 farCorner;
      uniform float farSpan;
      uniform bool farFlight;
      varying vec2 farWorld;
      varying float farRegion; // -1 at the exposed edge, 0 on the terrain, 1 outside the height grid
      // At a clipped edge the height is on one triangle of the ground mesh.
      float edgeHeight(vec2 grid) {
        ivec2 node = ivec2(floor(grid));
        vec2 part = fract(grid);
        int stepTo = 1;
        if (part.x + part.y > 1.) {
          node += ivec2(1);
          part = 1. - part;
          stepTo = -1;
        }
        return (1. - part.x - part.y) * farHeight(node)
          + part.x * farHeight(node + ivec2(stepTo, 0)) + part.y * farHeight(node + ivec2(0, stepTo));
      }
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      farWorld = (modelMatrix * vec4(position, 1.)).xz;
      vec2 farGrid = (farWorld - farFirst) / farPitch;
      ivec2 farNode = ivec2(round(farGrid));
      // Only the vertical edges have horizontal normals. Shade them like the ground at the top.
      bool skirt = normal.y == 0.;
      farRegion = any(lessThan(farGrid, vec2(0.))) || any(greaterThan(farGrid, vec2(farSize - 1.))) ? 1. : (skirt ? -1. : 0.);
      float farHere = skirt ? edgeHeight(farGrid) + position.y : farHeight(farNode);
      vec2 edge = min(farGrid, farSize - 1. - farGrid);
      if (farFlight) farHere *= smoothstep(0., 20., min(edge.x, edge.y));
      vec3 objectNormal = normalize(vec3(farHeight(farNode - ivec2(1, 0)) - farHeight(farNode + ivec2(1, 0)), 2. * farPitch,
        farHeight(farNode - ivec2(0, 1)) - farHeight(farNode + ivec2(0, 1))));
      vMapUv = (farWorld - farCorner) / farSpan;
    `).replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x, farHere - ${sink.toFixed(1)}, position.z);`);
    shader.fragmentShader = `
      ${builtAt}
      ${han ? hanMask : ''}
      uniform vec2 farAim;
      uniform float farInner, farOuter;
      uniform bool farFlight;
      uniform float farLift;
      uniform sampler2D farDetail;
      uniform vec3 farWater, farSun, farSunColor, farSkyTop, farSkyLow;
      uniform float farDusk;
      uniform bool farSoftDusk;
      varying vec2 farWorld;
      varying float farRegion;
      ${waterSky}
      ${waterWaves}
      ${waterAerial}
    ` + shader.fragmentShader.replace('void main() {', `void main() {
      // A built tile draws its own ground as far as the tiles are drawn; the far ground fills the rest, and the tiles not built yet.
      float farAway = distance(farWorld, farAim);
      if (farRegion > .5 || farAway > farOuter) discard;
      // A skirt is exactly on the shared line. Its geometry already follows the tile mask.
      if (farRegion < -.5 ? farAway >= farInner : farAway < farInner && farBuilt(farWorld)) discard;
      ${han ? 'if (hanDepth(hanUv(farWorld)) >= .5) discard;' : ''}`).replace('#include <map_fragment>', `#include <map_fragment>
      float farWet = farFlight ? 0. : smoothstep(${wetBlue[0]}, ${wetBlue[1]}, (diffuseColor.b - diffuseColor.r) / (diffuseColor.r + diffuseColor.g + diffuseColor.b + 1e-4));
      // What is left of a mixed pixel is its land, without the dark paint of the water.
      if (farWet > 0.) diffuseColor.rgb = max(diffuseColor.rgb - farWet * vec3(${new THREE.Color(paintedWater).toArray().map(v => v.toFixed(5)).join(', ')}), 0.) / max(1. - farWet, .15);
      // The picture's pixels are 18.75 m; the ground's own grain breaks them up.
      // The picture is drawn as the tiles' ground reads from above; their own shading of plots and joints takes this much off it.
      ${han ? `float green = smoothstep(.015, .11, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
      float gray = dot(diffuseColor.rgb, vec3(.28, .64, .08));
      diffuseColor.rgb = mix(diffuseColor.rgb, gray * vec3(.97, 1., .87), green * .33) * mix(.90, .76, green);` : ''}
      diffuseColor.rgb *= .62 * (.84 + .32 * texture2D(farDetail, farWorld / 47.).g) * (.90 + .20 * texture2D(farDetail, farWorld / 13.).r);
      if (farFlight) diffuseColor.rgb += farLift * vec3(.040, .047, .034);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (farFlight) totalEmissiveRadiance += diffuseColor.rgb * .33 * farLift;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      // Water is not lit as ground. It takes the colour the tiles' water has at this hour.
      if (farWet > 0.) {
        vec3 farView = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : (vec4(vViewPosition, 0.) * viewMatrix).xyz;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialSurface(farWorld, normalize(farView), farWater, farSun, farSunColor, farSkyTop, farSkyLow, farDusk, 0., 1., farSoftDusk, vec2(0.)), farWet);
      }`);
  };
  const extent = (size - 1) * pitch, aerialSegments = Math.ceil(size / 2), aerialPitch = extent / aerialSegments;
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

  // A box for each building past the tiles: top and four sides, one draw for all of them.
  const shape = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), kept = [0, 1, 2, 4, 5];
  const box = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal']) box.setAttribute(name, shape.attributes[name]);
  box.setIndex(kept.flatMap(group => [...shape.index.array.slice(group * 6, group * 6 + 6)]));
  shape.dispose();
  const { west: boxWest = meta.west, north: boxNorth = meta.north, span: boxSpan = meta.span } = meta.boxes;
  const step = boxSpan / 65535, boxX = boxWest - east0, boxZ = north0 - boxNorth;
  const placed = new THREE.Vector2(Infinity, Infinity), seenFrom = new THREE.Vector2(Infinity, Infinity);
  const bearing = new THREE.Vector3(), seenAlong = new THREE.Vector3();
  const view = new THREE.Frustum(), viewMatrix = new THREE.Matrix4(), district = new THREE.Box3();
  let room = 0, pickedFor = {};
  function grow(need) {
    if (room) box.dispose();
    room = Math.max(4096, 2 ** Math.ceil(Math.log2(need)));
    for (const [name, width] of [['farBox', 4], ['farSide', 2], ['farWall', 3], ['farRoof', 3]]) {
      box.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * width), width).setUsage(THREE.DynamicDrawUsage));
    }
  }
  // The city is bucketed once. The flight reads only the districts along the view, with room to move between picks.
  const bucket = 480, across = Math.ceil(boxSpan / bucket), buckets = Array.from({ length: across * across }, () => []);
  for (let i = 0; i < boxes.count; i++) {
    const x = boxes.x[i] * step, z = boxes.z[i] * step;
    if (models?.some(([, mx, mz, radius]) => (x + boxX - mx) ** 2 + (z + boxZ - mz) ** 2 < radius * radius)) continue;
    buckets[Math.min(across - 1, Math.floor(z / bucket)) * across + Math.min(across - 1, Math.floor(x / bucket))].push(i);
  }
  const found = [];
  // 하늘에서 보는 탐색은 격자의 끝에서 안개가 다 덮는다. 다시 고르기 전에 움직이는 거리와 건물의 반을 더한 곳까지만 고른다.
  const veiled = cells * pitch / 2 + boxStep + 100;
  function pick(camera, target, inner, outer, cells, cx, cz, size, aerial, flight) {
    job.on = false;
    placed.set(target.x, target.z);
    const eye = aerial ? camera.position : target;
    seenFrom.set(eye.x, eye.z);
    seenAlong.copy(bearing);
    const reach = Math.min(!aerial ? boxReach : flight ? flightBoxes : veiled + Math.hypot(eye.x - target.x, eye.z - target.z), outer), limit = reach ** 2;
    const seen = aerial && !flight ? veiled ** 2 : Infinity;
    if (aerial) view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    found.length = 0;
    const bounds = start => Math.max(0, Math.min(across - 1, Math.floor(start / bucket)));
    const c0 = bounds(eye.x - boxX - reach), c1 = bounds(eye.x - boxX + reach);
    const r0 = bounds(eye.z - boxZ - reach), r1 = bounds(eye.z - boxZ + reach);
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const list = buckets[row * across + col];
      if (!list.length) continue;
      const x0 = boxX + col * bucket, z0 = boxZ + row * bucket;
      let stride = 1, keepTall = 0;
      if (aerial) {
        const pad = 1200;
        district.min.set(x0 - pad, -12, z0 - pad);
        district.max.set(x0 + bucket + pad, 920, z0 + bucket + pad);
        if (!view.intersectsBox(district)) continue;
        const x = x0 + bucket / 2, z = z0 + bucket / 2;
        const distance = Math.min(Math.hypot(x - eye.x, z - eye.z), Math.hypot(x - target.x, z - target.z));
        stride = distance < 1600 ? 1 : distance < 3200 ? 2 : distance < 5500 ? 5 : distance < 8500 ? 12 : 24;
        keepTall = distance < 4400 ? 48 : distance < 8500 ? 90 : 150;
      }
      for (const i of list) {
        if (i % stride !== 0 && boxes.height[i] < keepTall) continue;
        const x = boxX + boxes.x[i] * step, z = boxZ + boxes.z[i] * step;
        const near = (x - target.x) ** 2 + (z - target.z) ** 2;
        if (near >= seen || (aerial ? (x - eye.x) ** 2 + (z - eye.z) ** 2 : near) >= limit) continue;
        const column = Math.floor((x - cx) / size), line = Math.floor((z - cz) / size);
        if (near < inner ** 2 && column >= 0 && column < 5 && line >= 0 && line < 5 && cells >> (line * 5 + column) & 1) continue;
        found.push(i);
      }
    }
    if (found.length > room) grow(found.length);
    write(0, found.length);
    send();
  }
  function write(from, to) {
    const { farBox, farSide, farWall, farRoof } = box.attributes, own = farBox.array, side = farSide.array;
    for (let at = from; at < to; at++) {
      const i = found[at];
      own[at * 4] = boxX + boxes.x[i] * step;
      own[at * 4 + 1] = boxZ + boxes.z[i] * step;
      own[at * 4 + 2] = boxes.turn[i] * Math.PI / 256;
      own[at * 4 + 3] = boxes.height[i] / 2;
      side[at * 2] = boxes.width[i] / 2;
      side[at * 2 + 1] = boxes.depth[i] / 2;
      const tone = boxes.local ? boxes.roof[i] >> 1 : i;
      walls[tone % walls.length].toArray(farWall.array, at * 3);
      ((boxes.local ? boxes.roof[i] & 1 : boxes.roof[i]) ? pitched : roofs[(tone * 7) % roofs.length]).toArray(farRoof.array, at * 3);
    }
  }
  function send() {
    for (const name in box.attributes) {
      const attribute = box.attributes[name];
      if (!attribute.isInstancedBufferAttribute) continue;
      attribute.clearUpdateRanges();
      if (found.length) attribute.addUpdateRange(0, found.length * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    box.instanceCount = found.length;
  }
  // 전투 중에 다시 고르는 상자. 한 프레임에 정한 수만 보고 적는다. 다 적을 때까지 GPU 는 앞 목록을 그린다.
  const job = { on: false, x: 0, z: 0, limit: 0, cells: 0, west: 0, north: 0, size: 0, c0: 0, c1: 0, r1: 0, row: 0, col: 0, item: 0, written: 0 };
  const bucketAt = metres => Math.max(0, Math.min(across - 1, Math.floor(metres / bucket)));
  function begin(target, reach, mask, west, north, size) {
    placed.set(target.x, target.z);
    found.length = 0;
    const c0 = bucketAt(target.x - boxX - reach), row = bucketAt(target.z - boxZ - reach);
    Object.assign(job, { on: true, x: target.x, z: target.z, limit: reach ** 2, cells: mask, west, north, size,
      c0, c1: bucketAt(target.x - boxX + reach), r1: bucketAt(target.z - boxZ + reach), row, col: c0, item: 0, written: 0 });
  }
  function advance() {
    let left = boxesSeen;
    while (left > 0 && job.row <= job.r1) {
      const list = buckets[job.row * across + job.col];
      for (; left > 0 && job.item < list.length; left--) {
        const i = list[job.item++], x = boxX + boxes.x[i] * step, z = boxZ + boxes.z[i] * step;
        if ((x - job.x) ** 2 + (z - job.z) ** 2 >= job.limit) continue;
        const column = Math.floor((x - job.west) / job.size), line = Math.floor((z - job.north) / job.size);
        if (column >= 0 && column < 5 && line >= 0 && line < 5 && job.cells >> (line * 5 + column) & 1) continue;
        found.push(i);
      }
      if (job.item < list.length) return;
      job.item = 0;
      if (++job.col > job.c1) { job.col = job.c0; job.row++; }
    }
    if (job.row <= job.r1) return;
    if (found.length > room) {
      // 새 버퍼에는 앞 목록이 없으므로 한 번에 적는다.
      grow(found.length);
      write(0, found.length);
      job.on = false;
      send();
    } else if (left === boxesSeen || !found.length) {
      const to = Math.min(found.length, job.written + boxesWritten);
      write(job.written, to);
      job.written = to;
      if (to === found.length) { job.on = false; send(); }
    }
  }
  grow(phone ? battleRoom : 4096);
  box.instanceCount = 0;
  const boxMaterial = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 });
  boxMaterial.customProgramCacheKey = () => windows ? 'far-boxes-windows' : 'far-boxes';
  boxMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      ${heightAt}
      ${builtAt}
      uniform vec2 farAim;
      uniform float farInner, farOuter;
      attribute vec4 farBox;
      attribute vec2 farSide;
      attribute vec3 farWall, farRoof;
      varying vec3 farTint;
      ${windows ? 'varying vec2 farPane; varying float farWallFace;' : ''}
    ` + shader.vertexShader.replace('void main() {', `void main() {
      // The box stays in the instance list while a tile takes its place.
      float away = distance(farBox.xy, farAim);
      if (away > farOuter || (away < farInner && farBuilt(farBox.xy))) {
        gl_Position = vec4(0., 0., 2., 1.);
        return;
      }`).replace('#include <beginnormal_vertex>', `
      // The rectangle's width runs at farBox.z from east towards north; the scene's z runs south.
      vec3 farAlong = vec3(cos(farBox.z), 0., -sin(farBox.z)), farAcross = vec3(sin(farBox.z), 0., cos(farBox.z));
      vec3 objectNormal = normal.x * farAlong + normal.y * vec3(0., 1., 0.) + normal.z * farAcross;
      // Walls without their windows read lighter than the tiles' facades, so they are toned down.
      farTint = normal.y > .5 ? farRoof * .85 : farWall * (.60 + .12 * fract(farBox.x * .137 + farBox.y * .071));
      ${windows ? `farWallFace = 1. - normal.y;
      farPane = vec2((normal.x > .5 || normal.x < -.5 ? position.z * farSide.y : position.x * farSide.x) / 12.
        + fract(farBox.x), position.y * farBox.w / 9.6 + fract(farBox.y));` : ''}
    `).replace('#include <begin_vertex>', `
      float foot = farGround(farBox.xy) - 2.;
      vec3 transformed = vec3(farBox.x, foot, farBox.y) + position.x * farSide.x * farAlong + position.z * farSide.y * farAcross
        + vec3(0., position.y * (farBox.w + 2.), 0.);
    `);
    shader.fragmentShader = 'varying vec3 farTint;\n' + shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= farTint;');
    if (windows) shader.fragmentShader = `
      varying vec2 farPane;
      varying float farWallFace;
      uniform float farGlow;
      uniform sampler2D farWindows;
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      if (farWallFace > .5 && farGlow > 0.) totalEmissiveRadiance += texture2D(farWindows, farPane).rgb * farGlow;
    `);
  };
  // The ridges past the end of what is drawn on the ground: the heights alone, no buildings and no shadows; the air pales them towards the sky.
  const ridgeGeometry = ringGeometry();
  const ridgeMaterial = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
  ridgeMaterial.customProgramCacheKey = () => han ? 'far-ridge-han' : 'far-ridge';
  ridgeMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      ${heightAt}
      uniform vec2 farCorner;
      uniform float farSpan;
      uniform bool farFlight;
      varying vec2 farWorld;
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      farWorld = (modelMatrix * vec4(position, 1.)).xz;
      vec2 farGrid = (farWorld - farFirst) / farPitch;
      // Within 1.5 km of the data's edge the ground sinks to the plain, so the ring ends below the horizon in the haze.
      float farEdge = smoothstep(0., 20., min(min(farGrid.x, farGrid.y), min(farSize - 1. - farGrid.x, farSize - 1. - farGrid.y)));
      float farHere = farGround(farWorld) * farEdge;
      vec3 objectNormal = normalize(vec3(farGround(farWorld - vec2(farPitch, 0.)) - farGround(farWorld + vec2(farPitch, 0.)), 2. * farPitch,
        farGround(farWorld - vec2(0., farPitch)) - farGround(farWorld + vec2(0., farPitch))));
      vMapUv = (farWorld - farCorner) / farSpan;
    `).replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x, farHere - ${sink.toFixed(1)} - (farFlight ? 5. : 0.), position.z);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      {
        float farLength = length(mvPosition.xyz);
        if (!farFlight && farLength > ${squeezeFrom.toFixed(1)}) {
          mvPosition.xyz *= (${squeezeFrom.toFixed(1)} + 3000. * (1. - exp(-(farLength - ${squeezeFrom.toFixed(1)}) / 6000.))) / farLength;
          gl_Position = projectionMatrix * mvPosition;
        }
      }`);
    shader.fragmentShader = `
      uniform vec2 farAim;
      uniform float farRidgeInner;
      uniform bool farFlight;
      ${han ? hanMask : ''}
      varying vec2 farWorld;
    ` + shader.fragmentShader.replace('void main() {', `void main() {
      // The tiles draw their own ground to the end of what is drawn.
      vec2 away = abs(farWorld - farAim);
      if ((farFlight ? max(away.x, away.y) + 80. : length(away)) < farRidgeInner) discard;
      ${han ? 'if (farFlight && hanDepth(hanUv(farWorld)) >= .5) discard;' : ''}`).replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= .62;`);
  };
  uniforms.farRidgeInner = { value: 800 };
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
      if (aerial) camera.getWorldDirection(bearing);
      const moved = aerial && (Math.hypot(camera.position.x - seenFrom.x, camera.position.z - seenFrom.y) > boxStep ||
        bearing.dot(seenAlong) < .9988);
      // A changing tile mask already takes effect in the shader. Keep a wider set of distant boxes
      // around the tank so the same boxes stay ready while tiles join or the tank crosses the edge.
      // A phone draws these boxes for the whole battle, so it leaves out the ones inside the nearest standing tiles.
      // Those tiles draw to the end of the view themselves.
      const shaderMask = battle || flight, lean = battle && phone && !flight;
      const near = lean ? Infinity : shaderMask ? -1 : inner, reach = boxPick({ outer, battle, touch: phone });
      const mask = lean ? nearTiles(cells, corner, size, target, leaveOut) : shaderMask ? 0 : cells;
      const changed = lean ? tileLeft(pickedFor, cells, corner, size) : !flight && pickedFor.cells !== mask;
      const shifted = !shaderMask && (pickedFor.x !== corner[0] || pickedFor.z !== corner[1]);
      const stepped = Math.hypot(target.x - placed.x, target.z - placed.y);
      const fresh = moved || shifted || changed || pickedFor.inner !== near || pickedFor.outer !== reach || pickedFor.size !== size ||
        pickedFor.aerial !== aerial || pickedFor.flying !== flight || stepped > (battle || outer >= 1e9 ? boxStep : groundStep);
      if (fresh || lean && !job.on && stepped > leanStep) {
        Object.assign(pickedFor, { inner: near, outer: reach, cells: mask, x: corner[0], z: corner[1], size, aerial, flying: flight });
        if (fresh) pick(camera, target, near, reach, mask, corner[0], corner[1], size, aerial, flight);
        else begin(target, reach, mask, corner[0], corner[1], size);
      }
      if (job.on) advance();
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

/** A flat ring around the origin from 0 to ridgeOuter metres, its rings spaced wider with distance. */
export function ringGeometry() {
  const radii = [0, ...Array.from({ length: ridgeRings }, (_, i) => 300 * (ridgeOuter / 300) ** (i / (ridgeRings - 1)))];
  const position = [], index = [];
  for (const r of radii) for (let t = 0; t < ridgeTurns; t++) {
    const a = t / ridgeTurns * Math.PI * 2;
    position.push(Math.cos(a) * r, 0, Math.sin(a) * r);
  }
  for (let ring = 0; ring < radii.length - 1; ring++) for (let t = 0; t < ridgeTurns; t++) {
    const a = ring * ridgeTurns + t, b = ring * ridgeTurns + (t + 1) % ridgeTurns, c = a + ridgeTurns, d = b + ridgeTurns;
    index.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(position.length / 3 * 2).fill(0), 2));
  geometry.setIndex(index);
  return geometry;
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
