// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { fetchChecked, fetchLayer, readJson } from '../mapped/load-scene.js';
import { drawRules, hold } from '../shared/draw-rules.js';
import { detailLayer, highAbove } from './detail-range.js';
import { farGroundEdge } from './far-ground-edge.js';
import { dropOnUpload } from '../webgl-resources.js';
import { packedPicture } from './packed-picture.js';
import { packsLetters } from '../pictures/pack.js';
import { tier, touch } from './picture-size.js';
import { lightWater } from './water.js';
import { boxMarks, boxTones, farBoxes, plainTone } from './far-boxes.js';
import { boxPaint } from './far-box-paint.js';
import { unpackBoxes } from './far-box-file.js';
import { groundSquares, heightLots, squareSpans } from './far-ground-grid.js';
import { farGroundRoads } from './far-ground-roads.js';
import { farRidges, ridgeReach } from './far-ridges.js';
import { groundPaint, sink } from './far-shaders.js';
import { groundLap, standRing } from './stand-ring.js';
import { wallCards } from './wall-cards.js';

export { boxPick } from './far-boxes.js';
export { builtAt, paintedWater, wetness } from './far-shaders.js';

// The heights come from a texture in the shader, so the grid's sphere holds the city's highest ground (m).
const tallest = 1000;

/** 먼 땅의 고도, 그림, 상자 파일. 압축본은 fetchLayer 가 .gz 를 붙여 부른다. */
const groundFiles = ({ heights, picture, boxes }) => [
  { file: heights.packed ?? heights.file, packed: Boolean(heights.packed) }, { file: picture[tier] ?? picture.file }, { file: boxes.file, packed: boxes.packed },
];

/** 지도가 여는 먼 땅의 파일. 투입을 기다리는 2D 지도가 받아 둔다. */
export async function farFiles(base, { signal, fetcher = fetchAgain } = {}) {
  const meta = readJson(await fetchChecked(base + 'far/ground.json', fetcher, signal, 10_000));
  return [...groundFiles(meta).map(({ file, packed }) => packed ? file + '.gz' : file), 'han.json', packsLetters() ? 'han.r11.gz' : 'han.webp'].map(file => base + 'far/' + file);
}

/** The city and 4 km around it at 75 m, as tools/geography/build_far_ground.py made it: heights, one picture and a box for each building.
 * `origin` is the EPSG:5186 easting and northing of the scene's origin. `cards` 는 벽의 임포스터가 읽는 창 그림이고, 창 그림이 없는 지도는 상자의 것을 작게 따로 굽는다. */
export async function loadFarGround(base, origin, { signal, anisotropy = 4, renderer, layers, detail, cards, han, models, compress, fetcher = fetchAgain } = {}) {
  const meta = readJson(await fetchChecked(base + 'far/ground.json', fetcher, signal, 10_000));
  const { size, pitch } = meta.heights;
  if (meta.schemaVersion !== 1 || meta.projection !== 'EPSG:5186' || !(size > 2) || !(pitch > 0) || !Number.isInteger(meta.boxes?.count)) throw new Error('먼 땅 자료의 형식이 다릅니다.');
  const length = 2 * size * size, [heightFile, pictureFile, boxFile] = groundFiles(meta);
  const read = ({ file, packed }, length) => (packed ? fetchLayer : fetchChecked)(base + 'far/' + file, fetcher, signal, length);
  const [bytes, image, boxBytes, river, landmarks] = await Promise.all([
    read(heightFile, length), read(pictureFile, 8_000_000), read(boxFile, meta.boxes.count * 9), han, models,
  ]);
  if (bytes.byteLength !== length || boxBytes.byteLength !== meta.boxes.count * 9) throw new Error('먼 땅 자료의 크기가 다릅니다.');
  const heights = Float32Array.from(heightFile.packed ? restoreHeights(bytes) : new Uint16Array(bytes.slice().buffer), value => value / 10);
  // 터치 기기의 먼 땅 그림은 작업 스레드가 ASTC 4×4 로 담는다.
  const picture = compress ? await packedPicture(image, signal) : await createImageBitmap(new Blob([image], { type: 'image/webp' }));
  return makeFarGround(meta, heights, picture, meta.boxes.walls ? unpackBoxes(boxBytes, meta.boxes) : readBoxes(boxBytes, meta.boxes.count), origin, { anisotropy, renderer, layers, detail, cards, han: river, models: landmarks?.models });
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

/** 광주시의 상자 파일. 건물의 색이 없어 정해 둔 색을 차례로 돌려 쓴다. 서울의 파일은 far-box-file.js 가 읽는다. */
export function readBoxes(bytes, count) {
  const at = new Uint8Array(bytes).buffer;
  return { count, x: new Uint16Array(at, 0, count), z: new Uint16Array(at, count * 2, count), width: new Uint8Array(at, count * 4, count),
    depth: new Uint8Array(at, count * 5, count), turn: new Uint8Array(at, count * 6, count), height: new Uint8Array(at, count * 7, count),
    tone: new Uint8Array(at, count * 8, count).map((pitched, i) => plainTone(i, pitched)), tall: new Map() };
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

/** 높이 자료에서 (x, z)의 땅 높이를 읽는 함수. 상자를 다 놓으면 자료와 함께 놓는다. */
const landAt = (heights, size, pitch, first) => {
  const node = (x, z) => heights[Math.max(0, Math.min(size - 1, z)) * size + Math.max(0, Math.min(size - 1, x))];
  return (x, z) => {
    const u = (x - first.x) / pitch, v = (z - first.y) / pitch, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b;
    return (node(a, b) * (1 - s) + node(a + 1, b) * s) * (1 - t) + (node(a, b + 1) * (1 - s) + node(a + 1, b + 1) * s) * t;
  };
};

export function makeFarGround(meta, heights, picture, boxes, [east0, north0], { anisotropy = 4, renderer, layers, detail, cards, han, models } = {}) {
  const { pitch, size } = meta.heights, lots = heightLots(heights, size);
  // One grid of cells × cells nodes, a node on every height of the city's grid, moved with where the camera looks.
  const cells = 2 * Math.round(drawRules().reach.farAbove / pitch);
  // 능선의 윤곽을 구하는 스레드가 쓰는 높이(0.1m). 그림에 올린 높이는 올린 뒤 비운다.
  const tenths = Uint16Array.from(heights, value => Math.round(value * 10));
  // Scene x and z of the first height and of the picture's north-west corner.
  const first = new THREE.Vector2(meta.west - east0 + pitch / 2, north0 - meta.north + pitch / 2), land = landAt(heights, size, pitch, first);
  const { field, map } = groundTextures(heights, size, picture, anisotropy);
  const corner = new THREE.Vector2(meta.west - east0, north0 - meta.north);
  const uniforms = {
    farHeights: { value: field }, farFirst: { value: first }, farCorner: { value: corner }, farSpan: { value: meta.span },
    farPitch: { value: pitch }, farSize: { value: size }, farAim: { value: new THREE.Vector2() }, farInner: { value: 800 }, farOuter: { value: 1e9 }, farDetail: { value: detail },
    farCells: { value: 0 }, farCellCorner: { value: new THREE.Vector2() }, farCellSize: { value: 960 },
    ...boxTones(meta.boxes), farBoxAt: { value: new THREE.Vector3() },
    farGlow: { value: 0 },
    farLift: { value: 0 },
    ...han?.uniforms,
  };
  // 그림의 물이 가까운 물과 함께 바뀌도록 같은 빛을 받는다.
  const water = { color: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, skyTop: { value: new THREE.Color() },
    skyLow: { value: new THREE.Color() }, fogColor: { value: new THREE.Color() }, waterDusk: { value: 0 }, softDusk: { value: false } };
  const roads = farGroundRoads({ renderer, layers, anisotropy }), material = groundPaint(map, uniforms, han, water, roads.uniforms);
  const geometry = new THREE.PlaneGeometry(cells * pitch, cells * pitch, cells, cells).rotateX(-Math.PI / 2);
  const squares = geometry.index.array.slice(), drawnFor = {}, spans = geometry.userData.spans = Object.assign(squareSpans(cells), { room: hold / 2 });
  // 격자는 보는 지점을 따라다니고 높이는 셰이더가 정한다. 공이 격자와 가장 높은 산까지 담는다.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(cells * pitch / Math.SQRT2, tallest));
  geometry.index.setUsage(THREE.DynamicDrawUsage);
  /** 지은 조각이 제 땅을 그리는 칸과 그리는 끝 밖의 칸을 뺀다. 거리는 100m 단위로 넉넉히 잡아 그리는 끝이 조금씩 바뀌는 동안 다시 모으지 않는다. 카메라 둘레의 원을 쓰는 동안에는 원의 가운데와 반지름으로 뺀다. */
  function thin(x, z, cellMask, west, north, size, inner, outer) {
    const ring = standRing.value, hx = ring.y ? Math.round((ring.x - x) / pitch) * pitch : 0, hz = ring.y ? Math.round((ring.z - z) / pitch) * pitch : 0;
    inner = ring.y ? Math.floor((ring.y - groundLap) / 10) * 10 : Math.floor(inner / 100) * 100; outer = Math.ceil(outer / 100) * 100;
    if (drawnFor.x === x && drawnFor.z === z && drawnFor.cells === cellMask && drawnFor.west === west && drawnFor.north === north &&
        drawnFor.size === size && drawnFor.inner === inner && drawnFor.outer === outer && drawnFor.hx === hx && drawnFor.hz === hz) return;
    Object.assign(drawnFor, { x, z, cells: cellMask, west, north, size, inner, outer, hx, hz });
    const index = geometry.index;
    const count = groundSquares(index.array, squares, { count: cells, pitch, middle: [x, z], cells: cellMask, corner: [west, north], size, inner, outer, hole: [hx, hz],
      spans, lots, node: [Math.round((x - first.x) / pitch) - cells / 2, Math.round((z - first.y) / pitch) - cells / 2], sink });
    geometry.setDrawRange(0, count);
    index.clearUpdateRanges();
    if (count) { index.addUpdateRange(0, count); index.needsUpdate = true; }
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Far ground';
  // The river's mirror leaves out this layer.
  mesh.layers.set(detailLayer);
  const edge = farGroundEdge(first, pitch, material, lots, uniforms.farCellSize.value);
  edge.mesh.layers.set(detailLayer);

  // 창 그림을 함께 읽을 벽이 없는 지도(광주)는 네 배 작은 것을 굽는다. 상자는 가까이 오지 않는다.
  const ownCards = cards ? undefined : wallCards(anisotropy, 128), paints = [false, true].map(split => boxPaint(uniforms, cards ?? ownCards, split));
  const standing = farBoxes(meta, boxes, [east0, north0], models, { veil: cells * pitch / 2, land, paint: paints[0], edgePaint: paints[1], uniforms }), hide = boxMarks(standing, uniforms.farCellSize.value);
  const ridges = farRidges(map, uniforms, { heights: tenths, size, pitch, west: first.x, north: first.y, edge: 20, sink }, lots);
  for (const ridge of ridges.meshes) ridge.layers.set(detailLayer);

  for (const each of standing.meshes) each.layers.set(detailLayer);
  // The boxes stand in scene metres; the grid moves under them.
  const group = new THREE.Group();
  group.add(mesh, ...standing.meshes, ...ridges.meshes, edge.mesh);
  group.visible = false;
  const follows = {};
  let dusk = 0, opened;

  return {
    mesh: group,
    /** Reach of the grid from where the camera looks. */
    reach: cells * pitch / 2,
    /** How far from the eye the farthest ridge is drawn, after it is drawn nearer along its sight line. */
    ridgeReach,
    /** 조각이 따로 그리거나 무너진 건물의 상자를 숨긴다(far-boxes.js `boxMarks`). 이어지는 `update` 가 같은 조각들의 길을 덧칠한다. */
    marks(tiles, down) {
      opened = tiles;
      hide(tiles, down);
    },
    /** Drawn past `inner` metres of the aim and where a tile is not built yet (`cells`, whose north-west corner is at `corner`), out to `outer` metres.
     * On the ground the ring around the camera (stand-ring.js) takes the place of `inner`. The grid's nodes stay on the heights' nodes. */
    update(camera, target, { inner, outer = 1e9, cells, wallCells = cells, corner, size, shown, ridges: ends = 0, seconds = 0, battle = false }) {
      const aerial = Boolean(han) && camera.userData.mapAerial === true;
      // 높이 물러난 자유모드에서는 해 질 무렵 산의 그늘이 검은 구멍으로 보이지 않게 옅은 하늘빛을 더한다. 첫 화면과 땅에서 본 지도, 전투는 그대로다.
      uniforms.farLift.value = camera.userData.mapAerial ? dusk * .45 * highAbove(camera.userData.mapHeight) : 0;
      group.visible = shown || ends > 0;
      mesh.visible = shown;
      if (shown) edge.update(cells, corner);
      edge.mesh.visible = shown && edge.mesh.geometry.drawRange.count > 0;
      for (const each of standing.meshes) each.visible = shown;
      const sx = first.x + Math.round((target.x - first.x) / pitch) * pitch;
      const sz = first.y + Math.round((target.z - first.y) / pitch) * pitch;
      ridges.update(camera, target, sx, sz, { from: ends, seconds, battle });
      if (!group.visible) return;
      // 땅에서 볼 때는 눈에서 땅의 끝에 여유(`room`)를 더한 데까지만 보낸다. 그 너머는 안개에 덮이고 산줄기가 선다. 덩이가 300m라 여유를 다 두면 끝 밖의 땅이 딸려 온다. 위에서 볼 때는 격자의 끝까지 그린다.
      spans.kind = edge.spans.kind = camera.isPerspectiveCamera && !camera.userData.mapAerial ? 'ground' : undefined;
      uniforms.farAim.value.set(target.x, target.z);
      if (!shown) return;
      mesh.position.set(sx, 0, sz);
      thin(sx, sz, cells, corner[0], corner[1], size, inner, outer);
      Object.assign(follows, { inner, outer, cells: wallCells, terrainCells: cells, corner, size, aerial, ring: standRing.value.y > 0 });
      standing.follow(camera, target, follows);
      uniforms.farInner.value = inner;
      uniforms.farOuter.value = outer;
      uniforms.farCells.value = cells;
      uniforms.farCellCorner.value.set(...corner);
      uniforms.farCellSize.value = size;
      roads.follow(opened, cells, corner, size, standRing.value.y > 0);
    },
    light(profile) {
      lightWater(water, profile, Boolean(han));
      uniforms.farGlow.value = profile.glow * .62;
      dusk = profile.waterDusk ?? 0;
    },
    dispose() {
      for (const item of [geometry, edge.mesh.geometry, material, standing.geometry, ...paints, ...ownCards ? [ownCards] : [], field, map, roads, ridges]) item.dispose();
      opened = undefined;
      picture.close?.();
    },
  };
}
