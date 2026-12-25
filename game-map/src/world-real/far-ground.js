// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { fetchChecked, fetchLayer, readJson } from '../mapped/load-scene.js';
import { detailLayer } from './detail-range.js';
import { farGroundEdge } from './far-ground-edge.js';
import { dropOnUpload } from '../webgl-resources.js';
import { packedPicture } from './packed-picture.js';
import { packsLetters } from '../pictures/pack.js';
import { tier } from './picture-size.js';
import { boxTones, farBoxes, plainTone } from './far-boxes.js';
import { unpackBoxes } from './far-box-file.js';
import { ridgeOuter, ringGeometry } from './far-ridges.js';
import { boxPaint, groundPaint, ridgePaint, squeezeFrom } from './far-shaders.js';

export { builtAt } from './far-shaders.js';

// One grid of cells × cells nodes, a node on every height of the city's grid, moved with where the camera looks.
const cells = 96;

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
 * `origin` is the EPSG:5186 easting and northing of the scene's origin. */
export async function loadFarGround(base, origin, { signal, anisotropy = 4, detail, windows, han, models, flight, compress, fetcher = fetchAgain } = {}) {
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
  return makeFarGround(meta, heights, picture, meta.boxes.walls ? unpackBoxes(boxBytes, meta.boxes) : readBoxes(boxBytes, meta.boxes.count), origin, { anisotropy, detail, windows, han: river, models: landmarks?.models, flight });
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

export function makeFarGround(meta, heights, picture, boxes, [east0, north0], { anisotropy = 4, detail, windows, han, models, flight } = {}) {
  const { pitch, size } = meta.heights;
  const { field, map } = groundTextures(heights, size, picture, anisotropy);
  // Scene x and z of the first height and of the picture's north-west corner.
  const first = new THREE.Vector2(meta.west - east0 + pitch / 2, north0 - meta.north + pitch / 2);
  const corner = new THREE.Vector2(meta.west - east0, north0 - meta.north);
  const uniforms = {
    farHeights: { value: field }, farFirst: { value: first }, farCorner: { value: corner }, farSpan: { value: meta.span },
    farPitch: { value: pitch }, farSize: { value: size }, farAim: { value: new THREE.Vector2() }, farInner: { value: 800 }, farOuter: { value: 1e9 }, farDetail: { value: detail },
    farCells: { value: 0 }, farCellCorner: { value: new THREE.Vector2() }, farCellSize: { value: 960 },
    farFlight: { value: false },
    farLift: { value: 0 },
    ...boxTones(meta.boxes),
    farWindows: { value: windows }, farGlow: { value: 0 },
    ...han?.uniforms,
    farRidgeInner: { value: 800 },
  };
  const material = groundPaint(map, uniforms, han);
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
  const mesh = new THREE.Mesh(geometry, material);
  Object.assign(mesh, { frustumCulled: false, name: 'Far ground' });
  // The river's mirror leaves out this layer.
  mesh.layers.set(detailLayer);
  const edge = farGroundEdge(first, pitch, material);
  edge.mesh.layers.set(detailLayer);

  const standing = farBoxes(meta, boxes, [east0, north0], models), box = standing.geometry, boxMaterial = boxPaint(uniforms, windows);
  // The ridges past the end of what is drawn on the ground: the heights alone, no buildings and no shadows; the air pales them towards the sky.
  const ridgeGeometry = ringGeometry(), ridgeMaterial = ridgePaint(map, uniforms, han);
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
      const aerial = flight || (han && camera.userData.mapAerial === true);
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
      if (!shown) return;
      mesh.position.set(sx, 0, sz);
      standing.follow(camera, target, { inner, outer, cells, corner, size, battle, flight, aerial });
      uniforms.farAim.value.set(target.x, target.z);
      uniforms.farInner.value = inner;
      uniforms.farOuter.value = outer;
      uniforms.farCells.value = cells;
      uniforms.farCellCorner.value.set(...corner);
      uniforms.farCellSize.value = size;
    },
    light(profile) {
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
