import * as THREE from 'three';
import { drain } from './steps.js';
import { GeometryBatch, addBatch, ownership, triangulate } from './geometry.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { staged } from './stage-paint.js';

// 난간 기둥 하나마다 부채꼴 열여섯 개를 상판의 모든 삼각형과 맞춰 자른다. 자른 점은 아래 자리를 번갈아 쓰고 새 배열을 만들지 않는다.
// 점 하나는 x, z, 진하기 세 값이다. 삼각형 셋으로 자르면 많아야 여섯 점이다.
const spare = [new Float64Array(24), new Float64Array(24)];
/** 그림자 하나의 가운데에서 끝까지보다 조금 긴 길이(m)와, 쉬지 않고 그리는 기둥 수. */
const reach = .5, postsAtOnce = 24;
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

/** 상판 외곽의 변을 `[시작 x, 시작 z, dx, dz, 길이 제곱]` 으로 이어 적는다. */
function deckEdges(outline) {
  const edges = [];
  for (const ring of [outline.ring, ...outline.holes]) for (let i = 1; i < ring.length; i++) {
    const dx = ring[i][0] - ring[i - 1][0], dz = ring[i][1] - ring[i - 1][1], long = dx * dx + dz * dz;
    if (long) edges.push(ring[i - 1][0], ring[i - 1][1], dx, dz, long);
  }
  return edges;
}

/** 기둥 하나의 그림자가 닿는 변만 남긴다. */
function edgesNear(edges, x, z) {
  const near = [], far = reach + .11;
  for (let i = 0; i < edges.length; i += 5) {
    const ax = edges[i], az = edges[i + 1], dx = edges[i + 2], dz = edges[i + 3];
    if (Math.min(ax, ax + dx) - far < x && Math.max(ax, ax + dx) + far > x && Math.min(az, az + dz) - far < z && Math.max(az, az + dz) + far > z) near.push(ax, az, dx, dz, edges[i + 4]);
  }
  return near;
}

function deckEdgeFade(x, z, edges) {
  let distance = .10;
  for (let i = 0; i < edges.length; i += 5) {
    const ax = edges[i], az = edges[i + 1], dx = edges[i + 2], dz = edges[i + 3], lengthSquared = edges[i + 4];
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1), across = x - ax - t * dx, down = z - az - t * dz;
    // 제곱으로 먼저 거른다. 여유는 `Math.hypot` 과 끝자리가 다를 때를 덮는다.
    if (across * across + down * down < distance * distance * (1 + 1e-9)) distance = Math.min(distance, Math.hypot(across, down));
  }
  const fade = distance / .10;
  return fade * fade * (3 - 2 * fade);
}

/** 삼각형에서 `reach` 안에 있는 네모 `[서, 북, 동, 남]`. */
const boxAround = triangle => [0, 1].map(axis => Math.min(...triangle.map(point => point[axis])) - reach).concat([0, 1].map(axis => Math.max(...triangle.map(point => point[axis])) + reach));

/** 자른 점 하나를 꼭짓점 자리에 옮긴다. */
function corner(place, points, at, height) {
  const spot = corners[place];
  spot[0] = points[at]; spot[1] = height; spot[2] = points[at + 1];
  return spot;
}

export const addRailContacts = (...args) => drain(railContactSteps(...args));

/** 난간 기둥마다 발밑의 접지 그림자. 한강 다리는 기둥이 수백 개라 `postsAtOnce` 개마다 쉰다. */
export function* railContactSteps(group, outline, railRuns) {
  const { points, faces } = triangulate(outline);
  const deckTriangles = faces.map(face => face.map(index => [points[index].x, points[index].y])), boxes = deckTriangles.map(boxAround), under = [], edges = deckEdges(outline);
  const contacts = new GeometryBatch({ textured: false });
  const shades = [];
  const height = outline.deckY + .012, owner = ownership.id;
  let drawn = 0;
  for (const { normal, posts } of railRuns) {
    for (const [x, z] of posts) {
      // 쉬는 사이에 다른 조각이 주인을 바꾼다. 돌아오면 이 다리로 되돌려야 상판과 난간이 함께 무너진다.
      if (++drawn % postsAtOnce === 0) { yield; ownership.id = owner; }
      const direction = containsPoint(outline, [x + normal[0] * .32, z + normal[1] * .32]) ? 1 : -1;
      const nx = normal[0] * direction;
      const nz = normal[1] * direction;
      const center = [x + nx * .32, z + nz * .32, 1];
      // 그림자가 닿는 상판의 삼각형만 자른다.
      under.length = 0;
      for (let i = 0; i < boxes.length; i++) if (boxes[i][0] < center[0] && boxes[i][1] < center[1] && boxes[i][2] > center[0] && boxes[i][3] > center[1]) under.push(deckTriangles[i]);
      const beside = edgesNear(edges, center[0], center[1]);
      const rim = Array.from({ length: 16 }, (_, index) => {
        const angle = index * Math.PI / 8;
        const across = Math.cos(angle) * .38;
        const along = Math.sin(angle) * .44;
        return [center[0] + nx * across - nz * along, center[1] + nz * across + nx * along, 0];
      });
      for (let i = 0; i < rim.length; i++) {
        const next = rim[(i + 1) % rim.length];
        for (const triangle of under) {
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
              shades.push(255, 255, 255, Math.round(clipped[at + 2] * deckEdgeFade(clipped[at], clipped[at + 1], beside) * 255));
            }
          }
        }
      }
    }
  }
  if (!shades.length) return;
  // 그림을 읽지 않는 재질이라 세 단계의 글이 같다. 칸마다 화면 밖과 끝, 가림만 고른다.
  const material = staged(new THREE.MeshBasicMaterial({
    color: 0x28231e,
    vertexColors: true,
    opacity: .42,
    transparent: true,
    depthWrite: false,
  }), 'rail', () => {});
  const mesh = addBatch(group, contacts, material, { receive: false });
  mesh.name = 'Rail contacts';
  // 색은 꼭짓점마다 네 바이트다. 그림을 쓰지 않는 재질이라 그림 좌표도 두지 않는다. 서울 다리의 접지 그림자가 절반(88MB → 44MB)이 된다.
  mesh.geometry.setAttribute('color', new THREE.Uint8BufferAttribute(shades, 4, true));
}
