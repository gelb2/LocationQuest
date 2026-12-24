// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 그리는 끝 너머로 보이는 능선의 고리: `ridgeRings` × `ridgeTurns` 칸, 바깥 끝은 `ridgeOuter` 미터.
import * as THREE from 'three';

export const ridgeRings = 40, ridgeTurns = 192, ridgeOuter = 20000;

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
