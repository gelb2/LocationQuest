import * as THREE from 'three';
import { GeometryBatch, addBatch, triangulate } from './geometry.js';
import { boxOf } from '../mapped/area-index.js';
import { containsPoint } from '../mapped/polygon-coverage.js';

// 난간 기둥 하나마다 부채꼴 열여섯 개를 상판의 모든 삼각형과 맞춰 자른다. 자른 점은 아래 자리를 번갈아 쓰고 새 배열을 만들지 않는다.
// 점 하나는 x, z, 진하기 세 값이다. 삼각형 셋으로 자르면 많아야 여섯 점이다.
const spare = [new Float64Array(24), new Float64Array(24)];
const corners = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];

function side(ax, az, bx, bz, x, z) {
  return (bx - ax) * (z - az) - (bz - az) * (x - ax);
}

/** `spare[0]` 의 앞 `count` 점을 삼각형으로 자른다. 결과가 담긴 자리와 점 수를 `cut` 에 적는다. */
const cut = { points: spare[0], count: 0 };
function clipToTriangle(count, triangle) {
  let from = spare[0], to = spare[1];
  cut.count = 0;
  const winding = Math.sign(side(triangle[0][0], triangle[0][1], triangle[1][0], triangle[1][1], triangle[2][0], triangle[2][1]));
  if (!winding) return;
  for (let edge = 0; edge < 3 && count; edge++) {
    const ax = triangle[edge][0], az = triangle[edge][1], bx = triangle[(edge + 1) % 3][0], bz = triangle[(edge + 1) % 3][1];
    let kept = 0, last = (count - 1) * 3, lastSide = winding * side(ax, az, bx, bz, from[last], from[last + 1]);
    for (let at = 0; at < count * 3; at += 3) {
      const here = winding * side(ax, az, bx, bz, from[at], from[at + 1]);
      if ((lastSide < 0) !== (here < 0)) {
        const t = lastSide / (lastSide - here);
        for (let axis = 0; axis < 3; axis++) to[kept++] = from[last + axis] + t * (from[at + axis] - from[last + axis]);
      }
      if (here >= 0) for (let axis = 0; axis < 3; axis++) to[kept++] = from[at + axis];
      last = at;
      lastSide = here;
    }
    count = kept / 3;
    const swap = from;
    from = to;
    to = swap;
  }
  cut.points = from;
  cut.count = count;
}

function fadeAlong(ring, x, z, distance) {
  for (let i = 1; i < ring.length; i++) {
    const ax = ring[i - 1][0], az = ring[i - 1][1], dx = ring[i][0] - ax, dz = ring[i][1] - az;
    const lengthSquared = dx * dx + dz * dz;
    if (!lengthSquared) continue;
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1);
    distance = Math.min(distance, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return distance;
}

function deckEdgeFade(x, z, outline) {
  let distance = fadeAlong(outline.ring, x, z, .10);
  for (let i = 0; i < outline.holes.length; i++) distance = fadeAlong(outline.holes[i], x, z, distance);
  const fade = distance / .10;
  return fade * fade * (3 - 2 * fade);
}

/** 자른 점 하나를 꼭짓점 자리에 옮긴다. */
function corner(place, points, at, height) {
  const spot = corners[place];
  spot[0] = points[at]; spot[1] = height; spot[2] = points[at + 1];
  return spot;
}

export function addRailContacts(group, outline, railRuns) {
  const { points, faces } = triangulate(outline);
  const deckTriangles = faces.map(face => face.map(index => [points[index].x, points[index].y]));
  // 기둥 둘레 1m에 걸친 삼각형만 자른다. 큰 다리는 기둥이 천 개를 넘고 상판이 삼각형 백여 개다.
  const boxes = deckTriangles.map(ring => boxOf({ ring }, 1));
  const contacts = new GeometryBatch({ textured: false });
  const shades = [];
  const height = outline.deckY + .012;
  for (const { normal, posts } of railRuns) {
    for (const [x, z] of posts) {
      const direction = containsPoint(outline, [x + normal[0] * .32, z + normal[1] * .32]) ? 1 : -1;
      const nx = normal[0] * direction;
      const nz = normal[1] * direction;
      const center = [x + nx * .32, z + nz * .32, 1];
      const rim = Array.from({ length: 16 }, (_, index) => {
        const angle = index * Math.PI / 8;
        const across = Math.cos(angle) * .38;
        const along = Math.sin(angle) * .44;
        return [center[0] + nx * across - nz * along, center[1] + nz * across + nx * along, 0];
      });
      const near = deckTriangles.filter((_, i) => { const [west, north, east, south] = boxes[i]; return x >= west && x <= east && z >= north && z <= south; });
      for (let i = 0; i < rim.length; i++) {
        const next = rim[(i + 1) % rim.length];
        for (const triangle of near) {
          const wedge = spare[0];
          for (let axis = 0; axis < 3; axis++) { wedge[axis] = center[axis]; wedge[3 + axis] = rim[i][axis]; wedge[6 + axis] = next[axis]; }
          clipToTriangle(3, triangle);
          const { points: clipped, count } = cut;
          for (let j = 2; j < count; j++) {
            const b = (j - 1) * 3, c = j * 3;
            const area = side(clipped[0], clipped[1], clipped[b], clipped[b + 1], clipped[c], clipped[c + 1]);
            if (Math.abs(area) < 1e-10) continue;
            const second = area > 0 ? c : b, third = area > 0 ? b : c;
            contacts.triangle(corner(0, clipped, 0, height), corner(1, clipped, second, height), corner(2, clipped, third, height));
            for (let n = 0; n < 3; n++) {
              const at = n === 0 ? 0 : n === 1 ? second : third;
              shades.push(255, 255, 255, Math.round(clipped[at + 2] * deckEdgeFade(clipped[at], clipped[at + 1], outline) * 255));
            }
          }
        }
      }
    }
  }
  if (!shades.length) return;
  const material = new THREE.MeshBasicMaterial({
    color: 0x28231e,
    vertexColors: true,
    opacity: .42,
    transparent: true,
    depthWrite: false,
  });
  const mesh = addBatch(group, contacts, material, { receive: false });
  mesh.name = 'Rail contacts';
  // 색은 꼭짓점마다 네 바이트다. 그림을 쓰지 않는 재질이라 그림 좌표도 두지 않는다. 서울 다리의 접지 그림자가 절반(88MB → 44MB)이 된다.
  mesh.geometry.setAttribute('color', new THREE.Uint8BufferAttribute(shades, 4, true));
}
