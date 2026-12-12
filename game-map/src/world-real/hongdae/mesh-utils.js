// 정본: [Three.js 제작·검수](../../../../THREEJS-ART-PRODUCTION-CANON.md)
// ShuraHall src/shared/mesh-utils.js의 네 도구(bakeVerticalAO, chiseled, lofted, batchStaticParts)를 지도 모듈로 옮겼다.
// 지도의 부품(Parts)은 꼭짓점 색에 재질 값을 담으므로 아래 `shade`가 바닥 가림을 그 색에 곱한다.
import * as THREE from 'three';

/** A repeatable random sequence. */
export function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = s * 16807 % 2147483647, (s - 1) / 2147483646);
}

/** Darker towards the foot: the light a wall or a stone loses near the ground, as a vertex colour. */
export function bakeVerticalAO(geometry, bottom = .42, top = 1) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox, span = Math.max(.001, max.y - min.y), at = geometry.attributes.position, colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) colors.fill(bottom + (top - bottom) * Math.pow(Math.min(1, Math.max(0, (at.getY(i) - min.y) / span)), .55), i * 3, i * 3 + 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** The same darkening over the parts added since `from`: the lowest `reach` metres above `base` fade from `bottom` to full light. */
export function shade(parts, from, base, reach, bottom = .62) {
  for (let i = from; i < parts.position.length / 3; i++) {
    const rise = Math.min(1, Math.max(0, (parts.position[i * 3 + 1] - base) / reach)), ao = bottom + (1 - bottom) * Math.pow(rise, .55);
    for (let k = 0; k < 3; k++) parts.color[i * 3 + k] *= ao;
  }
}

/** A block with worn, cut edges: a kerb, a step, a plinth stone. Its top sags towards the arrises and the corners wander a little. */
export function chiseled(width, height, depth, seed = 1) {
  const random = seeded(seed), geometry = new THREE.BoxGeometry(width, height, depth, 4, 2, 4), at = geometry.attributes.position, shared = new Map();
  const hw = width / 2, hd = depth / 2;
  for (let i = 0; i < at.count; i++) {
    let x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    const key = x + '/' + y + '/' + z;
    if (shared.has(key)) { at.setXYZ(i, ...shared.get(key)); continue; }
    const edge = Math.max(Math.abs(x) / hw, Math.abs(z) / hd);
    if (y > 0) {
      if (edge > .72) { y -= (edge - .72) * Math.min(height, .3) * .62; x *= .94 + random() * .03; z *= .94 + random() * .03; }
      y += Math.sin(x * 7.2 + seed) * Math.cos(z * 6.5 - seed) * Math.min(.012, height * .05);
    } else if (edge > .78) { x *= 1.02; z *= 1.02; }
    if (edge > .85) { x += (random() - .5) * Math.min(.045, width * .02); z += (random() - .5) * Math.min(.045, depth * .02); }
    shared.set(key, [x, y, z]);
    at.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return bakeVerticalAO(geometry, .56, 1);
}

/** A tube along a curve whose radius may change along it: a rail, a handrail, a round column. `radius(u)` is a number or [rx, rz]. */
export function lofted(curve, radius, lengthSegments = 12, radialSegments = 8) {
  const frames = curve.computeFrenetFrames(lengthSegments, false), positions = [], uvs = [], index = [], p = new THREE.Vector3();
  for (let i = 0; i <= lengthSegments; i++) {
    const u = i / lengthSegments, n = frames.normals[i], b = frames.binormals[i], r = radius(u), [rx, rz] = typeof r === 'number' ? [r, r] : r;
    curve.getPointAt(u, p);
    for (let j = 0; j <= radialSegments; j++) {
      const angle = j / radialSegments * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle);
      positions.push(p.x + rx * c * n.x + rz * s * b.x, p.y + rx * c * n.y + rz * s * b.y, p.z + rx * c * n.z + rz * s * b.z);
      uvs.push(j / radialSegments, u);
    }
  }
  const stride = radialSegments + 1;
  for (let i = 0; i < lengthSegments; i++) for (let j = 0; j < radialSegments; j++) {
    const a = i * stride + j, c = (i + 1) * stride + j;
    index.push(a, a + 1, c, a + 1, c + 1, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index).computeVertexNormals();
  return geometry;
}

/** Indexed geometries in one, keeping the shared corners. */
export function mergeGeoParts(geometries) {
  let vertices = 0, indices = 0;
  for (const geometry of geometries) { vertices += geometry.attributes.position.count; indices += geometry.index ? geometry.index.count : geometry.attributes.position.count; }
  const index = new (vertices >= 65535 ? Uint32Array : Uint16Array)(indices), names = Object.keys(geometries[0].attributes).filter(name => geometries.every(geometry => geometry.attributes[name]));
  const out = Object.fromEntries(names.map(name => [name, new Float32Array(vertices * geometries[0].attributes[name].itemSize)]));
  let base = 0, cursor = 0;
  for (const geometry of geometries) {
    for (const name of names) out[name].set(geometry.attributes[name].array, base * geometry.attributes[name].itemSize);
    if (geometry.index) for (const at of geometry.index.array) index[cursor++] = base + at;
    else for (let i = 0; i < geometry.attributes.position.count; i++) index[cursor++] = base + i;
    base += geometry.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
  for (const name of names) merged.setAttribute(name, new THREE.BufferAttribute(out[name], geometries[0].attributes[name].itemSize));
  return merged;
}

/** Opaque static meshes of one material, shadow setting and cell become one mesh: one draw instead of many. */
export function batchStaticParts(parent, cellSize = Infinity) {
  const groups = new Map();
  for (const part of parent.children) {
    if (part.isGroup) { batchStaticParts(part, cellSize); continue; }
    if (!part.isMesh || part.isInstancedMesh || part.children.length || !part.visible || Array.isArray(part.material) || part.material.transparent) continue;
    part.updateMatrix();
    if (part.matrix.determinant() <= 0) continue;
    const key = [part.material.id, part.castShadow, part.receiveShadow, Object.keys(part.geometry.attributes).sort().join(), Math.round(part.position.x / cellSize), Math.round(part.position.z / cellSize)].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(part);
  }
  for (const set of groups.values()) {
    if (set.length < 2) continue;
    const mesh = new THREE.Mesh(mergeGeoParts(set.map(part => part.geometry.clone().applyMatrix4(part.matrix))), set[0].material);
    Object.assign(mesh, { castShadow: set[0].castShadow, receiveShadow: set[0].receiveShadow, name: set[0].name });
    for (const part of set) part.geometry.dispose();
    parent.remove(...set);
    parent.add(mesh);
  }
  return parent;
}
