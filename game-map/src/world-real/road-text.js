import * as THREE from 'three';
import { font } from './print-sheet.js';
import { paintLift } from './roads.js';

// Words painted in the lanes (Seoul's 노면 문자, A054): each letter stands 1.3 m across the lane and is drawn long along it, as the
// letters are painted for drivers who see them at a low angle. The first letter lies nearest the drivers coming up to it.
const across = 1.3, cell = 128;

/** The tile's painted words: one picture of its letters, and one mesh of a quad per letter. */
export function* roadTexts(group, { mobility }, ground) {
  const marks = mobility.roads.flatMap(road => (road.markings ?? []).filter(mark => mark.type === 'text' && mark.text && mark.points?.length === 2));
  if (!marks.length) return;
  const letters = [...new Set(marks.flatMap(mark => [...mark.text]))], side = Math.ceil(Math.sqrt(letters.length));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side * cell;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font(800, cell * .86);
  const spot = new Map(letters.map((letter, at) => {
    const [column, row] = [at % side, Math.floor(at / side)];
    ctx.fillText(letter, (column + .5) * cell, (row + .5) * cell + cell * .04);
    return [letter, [column / side, 1 - (row + 1) / side, (column + 1) / side, 1 - row / side]];
  }));
  yield;
  const positions = [], uvs = [], index = [];
  for (const { text, points: [[ax, az], [bx, bz]] } of marks) {
    const length = Math.hypot(bx - ax, bz - az), count = [...text].length;
    if (length < 1) continue;
    const fx = (bx - ax) / length, fz = (bz - az) / length, rx = -fz, rz = fx, step = length / count, long = step * .82;
    [...text].forEach((letter, at) => {
      const [u0, v0, u1, v1] = spot.get(letter), cx = ax + fx * step * (at + .5), cz = az + fz * step * (at + .5);
      const corner = (along, side) => {
        const x = cx + fx * along * long / 2 + rx * side * across / 2, z = cz + fz * along * long / 2 + rz * side * across / 2;
        return [x, ground(x, z) + paintLift + .01, z];
      };
      const base = positions.length / 3;
      positions.push(...corner(-1, -1), ...corner(-1, 1), ...corner(1, 1), ...corner(1, -1));
      uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    });
  }
  if (!index.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'Road words', color: '#e4e3da', roughness: .85, map, alphaTest: .5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.name = 'Road words';
  mesh.receiveShadow = true;
  group.add(mesh);
}
