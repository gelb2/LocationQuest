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
    else if (widths[name]) geometry.setAttribute(name, new THREE.BufferAttribute(array, widths[name]));
    else throw new Error('작업자가 보낸 배열 ' + name + '의 성분 수를 모릅니다. world-real/shell-geometry.js에 적으세요.');
  }
  geometry.boundingBox = new THREE.Box3(new THREE.Vector3(...box.slice(0, 3)), new THREE.Vector3(...box.slice(3)));
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  return geometry;
}

export function meshFromShell({ name, cast, receive, owners, spans, arrays, box }, material) {
  const geometry = shellGeometry(arrays, box);
  if (owners) geometry.userData.owners = owners;
  if (spans) geometry.userData.spans = spans;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return orderThin(mesh);
}

function dropArray() {
  mapBuffers.recycle(this.array);
  this.array = null;
}
// emptySlot에서 지면 메시를 내리므로 다음 조각을 위해 더 큰 배열을 미리 복사할 필요가 없다.
/** 조각의 땅. 칸이 나뉜 땅(`spans`)은 버리는 명령이 없는 재질로 그리고, 물 칸이 있으면 그 칸만 `slot.groundWetMesh` 가 같은 도형으로 그린다. */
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
  const { terrain, terrainSolid } = slot.ground, mesh = slot.groundMesh = new THREE.Mesh(geometry, spans ? terrainSolid : terrain);
  mesh.userData.bytes = Object.values(arrays).reduce((total, array) => total + array.byteLength, 0);
  mesh.receiveShadow = true;
  const wet = slot.groundWetMesh = spans?.hasWet ? new THREE.Mesh(geometry, terrain) : undefined;
  if (wet) { mesh.userData.wetSide = 1; wet.userData.wetSide = 2; wet.receiveShadow = true; }
  return mesh;
}
