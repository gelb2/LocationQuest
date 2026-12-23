import * as THREE from 'three';
import { glyphCell as cell } from './letters.js';
import { font } from './print-sheet.js';
import { paper } from './picture-size.js';
import { paintLift } from './roads.js';

// Words painted in the lanes (Seoul's 노면 문자, A054): a word is one line across its lane, read left to right by the drivers coming up
// to it, each letter drawn 2.6 m long along the road for the low angle they see it at. Stacked records (일요일 / 10:00~ / 22:00) put
// the first line farthest from the drivers, as the city's records lie.
const along = 2.6;

/** The tile's painted words: one mesh of a quad per letter, on the cells it borrows from the map's one sheet of letters. */
export function* roadTexts(group, { mobility }, ground, words) {
  const marks = mobility.roads.flatMap(road => (road.markings ?? []).filter(mark => mark.type === 'text' && mark.text && mark.points?.length === 2));
  if (!marks.length) return;
  yield;
  const letters = new Set(marks.flatMap(mark => [...mark.text]));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cell;
  const ctx = paper(canvas);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font(800, cell * .86);
  const borrowed = words.take(letters, letter => {
    ctx.clearRect(0, 0, cell, cell);
    ctx.fillText(letter, cell / 2, cell / 2 + cell * .04);
    return ctx.getImageData(0, 0, cell, cell).data;
  });
  canvas.width = canvas.height = 0;
  const positions = [], uvs = [], index = [];
  for (const { text, points: [[ax, az], [bx, bz]] } of marks) {
    const length = Math.hypot(bx - ax, bz - az), count = [...text].length;
    if (length < .5) continue;
    // The record's line runs the way the drivers go; its middle is the word's middle. A lane is about 3.2 m wide.
    const fx = (bx - ax) / length, fz = (bz - az) / length, rx = -fz, rz = fx, step = Math.min(1.05, 3 / count), wide = step * .86;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    [...text].forEach((letter, at) => {
      if (!borrowed.uv.has(letter)) return;
      const [u0, v0, u1, v1] = borrowed.uv.get(letter), off = (at - (count - 1) / 2) * step, cx = mx + rx * off, cz = mz + rz * off;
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
  if (!index.length) return borrowed.release();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, words.material);
  // 조각이 떠날 때 글자 칸을 돌려준다.
  mesh.userData.release = borrowed.release;
  mesh.name = 'Road words';
  mesh.receiveShadow = true;
  group.add(mesh);
}
