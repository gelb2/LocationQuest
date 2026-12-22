import * as THREE from 'three';
import { font } from './print-sheet.js';
import { paper } from './picture-size.js';
import { paintLift } from './roads.js';

// Words painted in the lanes (Seoul's 노면 문자, A054): a word is one line across its lane, read left to right by the drivers coming up
// to it, each letter drawn 2.6 m long along the road for the low angle they see it at. Stacked records (일요일 / 10:00~ / 22:00) put
// the first line farthest from the drivers, as the city's records lie.
const along = 2.6, cell = 128;

/** The tile's painted words: one picture of its letters, and one mesh of a quad per letter. */
export function* roadTexts(group, { mobility }, ground) {
  const marks = mobility.roads.flatMap(road => (road.markings ?? []).filter(mark => mark.type === 'text' && mark.text && mark.points?.length === 2));
  if (!marks.length) return;
  const letters = [...new Set(marks.flatMap(mark => [...mark.text]))], side = Math.ceil(Math.sqrt(letters.length));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side * cell;
  const ctx = paper(canvas);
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
    if (length < .5) continue;
    // The record's line runs the way the drivers go; its middle is the word's middle. A lane is about 3.2 m wide.
    const fx = (bx - ax) / length, fz = (bz - az) / length, rx = -fz, rz = fx, step = Math.min(1.05, 3 / count), wide = step * .86;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    [...text].forEach((letter, at) => {
      const [u0, v0, u1, v1] = spot.get(letter), off = (at - (count - 1) / 2) * step, cx = mx + rx * off, cz = mz + rz * off;
      const corner = (forward, side) => {
        const x = cx + fx * forward * along / 2 + rx * side * wide / 2, z = cz + fz * forward * along / 2 + rz * side * wide / 2;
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
