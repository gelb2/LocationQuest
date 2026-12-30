import * as THREE from 'three';
import { paintedColors } from './small-attributes.js';
import { orderThin } from './thin-parts.js';
import { mapBuffers } from '../mapped/buffer-pool.js';

/** Components of each array the worker sends for a building shell (geometry.js). The directions are four signed bytes and the colours four unsigned bytes, normalised (half floats where a colour passes 1);
 * `skin`, `tint` and `trim` are four unsigned bytes read as they are by the facade shader (finish, window, wall colour, trim colour). */
const widths = { position: 3, uv: 2, rim: 3, skin: 4, tint: 4, trim: 4 };

/** The geometry of a shell from the worker's arrays. Every array it sends becomes an attribute, so a new one is never left out. */
export function shellGeometry(arrays, box) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, array] of Object.entries(arrays)) {
    if (!array) continue;
    if (name === 'index') geometry.setIndex(new THREE.BufferAttribute(array, 1));
    else if (name === 'color') geometry.setAttribute(name, paintedColors(array));
    else if (name === 'normal' || name === 'across') geometry.setAttribute(name, new THREE.BufferAttribute(array, 4, true));
    else if (array instanceof Uint16Array && widths[name]) {
      const attribute = new THREE.Float16BufferAttribute([], widths[name]);
      attribute.array = array;
      attribute.count = array.length / widths[name];
      geometry.setAttribute(name, attribute);
    }
    else if (widths[name]) geometry.setAttribute(name, new THREE.BufferAttribute(array, widths[name]));
    else throw new Error('작업자가 보낸 배열 ' + name + '의 성분 수를 모릅니다. world-real/shell-geometry.js에 적으세요.');
  }
  geometry.boundingBox = new THREE.Box3(new THREE.Vector3(...box.slice(0, 3)), new THREE.Vector3(...box.slice(3)));
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  return geometry;
}

export function meshFromShell({ name, cast, receive, ringed, owners, ownerBoxes, spans, arrays, box }, material) {
  const geometry = shellGeometry(arrays, box);
  if (owners) geometry.userData.owners = owners;
  if (ownerBoxes) geometry.userData.ownerBoxes = ownerBoxes;
  if (spans) geometry.userData.spans = spans;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  if (ringed) mesh.userData.ringed = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return orderThin(mesh);
}

function dropArray() {
  mapBuffers.recycle(this.array);
  this.array = null;
}
// emptySlot에서 지면 메시를 내리므로 다음 조각을 위해 더 큰 배열을 미리 복사할 필요가 없다.
/** 조각의 땅. 칸이 나뉜 땅(`spans`)은 같은 도형을 가까운 칸과 먼 칸, 물 칸과 마른 칸으로 갈라 저마다의 재질로 그린다(`slot.groundMeshes`). 메시마다 맡은 칸은 `groundPart` 이고, 고른 칸이 없는 메시는 보내지 않는다. 원 밖의 땅은 먼 땅이 맡는다(`ringed`, stand-ring.js). */
export function groundIn(slot, arrays, spans) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(arrays[name], size).onUpload(dropArray));
  }
  geometry.setIndex(new THREE.BufferAttribute(arrays.index, 1).onUpload(dropArray));
  if (spans) geometry.userData.spans = spans;
  else geometry.setDrawRange(0, arrays.index.length);
  geometry.computeBoundingBox();
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  geometry.userData.pooled = true;
  const { terrain, terrainSolid, terrainPlain, terrainSolidPlain } = slot.ground;
  const parts = !spans ? [[terrain]] : [[terrainSolid, { wet: false, far: false }], [terrainSolidPlain, { wet: false, far: true }], ...spans.hasWet ? [[terrain, { wet: true, far: false }], [terrainPlain, { wet: true, far: true }]] : []];
  slot.groundMeshes = parts.map(([material, part]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    // 원에 걸치는 칸은 늘 먼 칸이다.
    if (part) Object.assign(mesh.userData, { groundPart: part, ringed: part.far });
    return mesh;
  });
  const [mesh] = slot.groundMeshes;
  mesh.userData.bytes = Object.values(arrays).reduce((total, array) => total + array.byteLength, 0);
  return mesh;
}
