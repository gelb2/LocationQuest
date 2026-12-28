import * as THREE from 'three';
import { glyphCell as cell } from './letters.js';
import { font } from './print-sheet.js';
import { paper } from './picture-size.js';
import { paintLift } from './roads.js';

// Words painted in the lanes (Seoul's 노면 문자, A054): a word is one line across its lane, read left to right by the drivers coming up
// to it, each letter drawn up to 2.6 m long along the road for the low angle they see it at. Stacked records (일요일 / 10:00~ / 22:00)
// put the first line farthest from the drivers, as the city's records lie. Where each word goes is worked out in mapped/road-words.js.

/** 도형을 만들다 쉬는 글자 수. */
const atOnce = 60;

/** The tile's painted words: one mesh of a quad per letter, on the cells it borrows from the map's one sheet of letters. */
export function* roadTexts(group, marks, ground, words) {
  if (!marks?.length) return;
  yield;
  const borrowed = yield* words.takeSteps(new Set(marks.flatMap(mark => [...mark.text])), letterPainter());
  let mesh;
  try {
    yield;
    const geometry = yield* wordQuads(marks, ground, borrowed.uv);
    if (!geometry) return;
    mesh = new THREE.Mesh(geometry, words.material);
    // 조각이 떠날 때 글자 칸을 돌려준다.
    mesh.userData.release = borrowed.release;
    mesh.name = 'Road words';
    // 원 밖은 글자가 없는 먼 땅이 맡는다(stand-ring.js).
    mesh.userData.ringed = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } finally {
    // 만들다가 조각이 떠나도 돌려준다.
    if (!mesh) borrowed.release();
  }
}

/** 흰 글자 한 칸의 픽셀을 주는 함수. 캔버스는 새 글자가 나올 때 만든다. */
function letterPainter() {
  let ctx;
  return letter => {
    if (!ctx) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = cell;
      ctx = paper(canvas);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = font(800, cell * .86);
    }
    ctx.clearRect(0, 0, cell, cell);
    ctx.fillText(letter, cell / 2, cell / 2 + cell * .04);
    return ctx.getImageData(0, 0, cell, cell).data;
  };
}

/** 글자마다 땅에 붙는 네모 하나. */
function* wordQuads(marks, ground, uv) {
  const positions = [], uvs = [], index = [];
  let laid = 0;
  for (const { text, x: mx, z: mz, fx, fz, step, along } of marks) {
    const letters = [...text], rx = -fz, rz = fx, wide = step * .86;
    letters.forEach((letter, at) => {
      if (!uv.has(letter)) return;
      const [u0, v0, u1, v1] = uv.get(letter), off = (at - (letters.length - 1) / 2) * step, cx = mx + rx * off, cz = mz + rz * off;
      const corner = (forward, side) => {
        const x = cx + fx * forward * along / 2 + rx * side * wide / 2, z = cz + fz * forward * along / 2 + rz * side * wide / 2;
        return [x, ground(x, z) + paintLift + .01, z];
      };
      const base = positions.length / 3;
      positions.push(...corner(-1, -1), ...corner(-1, 1), ...corner(1, 1), ...corner(1, -1));
      uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    });
    if ((laid += letters.length) >= atOnce) { laid = 0; yield; }
  }
  if (!index.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
