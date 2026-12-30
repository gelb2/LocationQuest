// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 폭발, 균열, 신의 지팡이, 순항 미사일, 물보라가 함께 쓰는 눈. 거리 끝, 화면 밖, 건물에 가림의 차례로 고르고 그림 화소로 단계를 정한다. 값은 조건표에서만 읽는다.
import { Frustum, Matrix4, Sphere, Vector2 } from 'three';
import { buildingCoverTurn, coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, hold, pixelScale } from '../shared/draw-rules.js';
import { touch } from '../world-real/picture-size.js';

const { blast, crack, enemy, rod, salvo, splash } = drawRules({ battle: true, touch });
const edges = (once, plain) => ({ value: new Vector2(once, plain) });
/** 종류마다 `edges` 의 앞 화소 아래는 한 번만 읽고, 뒤 화소 아래는 움직이는 결이 없는 그림이며, `end` m 밖은 보내지 않는다. `edges` 는 셰이더에 `stageEdges` 로 넘긴다. */
export const stages = {
  blast: { edges: edges(blast.lod.px[0], blast.impostor.px), end: blast.end.m },
  crack: { edges: edges(crack.lod.px[0], crack.impostor.px), end: crack.end.m },
  rod: { edges: edges(rod.lod.px[0], rod.impostor.px), end: rod.end.m },
  salvo: { edges: edges(salvo.lod.px[0], salvo.impostor.px), end: salvo.end.m },
  splash: { edges: edges(splash.lod.px[0], splash.impostor.px), end: splash.end.m },
  /** 유닛 밑의 접촉 그림자는 유닛과 함께 사라진다. */
  unit: { end: enemy.end.m },
};
/** 정점이 단계를 정해 화소에 넘긴다. `x` 는 여러 번 읽는 몫, `y` 는 움직이는 결의 몫이다. 여유 안에서는 그 몫만큼 두 그림을 섞거나, 물체마다 다른 자리에서 바꾼다.
 * 0 과 1 의 바깥까지 -1~2 로 넘긴다. 1 로 묶어 넘기면 보간의 오차로 .9999 가 되어 다른 그림까지 읽는다. `tall` 은 그리는 그림의 세로 화소다.
 * `eyeAt` 은 눈에서 본 자리다. 깊이만 보면 화면 가장자리의 것을 실제보다 가깝게 세므로 거리로 잰다. */
export const stageGlsl = `uniform vec2 stageEdges;
  vec2 stageAt(float size, vec3 eyeAt) {
    float px = size * projectionMatrix[1][1] * .5 * tall / max(length(eyeAt), 1.);
    return clamp((px / stageEdges - 1.) / ${(2 * hold).toFixed(3)}, -1., 2.);
  }`;

const frustum = new Frustum(), matrix = new Matrix4(), planes = new Float64Array(24), others = new Float64Array(24);
let owner, everything = false, sight = 0, covers = -1, scale = 1, ex = 0, ey = 0, ez = 0, fx = 0, fy = 0, fz = -1;

function pack(from, into) {
  for (let i = 0; i < 6; i++) { const { normal, constant } = from.planes[i]; into[i * 4] = normal.x; into[i * 4 + 1] = normal.y; into[i * 4 + 2] = normal.z; into[i * 4 + 3] = constant; }
}
/** 네모가 여섯 면 안에 조금이라도 드는가. */
function crosses(sides, minX, minY, minZ, maxX, maxY, maxZ) {
  for (let i = 0; i < 24; i += 4) {
    const x = sides[i], y = sides[i + 1], z = sides[i + 2];
    if (x * (x > 0 ? maxX : minX) + y * (y > 0 ? maxY : minY) + z * (z > 0 ? maxZ : minZ) + sides[i + 3] < 0) return false;
  }
  return true;
}

export const view = {
  /** 한 장에 한 번, 카메라와 가리개가 정해진 뒤 부른다. `height` 는 그림의 세로 화소다. */
  look(camera, height) {
    camera.updateMatrixWorld();
    pack(frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth), others);
    let same = owner === camera && covers === buildingCoverTurn();
    for (let i = 0; i < 24; i++) if (planes[i] !== others[i]) { planes[i] = others[i]; same = false; }
    if (!same) sight++;
    owner = camera; covers = buildingCoverTurn(); scale = pixelScale(camera, height);
    ({ x: ex, y: ey, z: ez } = camera.position);
    const { elements: m } = camera.matrixWorld;
    fx = -m[8]; fy = -m[9]; fz = -m[10];
  },
  /** 탐색에서는 고르지 않고 모두 보낸다. */
  rest() { owner = undefined; sight++; },
  /** 로딩의 준비 그림에서는 화면 밖의 것까지 모두 그려 셰이더를 엮는다. */
  rehearse(on) { everything = on; },
  get rehearsing() { return everything; },
  /** 본 화면의 카메라. */
  get camera() { return owner; },
  /** 카메라의 시야나 건물 가리개가 달라질 때만 오르는 수. 그대로면 멈춘 것의 답도 그대로다. */
  get sight() { return sight; },
  /** 지금 그리는 그림이 `look` 으로 정한 본 화면인가. 그림자, 거울, 다른 카메라는 거짓이다. */
  holds(from) {
    if (!owner) return false;
    for (let i = 0; i < 6; i++) { const { normal, constant } = from.planes[i], k = i * 4; if (planes[k] !== normal.x || planes[k + 1] !== normal.y || planes[k + 2] !== normal.z || planes[k + 3] !== constant) return false; }
    return true;
  },
  /** 세계 좌표의 네모가 본 화면에 보이는가. 거리 끝, 화면 밖, 건물에 가림의 차례로 본다. `speed` 는 그 안에서 가장 빠른 것의 m/초다. 가림을 견줄 때 그만큼 넓힌다.
   * 네모보다 훨씬 가는 것은 `inside(여섯 면의 값 24개, 본 화면의 카메라)` 로 제 모양이 화면에 드는지 한 번 더 본다. 화면 밖을 볼 때, 가림보다 먼저 부른다. */
  sees(minX, minY, minZ, maxX, maxY, maxZ, end, speed, inside) {
    if (!owner || everything) return true;
    const dx = Math.max(minX - ex, 0, ex - maxX), dy = Math.max(minY - ey, 0, ey - maxY), dz = Math.max(minZ - ez, 0, ez - maxZ);
    if (dx * dx + dy * dy + dz * dz > end * end) return false;
    return crosses(planes, minX, minY, minZ, maxX, maxY, maxZ) && (!inside || inside(planes, owner)) && !coveredByBuildings(owner, minX, minY, minZ, maxX, maxY, maxZ, speed);
  },
  /** `boxes` 의 `at` 번째 값부터 적힌 네모가 본 화면의 여섯 면에 드는 정도. 밖이면 0, 걸치면 1, 다 들면 2 다. 거리 끝과 가림은 보지 않는다. 고르지 않는 화면에서는 늘 2 다. */
  frames(boxes, at) {
    let inside = 2;
    if (!owner || everything) return inside;
    for (let i = 0; i < 24; i += 4) {
      const x = planes[i], y = planes[i + 1], z = planes[i + 2], right = x > 0 ? 3 : 0, top = y > 0 ? 3 : 0, front = z > 0 ? 3 : 0;
      if (x * boxes[at + right] + y * boxes[at + 1 + top] + z * boxes[at + 2 + front] + planes[i + 3] < 0) return 0;
      if (x * boxes[at + 3 - right] + y * boxes[at + 4 - top] + z * boxes[at + 5 - front] + planes[i + 3] < 0) inside = 1;
    }
    return inside;
  },
  /** `from` 으로 그리는 그림에 네모가 드는가. 본 화면이면 거리 끝과 가림까지 본다. */
  drawn(from, minX, minY, minZ, maxX, maxY, maxZ, end, speed, inside) {
    if (everything) return true;
    if (this.holds(from)) return this.sees(minX, minY, minZ, maxX, maxY, maxZ, end, speed, inside);
    pack(from, others);
    return crosses(others, minX, minY, minZ, maxX, maxY, maxZ) && (!inside || inside(others));
  },
  /** 반지름 `r` m인 것이 본 화면의 눈에서 `end` m 안에 조금이라도 드는가. 화면 밖의 것도 그림자는 지므로 거리만 본다. */
  within: (x, y, z, r, end) => !owner || Math.hypot(x - ex, y - ey, z - ez) - r <= end,
  /** 본 화면의 눈에서 바라보는 쪽으로 잰 깊이(m). 셰이더의 `-eye.z` 다. 뒤에 있으면 음수이고, 고르지 않는 화면에서는 끝이 없다. */
  depth: (x, y, z) => owner && !everything ? (x - ex) * fx + (y - ey) * fy + (z - ez) * fz : Infinity,
  /** 네모에서 눈에 가장 가까운 깊이(m). */
  nearest: (minX, minY, minZ, maxX, maxY, maxZ) => view.depth(fx > 0 ? minX : maxX, fy > 0 ? minY : maxY, fz > 0 ? minZ : maxZ),
  /** 카메라 앞 1m에서 길이 1m가 차지하는 그림 화소. */
  get scale() { return scale; },
  /** 길이 `size` m인 것이 (x, y, z)에서 차지하는 그림 화소. */
  pixels: (size, x, y, z) => owner ? scale * size / Math.max(1, Math.hypot(x - ex, y - ey, z - ez)) : Infinity,
};

const box = new Float64Array(6), ball = new Sphere();
/** 메시를 감싸는 공을 세계 좌표의 네모로 적는다. */
function around(into, mesh) {
  const { geometry } = mesh;
  if (!mesh.boundingSphere && !geometry.boundingSphere) geometry.computeBoundingSphere();
  ball.copy(mesh.boundingSphere ?? geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
  const { center: { x, y, z }, radius: r } = ball;
  into[0] = x - r; into[1] = y - r; into[2] = z - r; into[3] = x + r; into[4] = y + r; into[5] = z + r;
}
/** 메시 하나를 그리기 직전에 고른다. `speed` 는 그 안에서 가장 빠른 것의 m/초다. `reach(네모, 메시)` 는 셰이더가 움직인 뒤까지 담은 세계 좌표의 네모를 적는다. 비우면 감싸는 공을 쓴다. */
export function pickAtDraw(mesh, end, speed, reach = around) {
  mesh.intersectsFrustum = from => { reach(box, mesh); return view.drawn(from, box[0], box[1], box[2], box[3], box[4], box[5], end, speed); };
  return mesh;
}
