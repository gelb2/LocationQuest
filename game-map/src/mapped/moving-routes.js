// 정본: [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 탐색 지도에서 움직이는 분수 물줄기, 지상 전동차, 한강 유람선의 자리와 시각. 2D와 3D가 같은 길과 같은 시계로 읽는다.
// 길은 tools/geography/moving-routes.mjs 가 moving-routes.json 에 적는다. 크기와 속도는 표현값이다.
import records from './moving-routes.json' with { type: 'json' };

/** 편성 하나. 길이와 폭은 m, 속력은 초속 m, `fade` 는 선로 끝에서 나타나고 사라지는 거리다. */
export const train = { cars: 4, length: 19.5, gap: .8, width: 3.1, height: 3.4, speed: 12, fade: 40, deck: .2 };
export const boat = { count: 2, length: 32, width: 8, speed: 5 };
const pitch = train.length + train.gap, consist = train.cars * pitch;

/** 노즐의 물줄기 높이(m). 분수 가운데에서 잰 x, z 에 따라 물결이 퍼진다. 3D 셰이더(world-real/water-jets.js)도 같은 식이다. */
export const jetWave = { base: .4, swell: 2.4, beat: 1.6, ripple: .45 };
export const jetHeight = (x, z, seconds) => jetWave.base + jetWave.swell * (.5 + .5 * Math.sin(seconds * jetWave.beat - Math.hypot(x, z) * jetWave.ripple));

function path(points, x, z) {
  const count = points.length, route = { count, xs: new Float64Array(count), ys: new Float64Array(count), zs: new Float64Array(count), at: new Float64Array(count), length: 0 };
  points.forEach(([east, northing, y], i) => {
    route.xs[i] = x(east);
    route.ys[i] = y;
    route.zs[i] = z(northing);
    if (i) route.length += Math.hypot(route.xs[i] - route.xs[i - 1], route.zs[i] - route.zs[i - 1]);
    route.at[i] = route.length;
  });
  return route;
}

/** 조각 틀(`mapped/tile-index.js` 의 tileFrame)의 장면 좌표로 옮긴 길. 지도를 열 때 한 번 부른다. */
export function placeRoutes(frame) {
  // EPSG:5186의 원점(동경 127°, 북위 38°)은 동거 200000, 북거 600000이다.
  const [originX, originZ] = frame.point(127, 38), x = east => east - 200000 + originX, z = northing => 600000 - northing + originZ;
  const { at: [east, northing, y], nozzles, tile } = records.fountain;
  return {
    fountain: { tile, x: x(east), y, z: z(northing), nozzles },
    trains: records.trains.map(({ line, points }) => Object.assign(path(points, x, z), { line })),
    boat: path(records.boat.points, x, z),
  };
}

/** 움직이는 것 하나를 담는 줄의 자리. [x, y, z, dx, dz, 간 거리, 나타난 몫] 이다. 3D의 매 장은 이 줄 하나를 되쓴다. */
export const spotSize = 7, METRES = 5, SHOWN = 6;
const spot = new Float64Array(spotSize);

/** `room[METRES]` 만큼 간 자리와 수평 방향을 `room` 의 앞 다섯 칸에 적는다. 길 밖의 값은 끝에 멈춘다. 소수를 인자로 주고받지 않아 새 객체가 생기지 않는다. */
export function poseIn(route, room) {
  const { xs, ys, zs, at } = route, along = Math.max(0, Math.min(route.length, room[METRES]));
  let low = 1, high = route.count - 1;
  while (low < high) { const middle = low + high >> 1; if (at[middle] < along) low = middle + 1; else high = middle; }
  const span = at[low] - at[low - 1] || 1, part = (along - at[low - 1]) / span;
  room[0] = xs[low - 1] + (xs[low] - xs[low - 1]) * part;
  room[1] = ys[low - 1] + (ys[low] - ys[low - 1]) * part;
  room[2] = zs[low - 1] + (zs[low] - zs[low - 1]) * part;
  room[3] = (xs[low] - xs[low - 1]) / span;
  room[4] = (zs[low] - zs[low - 1]) / span;
}

/** `poseIn` 과 같은 자리를 `out`(x, y, z, dx, dz)에 적어 돌려준다. */
export function poseAt(route, metres, out) {
  spot[METRES] = metres;
  poseIn(route, spot);
  out.x = spot[0];
  out.y = spot[1];
  out.z = spot[2];
  out.dx = spot[3];
  out.dz = spot[4];
  return out;
}

/** `index` 번째 선로의 편성에서 `car` 번째 칸 가운데가 선로 처음에서 간 거리를 `room[METRES]` 에, 선로 끝에서 0이고 `train.fade` 보다 안쪽이면 1인 몫을 `room[SHOWN]` 에 적는다.
 * 거리가 0보다 작거나 선로보다 길면 그 칸은 선로 밖이다. 3D의 매 장에서 부른다. 소수를 돌려주는 함수를 거치면 객체가 생겨 셈을 여기에 편다. */
export function carIn(route, index, seconds, car, room) {
  room[METRES] = (seconds * train.speed + index * 137) % (route.length + consist) - car * pitch;
  room[SHOWN] = Math.max(0, Math.min(1, room[METRES] / train.fade, (route.length - room[METRES]) / train.fade));
}
/** `carIn` 의 거리. 2D 지도와 시험이 읽는다. */
export const carMetres = (route, index, seconds, car) => (carIn(route, index, seconds, car, spot), spot[METRES]);
/** 선로 끝에서 0, 끝에서 `train.fade` 보다 안쪽이면 1이다. */
export const carShown = (route, metres) => Math.max(0, Math.min(1, metres / train.fade, (route.length - metres) / train.fade));
export const boatMetres = (route, index, seconds) => (seconds * boat.speed + index * route.length / boat.count) % route.length;
