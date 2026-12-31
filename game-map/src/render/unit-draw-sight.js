// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 한 기가 실제로 차지하는 자리로 화면 밖과 가려짐을 가린다. 무리(차체, 포탑, 포신)마다 공 하나를 두어, 길게 뻗은 포신이나 날아간 포탑 때문에 기체 전체의 공이 부풀지 않게 한다.
import * as T from 'three';
import { isUp } from './unit-draw-pose.js';

const box = new T.Box3(), round = new T.Sphere(), middle = new T.Vector3(), corner = new T.Vector3(), way = new T.Matrix4();

/** 기종의 무리마다 [가운데 x, y, z, 반지름]. 무리의 좌표로 잰다. `links` 는 가까운 모형의 부품과 단계별 도형 { mesh, levels }다. */
export function* ballsOf(bones, links) {
  const balls = new Float32Array(bones.length * 4);
  for (const [k, bone] of bones.entries()) {
    box.makeEmpty();
    for (const { mesh, levels } of links) if (mesh.parent === bone) for (const geometry of levels) if (geometry) box.union(geometry.boundingBox ?? (geometry.computeBoundingBox(), geometry.boundingBox));
    box.getCenter(middle).toArray(balls, k * 4);
    let far = 0;
    // 상자의 모서리까지가 아니라 가장 먼 정점까지 잰다.
    for (const { mesh, levels } of links) if (mesh.parent === bone) for (const geometry of levels) if (geometry) {
      const { array } = geometry.attributes.position;
      for (let i = 0; i < array.length; i += 3) far = Math.max(far, corner.fromArray(array, i).distanceToSquared(middle));
    }
    balls[k * 4 + 3] = Math.sqrt(far);
    yield 'join';
  }
  return balls;
}
/** 묶지 않는 부품(궤도판, 포구 불꽃, 항법등, 배기 불꽃)이 저를 단 무리의 공 밖으로 나간 길이. 포구 불꽃은 쏠 때 1.3배까지 커지고 배기 불꽃은 1.8배까지 길어진다.
 * `bones` 는 한 사본의 무리, 둘째 인자는 기종의 도형(unit-draw-shape.js)이다. `boxes` 는 무리마다 그 부품까지 담는 상자의 [가운데 x, y, z, 반 길이 x, y, z]다. 가려짐은 이 상자로 견준다. 공은 땅속까지 내려가 건물 뒤에 선 전차가 가려지지 않는다. */
const swell = 1.8;
export function sparesOf(bones, { bones: first, links, balls }, extras) {
  const over = new Float32Array(bones.length), boxes = new Float32Array(bones.length * 6), all = bones.map(() => new T.Box3());
  for (const { mesh, levels } of links) for (const geometry of levels) if (geometry) all[first.indexOf(mesh.parent)].union(geometry.boundingBox);
  for (const mesh of extras) {
    way.identity();
    let at = mesh;
    while (at && !bones.includes(at)) { at.updateMatrix(); way.premultiply(at.matrix); at = at.parent; }
    if (!at) throw new Error('어느 무리에도 달리지 않은 부품이 있습니다: ' + mesh.name);
    const { geometry } = mesh, k = bones.indexOf(at);
    if (mesh.isInstancedMesh) { mesh.computeBoundingBox(); box.copy(mesh.boundingBox); mesh.boundingBox = null; }
    else box.copy(geometry.boundingBox ?? (geometry.computeBoundingBox(), geometry.boundingBox));
    if (mesh.material.transparent) box.expandByVector(box.getSize(corner).multiplyScalar((swell - 1) / 2));
    box.applyMatrix4(way).getBoundingSphere(round);
    all[k].union(box);
    over[k] = Math.max(over[k], round.center.distanceTo(middle.fromArray(balls, k * 4)) + round.radius - balls[k * 4 + 3]);
  }
  all.forEach((each, k) => { if (!each.isEmpty()) { each.getCenter(middle).toArray(boxes, k * 6); each.getSize(corner).multiplyScalar(.5).toArray(boxes, k * 6 + 3); } });
  return { over, boxes };
}

/** 카메라의 여섯 평면. 공을 가리는 셈만 한다. */
export function sightOf() {
  const frustum = new T.Frustum(), view = new T.Matrix4(), planes = new Float64Array(24);
  /** `sides` 면 앞뒤 면은 보지 않는다. 물의 거울은 앞면이 수면에 맞춰 비스듬히 잘려 있어 뒷면도 기운다. */
  function take(camera, sides) {
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    for (let i = 0; i < 6; i++) { const { normal, constant } = frustum.planes[i]; planes[i * 4] = normal.x; planes[i * 4 + 1] = normal.y; planes[i * 4 + 2] = normal.z; planes[i * 4 + 3] = constant; }
    if (sides) for (let i = 16; i < 24; i++) planes[i] = i % 4 === 3 ? Infinity : 0;
  }
  /** `balls` 의 `at` 부터 [x, y, z, 반지름]인 공이 화면에 드는지. 한 평면의 바깥에 통째로 있을 때만 거짓이다. `sweep` 이 있으면 공이 [x, y, z]만큼 쓸고 간 자리로 보고, 넷째 값만큼 넓힌다. 장마다 수백 번 불러 값을 배열로 받는다. */
  function holds(balls, at, over, sweep) {
    const x = balls[at], y = balls[at + 1], z = balls[at + 2], r = balls[at + 3] + (over ? over[at / 4] : 0) + (sweep ? sweep[3] : 0);
    for (let i = 0; i < 24; i += 4) {
      const near = planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3];
      if (near < -r && !(sweep && near + planes[i] * sweep[0] + planes[i + 1] * sweep[1] + planes[i + 2] * sweep[2] >= -r)) return false;
    }
    return true;
  }
  return { take, holds, frustum };
}

/** 한 기의 자리. `ground` 는 그림자가 떨어지는 땅을 잰 자리와 높이(shadow-sight.js)다. `spots` 는 무리마다 세계의 [x, y, z, 반지름]이고 숨은 무리는 반지름이 -1 이다. `bounds` 는 무리의 상자를 모두 담는 상자, `bar` 는 체력 막대의 공이다. */
export const placeOf = bones => ({ spots: new Float64Array(bones.length * 4), bounds: new Float64Array(6), bar: new Float64Array(4), ground: new Float64Array(4).fill(NaN), last: new Float64Array(3), covered: false, turn: -1 });
const lengthOf = (m, at) => m[at] * m[at] + m[at + 1] * m[at + 1] + m[at + 2] * m[at + 2];
/** 행렬을 맞춘 뒤에 부른다. 쉬는 잔해는 멈출 때 한 번만 부른다. */
export function locateUnit({ root, bones, place: { spots, bounds } }, { balls, boxes }) {
  bounds[0] = bounds[1] = bounds[2] = Infinity; bounds[3] = bounds[4] = bounds[5] = -Infinity;
  for (let k = 0; k < bones.length; k++) {
    const at = k * 4;
    if (!isUp(bones[k], root)) { spots[at + 3] = -1; continue; }
    const m = bones[k].matrixWorld.elements, x = balls[at], y = balls[at + 1], z = balls[at + 2];
    // 우그러진 차체는 가로세로의 비율이 다르다. 가장 크게 늘어난 쪽으로 잰다.
    spots[at + 3] = balls[at + 3] * Math.sqrt(Math.max(lengthOf(m, 0), lengthOf(m, 4), lengthOf(m, 8)));
    for (let i = 0; i < 3; i++) {
      spots[at + i] = m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i];
      const b = k * 6, value = m[i] * boxes[b] + m[4 + i] * boxes[b + 1] + m[8 + i] * boxes[b + 2] + m[12 + i], half = Math.abs(m[i]) * boxes[b + 3] + Math.abs(m[4 + i]) * boxes[b + 4] + Math.abs(m[8 + i]) * boxes[b + 5];
      if (value - half < bounds[i]) bounds[i] = value - half;
      if (value + half > bounds[3 + i]) bounds[3 + i] = value + half;
    }
  }
}
/** 무리 하나라도 화면에 드는지. `over` 가 있으면 묶지 않는 부품까지, `sweep` 이 있으면 그만큼 뻗은 그림자까지 담는다. */
export function unitInSight({ place: { spots } }, sight, over, sweep) {
  for (let at = 0; at < spots.length; at += 4) if (spots[at + 3] >= 0 && sight.holds(spots, at, over, sweep)) return true;
  return false;
}
/** 체력 막대의 공을 `bar` 에 적고 화면에 드는지 답한다. */
export function barInSight({ hpGroup, place: { bar } }, reach, sight) {
  const m = hpGroup.matrixWorld.elements;
  bar[0] = m[12]; bar[1] = m[13]; bar[2] = m[14]; bar[3] = reach * Math.sqrt(lengthOf(m, 0));
  return sight.holds(bar, 0);
}
const room = new Int32Array(7);
/** 건물에 가렸는지 견줄 상자 [작은 x, y, z, 큰 x, y, z, 빠르기(m/초)]. 묶지 않는 부품과 보이는 체력 막대까지 담는다. `passed` 는 앞 장에서 지난 시간(초)이다.
 * 1m 칸으로 넓힌 정수로 준다. 소수를 여덟 개씩 넘기면 부를 때마다 엔진이 객체를 만든다. */
export function coverRoom({ root: { position: { x, y, z } }, place: { bounds, bar, last } }, barred, passed) {
  for (let i = 0; i < 3; i++) {
    room[i] = Math.floor(barred ? Math.min(bounds[i], bar[i] - bar[3]) : bounds[i]);
    room[3 + i] = Math.ceil(barred ? Math.max(bounds[3 + i], bar[i] + bar[3]) : bounds[3 + i]);
  }
  room[6] = passed > 0 ? Math.ceil(Math.hypot(x - last[0], y - last[1], z - last[2]) / passed) : 0;
  last[0] = x; last[1] = y; last[2] = z;
  return room;
}
