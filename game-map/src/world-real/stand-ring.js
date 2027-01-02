// 정본: [벽과 땅을 넘겨주는 원](../../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 본 카메라를 가운데로 한 수평 원 안에는 조각의 벽과 땅이, 밖에는 먼 상자와 먼 땅이 선다. 두 쪽이 같은 원으로 화소를 가르므로 빈 띠도 겹치는 띠도 없다.
// 원에 걸친 칸만 화소를 버리는 재질로 보낸다. 위에서 볼 때와 먼 땅이 없는 지도는 원을 쓰지 않고, 물의 거울은 먼 것을 그리지 않으므로 원으로 자르지 않는다.
import { Vector3 } from 'three';
import { detailLayer } from './detail-range/names.js';

/** 원의 가운데 x, 반지름, 가운데 z(세계 좌표). 반지름 0 은 원을 쓰지 않는다는 뜻이다. 모든 셰이더가 이 값 하나를 읽는다. */
export const standRing = { value: new Vector3() };
/** 먼 땅은 조각의 땅보다 낮고 성겨 두 땅이 만나는 자리에 틈이 비친다. 이만큼 겹쳐 그린다(m). */
export const groundLap = 40;
/** 위에서 보다 땅에서 볼 때, 또는 그 반대일 때 원을 옮기는 시간(초). */
const glide = .6;
const ring = standRing.value;
let last = 0;

/** 조건표의 거리는 카메라에서 잰 것이다. `high` 미터 위에 뜬 카메라의 원은 땅에서 그만큼 좁다. */
export const ringWidth = (metres, high) => metres && Math.sqrt(Math.max(metres * metres / 2, metres * metres - high * high));
/** 한 장의 시작에 한 번 부른다. `metres` 는 원의 반지름이고 0 이면 원을 거둔다. `wide` 는 조각을 그리는 끝이다. 원은 거기서 좁아져 오고 거기까지 넓어진 뒤 사라진다. */
export function setRing(camera, metres, wide, seconds = performance.now() / 1000) {
  const step = Math.max(0, Math.min(.1, seconds - last)) * wide / glide, begun = last > 0;
  last = seconds;
  ring.x = camera.position.x;
  ring.z = camera.position.z;
  if (metres) ring.y = ring.y || begun ? Math.max(metres, (ring.y || wide) - step) : metres;
  else if (ring.y) ring.y = ring.y + step < wide ? ring.y + step : 0;
}
/** 지도를 새로 열면 옮겨 오는 모습 없이 바로 선다. */
export function resetRing() { last = 0; ring.set(0, 0, 0); }

/** 이 카메라의 그림을 원으로 가르는가. */
export const ringOn = camera => ring.y > 0 && camera.isPerspectiveCamera === true && (camera.layers.mask >> detailLayer & 1) === 1;

/** 수평 네모가 원 안(0), 걸침(1), 밖(2) 가운데 어디인지. 원을 쓰지 않으면 모두 안이다. */
export function ringSide(west, north, east, south) {
  const { x, y: radius, z } = ring;
  if (!radius) return 0;
  const nx = Math.max(west - x, 0, x - east), nz = Math.max(north - z, 0, z - south);
  if (nx * nx + nz * nz >= radius * radius) return 2;
  const fx = Math.max(x - west, east - x), fz = Math.max(z - north, south - z);
  return fx * fx + fz * fz <= radius * radius ? 0 : 1;
}
/** `list` 의 `at` 부터 가운데 x, z 와 반지름이 적힌 건물의 벽을 통째로 세우는지. */
export function ringHolds(list, at) {
  const room = ring.y - list[at + 2];
  return !ring.y || room > 0 && (list[at] - ring.x) ** 2 + (list[at + 1] - ring.z) ** 2 < room * room;
}

const edge = new Float64Array(6);
/** `ringHolds` 와 그리는 끝(draw-reach.js 의 `holds`)이 읽는 값 전부. 가리개를 고르는 쪽이 앞 장과 견준다. 돌려주는 배열은 하나를 다시 쓴다. */
export function drawEdge(target, drawn) {
  edge[0] = target.x; edge[1] = target.z; edge[2] = drawn;
  edge[3] = ring.x; edge[4] = ring.y; edge[5] = ring.z;
  return edge;
}

/** 화소의 세계 좌표가 원 밖이면 버리는 글. 화소 셰이더의 `vViewPosition` 으로 자리를 되짚으므로 꼭짓점이 넘기는 값이 늘지 않는다. */
export const ringAt = `vec2 ringAway() { return (cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz).xz - standRing.xz; }`;
export const outsideRing = 'dot(ringAway(), ringAway()) > standRing.y * standRing.y';
