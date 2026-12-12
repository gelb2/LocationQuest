// 정본: [종로·광화문 랜드마크](../../../../design/JONGNO-LANDMARKS-CANON.md#제작-방식)
import * as THREE from 'three';

// ShuraHall src/shared/mesh-utils.js (read only) carried over to LocationQuest's Parts: the same four tools, so no raw box or
// cylinder stands as it was made. Parts already merges every part of a model into one geometry and one draw (batchStaticParts).

const seeded = seed => {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = s * 16807 % 2147483647, (s - 1) / 2147483646);
};

/** Darkens the colours of the parts added since `start` towards their foot: dirt and shade gather low on stone and bronze. */
export function bakeVerticalAO(parts, start, bottom = .42, top = 1) {
  const { position, color } = parts;
  let low = Infinity, high = -Infinity;
  for (let i = start * 3 + 1; i < position.length; i += 3) { low = Math.min(low, position[i]); high = Math.max(high, position[i]); }
  const span = Math.max(.001, high - low);
  for (let i = start * 3; i < position.length; i += 3) {
    const shade = bottom + (top - bottom) * Math.pow(Math.max(0, Math.min(1, (position[i + 1] - low) / span)), .55);
    color[i] *= shade; color[i + 1] *= shade; color[i + 2] *= shade;
  }
  return parts;
}

/** A dressed stone block: the top edges are worn down and the corners wander a little, as on ShuraHall's flagstones. */
export function chiseled(width, height, depth, seed = 1, wear = .62) {
  const rand = seeded(seed), geometry = new THREE.BoxGeometry(width, height, depth, 4, 2, 4), at = geometry.attributes.position, shared = new Map();
  const hw = width / 2, hd = depth / 2;
  for (let i = 0; i < at.count; i++) {
    let x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    const key = `${x}/${y}/${z}`;
    if (shared.has(key)) { at.setXYZ(i, ...shared.get(key)); continue; }
    const edge = Math.max(Math.abs(x) / hw, Math.abs(z) / hd);
    if (y > 0 && edge > .72) { y -= (edge - .72) * height * wear * .3; x *= .985 + rand() * .01; z *= .985 + rand() * .01; }
    if (edge > .85) { x += (rand() - .5) * Math.min(.03, width * .02); z += (rand() - .5) * Math.min(.03, depth * .02); }
    shared.set(key, [x, y, z]);
    at.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A body swept along a curve with a radius (or [width, depth]) at each point: limbs, robes, the coil of the spring. */
export function lofted(curve, radius, lengthSteps = 24, roundSteps = 12, wrinkle = 0) {
  const frames = curve.computeFrenetFrames(lengthSteps, false), positions = [], index = [], p = new THREE.Vector3();
  for (let i = 0; i <= lengthSteps; i++) {
    const u = i / lengthSteps, r = radius(u), [rx, rz] = typeof r === 'number' ? [r, r] : r, n = frames.normals[i], b = frames.binormals[i];
    curve.getPointAt(u, p);
    for (let j = 0; j <= roundSteps; j++) {
      const t = j / roundSteps * Math.PI * 2, crease = Math.sin(u * Math.PI * 7 + t * 2) * wrinkle * Math.sin(u * Math.PI), c = Math.cos(t), s = Math.sin(t);
      positions.push(p.x + (rx + crease) * c * n.x + (rz + crease) * s * b.x, p.y + (rx + crease) * c * n.y + (rz + crease) * s * b.y, p.z + (rx + crease) * c * n.z + (rz + crease) * s * b.z);
    }
  }
  const stride = roundSteps + 1;
  for (let i = 0; i < lengthSteps; i++) for (let j = 0; j < roundSteps; j++) {
    const a = i * stride + j, c = a + stride;
    index.push(a, a + 1, c, a + 1, c + 1, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A solid turned about the vertical axis from [radius, height] pairs, closed at both ends. */
export function turned(profile, sides = 24) {
  const points = [[0, profile[0][1]], ...profile, [0, profile.at(-1)[1]]].map(([r, y]) => new THREE.Vector2(Math.max(.0001, r), y));
  return new THREE.LatheGeometry(points, sides);
}
