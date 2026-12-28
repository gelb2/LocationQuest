// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 그림자 지도의 기준 눈과, 지도를 구운 뒤에 더한 눈의 목록. 칸은 이 가운데 어느 눈에서든 끝 안이면 지도에 든다.
// 통째로 굽기, 네모만 다시 그리기, 나눠 굽기, 새 칸만 덧붙이기가 모두 여기서 재므로 언제 그려도 같은 칸을 고른다.

/** 더하는 눈의 수. 눈은 가장 좁은 여유(휴대폰 23.1m)보다 서로 멀 때만 더한다. 다 차면 지도를 한 번 통째로 굽고 새로 센다. */
export const mostEyes = 64;

/** 지도의 기준 눈. 그림자의 끝을 재는 자리(x, y, z)이고 지도와 함께만 바뀐다. 쓰고 있는 지도의 것은 그 그림자 카메라의 `userData.eye` 에 둔다.
 * `room` 은 해의 지도에 드는데 끝 밖이라 뺀 칸이 끝 안에 들기까지 남은 거리(m)다. 칸을 고르는 쪽(part-spans.js)이 구울 때 적는다. 뺀 칸이 없으면 끝이 없다.
 * `on` 은 이 눈에서 재는 지도면 참, 위에서 보거나 준비하는 카메라로 구운 지도면 거짓, 아직 굽지 않았으면 비어 있다. `east`, `south`, `reach` 는 지도를 놓은 자리다.
 * `more` 의 앞 `count` 개는 구운 뒤에 더한 눈이다. `adding` 이면 마지막 눈에서만 끝 안인 칸을 그린다.
 * `meshes` 는 지도에 드는 칸을 하나라도 뺀 메시다. 덧붙일 때 이것만 그린다. `missing` 은 지금 고르는 메시에서 그런 칸을 보았는지다.
 * three.js 는 물체를 복제할 때 `userData` 를 JSON 으로 옮긴다. 메시의 목록이 장면까지 끌고 가지 않게 열거에서 뺀다. */
export const seat = () => Object.defineProperty({ x: 0, y: 0, z: 0, room: Infinity, on: undefined, east: 0, south: 0, reach: 0, more: new Float64Array(mostEyes * 3), count: 0, adding: false, missing: false }, 'meshes', { value: [] });

/** 눈 하나를 더한다. 자리가 없으면 거짓이다. */
export function joinEye(eye, { x, y, z }) {
  if (eye.count === mostEyes) return false;
  const at = eye.count++ * 3;
  eye.more[at] = x; eye.more[at + 1] = y; eye.more[at + 2] = z;
  return true;
}

/** 점에서 가장 가까운 눈까지의 거리(m). */
export function eyeAway({ x, y, z, more, count }, at) {
  let least = Math.hypot(at.x - x, at.y - y, at.z - z);
  for (let i = 0; i < count * 3; i += 3) least = Math.min(least, Math.hypot(at.x - more[i], at.y - more[i + 1], at.z - more[i + 2]));
  return least;
}

/** 점에서 가장 먼 눈까지의 거리(m). 기준 눈과 더한 눈을 모두 본다. */
export function eyeFurthest({ x, y, z, more, count }, at) {
  let most = Math.hypot(at.x - x, at.y - y, at.z - z);
  for (let i = 0; i < count * 3; i += 3) most = Math.max(most, Math.hypot(at.x - more[i], at.y - more[i + 1], at.z - more[i + 2]));
  return most;
}

/** 점에서 상자까지의 거리(m). */
export const boxAway = (boxes, b, x, y, z) => Math.hypot(Math.max(boxes[b] - x, 0, x - boxes[b + 3]), Math.max(boxes[b + 1] - y, 0, y - boxes[b + 4]), Math.max(boxes[b + 2] - z, 0, z - boxes[b + 5]));

/** 상자에서 가장 가까운 눈까지의 거리(m). (x, y, z)는 상자를 담은 메시의 자리이고, 더한 눈은 앞의 `count` 개만 본다. 더한 눈이 없는 `{ x, y, z }` 도 받는다. */
export function seatAway(eye, boxes, b, x, y, z, count = eye.count ?? 0) {
  let least = boxAway(boxes, b, eye.x - x, eye.y - y, eye.z - z);
  for (let i = 0; i < count * 3; i += 3) least = Math.min(least, boxAway(boxes, b, eye.more[i] - x, eye.more[i + 1] - y, eye.more[i + 2] - z));
  return least;
}

/** 이번에 이 상자를 그리는가. 그리면 0, 지도에 이미 있어 건너뛰면 -1, 모든 눈에서 `end` 밖이면 가장 가까운 눈까지의 거리다. */
export function seatTurn(eye, boxes, b, x, y, z, end) {
  const { more, adding, count = 0 } = eye, last = count - 1, before = seatAway(eye, boxes, b, x, y, z, adding ? last : count);
  if (!adding) return before > end ? before : 0;
  if (before <= end) return -1;
  const now = boxAway(boxes, b, more[last * 3] - x, more[last * 3 + 1] - y, more[last * 3 + 2] - z);
  return now > end ? Math.min(before, now) : 0;
}
