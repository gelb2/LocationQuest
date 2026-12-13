// 정본: [남산 정상 부위 · 제작 방식](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#제작-방식)
import * as THREE from 'three';

// Ported from ShuraHall src/shared/mesh-utils.js (same author, read-only source): seeded, bakeVerticalAO, the chiseled stone,
// the indexed merge, batchStaticParts and the lofted tube. Kept to what the map uses; the hall's occlusion helpers stay there.

/** The same numbers for the same seed (Park–Miller). */
export function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = s * 16807 % 2147483647, (s - 1) / 2147483646);
}

/** Darken a part toward its foot: a vertex `color` from `bottom` at the lowest point to `top` at the highest. Parts.add multiplies its colour by it. */
export function bakeVerticalAO(geometry, bottom = .42, top = 1) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox, span = Math.max(.001, max.y - min.y), at = geometry.attributes.position;
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const shade = bottom + (top - bottom) * Math.pow(Math.min(1, Math.max(0, (at.getY(i) - min.y) / span)), .55);
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** A dressed stone block of [width, height, depth]: its top falls away near the arrises, the corners are knocked off a little
 *  and the faces wander, so a row of them never reads as boxes. Shared corners stay welded. */
export function chiseled(width, height, depth, seed = 1, { rough = 1 } = {}) {
  const rand = seeded(seed), geometry = new THREE.BoxGeometry(width, height, depth, 4, 2, 4), at = geometry.attributes.position;
  const hw = width / 2, hh = height / 2, hd = depth / 2, welded = new Map();
  for (let i = 0; i < at.count; i++) {
    let x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    const key = x + '/' + y + '/' + z, shared = welded.get(key);
    if (shared) { at.setXYZ(i, ...shared); continue; }
    const edge = Math.max(Math.abs(x) / Math.max(.01, hw), Math.abs(z) / Math.max(.01, hd));
    if (y > 0) {
      if (edge > .72) {
        y -= (edge - .72) * Math.min(height, .3 * Math.max(width, depth)) * .62 * rough;
        x *= .94 + rand() * .03 * rough;
        z *= .94 + rand() * .03 * rough;
      }
      y += Math.sin(x * 7.2 + seed) * Math.cos(z * 6.5 - seed) * .012 * rough * Math.min(1, hh * 4);
    } else if (edge > .78) { x *= 1.02; z *= 1.02; }
    if (edge > .85) { x += (rand() - .5) * .045 * rough * Math.min(1, hw); z += (rand() - .5) * .045 * rough * Math.min(1, hd); }
    welded.set(key, [x, y, z]);
    at.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return bakeVerticalAO(geometry, .56, 1);
}

/** One indexed geometry from many: position, normal, uv and colour when all have it. */
export function mergeGeoParts(geometries) {
  let vertices = 0, indices = 0;
  for (const geometry of geometries) { vertices += geometry.attributes.position.count; indices += geometry.index ? geometry.index.count : geometry.attributes.position.count; }
  const index = new (vertices >= 65535 ? Uint32Array : Uint16Array)(indices), position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), uv = new Float32Array(vertices * 2);
  const color = geometries.every(geometry => geometry.attributes.color) ? new Float32Array(vertices * 3) : null;
  let base = 0, cursor = 0;
  for (const geometry of geometries) {
    const { position: p, normal: n, uv: u, color: c } = geometry.attributes;
    position.set(p.array, base * 3);
    normal.set(n.array, base * 3);
    if (u) uv.set(u.array, base * 2);
    if (color) color.set(c.array, base * 3);
    if (geometry.index) for (const i of geometry.index.array) index[cursor++] = base + i;
    else for (let i = 0; i < p.count; i++) index[cursor++] = base + i;
    base += p.count;
  }
  const merged = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (color) merged.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return merged;
}

/** Bake still, opaque sibling meshes that share a material (and shadow flags) into one draw each, per `cellSize` cell. `keep` holds meshes to leave alone. */
export function batchStaticParts(parent, keep = new Set(), cellSize = Infinity) {
  const groups = new Map();
  for (const part of [...parent.children]) {
    if (part.isGroup) { batchStaticParts(part, keep, cellSize); continue; }
    if (!part.isMesh || part.isInstancedMesh || part.isSkinnedMesh || part.children.length || !part.visible || keep.has(part)) continue;
    const { material, geometry, position } = part;
    if (Array.isArray(material) || material.transparent || material.isShaderMaterial || geometry.morphAttributes.position || !geometry.attributes.normal
      || Object.keys(geometry.attributes).some(name => !['position', 'normal', 'uv', 'color'].includes(name))) continue;
    part.updateMatrix();
    if (part.matrix.determinant() <= 0) continue;
    const key = [material.id, part.castShadow, part.receiveShadow, part.renderOrder, Boolean(geometry.attributes.color), Math.round(position.x / cellSize), Math.round(position.z / cellSize)].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(part);
  }
  for (const set of groups.values()) {
    if (set.length < 2) continue;
    const [first] = set, mesh = new THREE.Mesh(mergeGeoParts(set.map(part => part.geometry.clone().applyMatrix4(part.matrix))), first.material);
    Object.assign(mesh, { castShadow: first.castShadow, receiveShadow: first.receiveShadow, renderOrder: first.renderOrder, name: first.name });
    parent.remove(...set);
    parent.add(mesh);
  }
  return parent;
}

/** A tube swept along `curve` with a radius that changes along it: `radius(u)` is a number or [across, deep]. Faint creases ride on it. */
export function lofted(curve, radius, lengthSteps = 24, sides = 12, crease = .004, ringAt) {
  const frames = curve.computeFrenetFrames(lengthSteps, false), position = [], uv = [], index = [], p = new THREE.Vector3();
  for (let i = 0; i <= lengthSteps; i++) {
    const u = ringAt ? ringAt(i) : i / lengthSteps, base = radius(u), rx = typeof base === 'number' ? base : base[0], rz = typeof base === 'number' ? base : base[1];
    const n = frames.normals[i], b = frames.binormals[i];
    curve.getPointAt(u, p);
    for (let j = 0; j <= sides; j++) {
      const theta = j / sides * Math.PI * 2, cos = Math.cos(theta), sin = Math.sin(theta), wave = Math.sin(u * Math.PI * 7 + theta * 2) * crease * Math.sin(u * Math.PI);
      position.push(p.x + (rx + wave) * cos * n.x + (rz + wave) * sin * b.x, p.y + (rx + wave) * cos * n.y + (rz + wave) * sin * b.y, p.z + (rx + wave) * cos * n.z + (rz + wave) * sin * b.z);
      uv.push(j / sides * 2, u * 3);
    }
  }
  for (let i = 0; i < lengthSteps; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, c = a + sides + 1;
    index.push(a, a + 1, c, a + 1, c + 1, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry.setIndex(index).computeVertexNormals(), geometry;
}

/** A round part turned from a profile of [radius, height] points, from the bottom up, with its foot shaded. */
export function turnedProfile(profile, sides = 40, ao = [.7, 1]) {
  const geometry = new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(Math.max(.01, radius), height)), sides);
  return ao ? bakeVerticalAO(geometry, ...ao) : geometry;
}
