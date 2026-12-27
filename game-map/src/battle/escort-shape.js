// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 따로 움직이는 무리를 한 도형으로 잇는 함수들. 정점마다 무리 번호를 적어 자세표(escort-paint.js)에서 제 행렬을 찾는다.
import * as T from 'three';

const shapes = {
  fused: { position: 3, normal: 3, uv: 2, part: 4, receives: 1 },
  paint: { position: 3, normal: 3, uv: 2 },
  cast: { position: 3 },
};
/** 도형들을 하나로 잇고 정점마다 무리 번호를 적는다. `bone` 이 수면 그 도형 전체의 번호, 없으면 도형에 적힌 번호를 그대로 쓴다. */
export function join(list, kind) {
  let vertices = 0, indices = 0;
  for (const { geometry } of list) { vertices += geometry.attributes.position.count; indices += geometry.index.count; }
  const made = new T.InstancedBufferGeometry(), bones = new Float32Array(vertices), order = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
  const sizes = Object.entries(shapes[kind]), arrays = sizes.map(([name, size]) => new (name === 'receives' ? Uint8Array : Float32Array)(vertices * size));
  let at = 0, to = 0;
  for (const { geometry, bone } of list) {
    const { attributes, index } = geometry, { count } = attributes.position;
    sizes.forEach(([name, size], i) => { if (attributes[name]) arrays[i].set(attributes[name].array, at * size); });
    if (bone === undefined) bones.set(attributes.bone.array, at); else bones.fill(bone, at, at + count);
    for (let i = 0; i < index.count; i++) order[to++] = index.getX(i) + at;
    at += count;
  }
  sizes.forEach(([name, size], i) => made.setAttribute(name, new T.BufferAttribute(arrays[i], size)));
  made.setAttribute('bone', new T.BufferAttribute(bones, 1));
  made.setIndex(new T.BufferAttribute(order, 1));
  return made;
}
/** 메쉬 하나를 무리의 좌표로 옮긴 도형. */
export function settled(mesh, anchor) {
  const geometry = mesh.geometry.clone();
  geometry.applyMatrix4(new T.Matrix4().copy(anchor.matrixWorld).invert().multiply(mesh.matrixWorld));
  if (!geometry.index) geometry.setIndex([...Array(geometry.attributes.position.count).keys()]);
  return geometry;
}
/** 그리는 물체를 떼고 `keep` 의 무리만 남긴다. */
export function strip(root, keep) {
  const drawn = [];
  root.traverse(object => { if (object.isMesh || object.isSprite) drawn.push(object); });
  for (const object of drawn) object.removeFromParent();
  (function prune(node) {
    for (const child of [...node.children]) { prune(child); if (!keep.has(child) && !child.children.length) child.removeFromParent(); }
  })(root);
}
