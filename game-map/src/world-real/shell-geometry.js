import * as THREE from 'three';

/** Components of each array the worker sends for a building shell (geometry.js). The directions are four signed bytes, normalised;
 * `skin`, `tint` and `trim` are four unsigned bytes read as they are by the facade shader (finish, window, wall colour, trim colour). */
const widths = { position: 3, uv: 2, rim: 3, color: 3, skin: 4, tint: 4, trim: 4 };

/** The geometry of a shell from the worker's arrays. Every array it sends becomes an attribute, so a new one is never left out. */
export function shellGeometry(arrays, box) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, array] of Object.entries(arrays)) {
    if (!array) continue;
    if (name === 'normal') geometry.setAttribute('normal', new THREE.BufferAttribute(array, 4, true));
    else if (widths[name]) geometry.setAttribute(name, new THREE.BufferAttribute(array, widths[name]));
    else throw new Error('작업자가 보낸 배열 ' + name + '의 성분 수를 모릅니다. world-real/shell-geometry.js에 적으세요.');
  }
  geometry.boundingBox = new THREE.Box3(new THREE.Vector3(...box.slice(0, 3)), new THREE.Vector3(...box.slice(3)));
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  return geometry;
}

export function meshFromShell({ name, cast, receive, owners, arrays, box }, material) {
  const geometry = shellGeometry(arrays, box);
  if (owners) geometry.userData.owners = owners;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}
