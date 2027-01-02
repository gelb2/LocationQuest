// 정본: [2D 지도와 핀](../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 3D 지도에서 움직이는 분수 물줄기, 전동차, 한강 유람선을 2D에 같은 길과 같은 시계로 그린다(mapped/moving-routes.js).
import { boat, boatMetres, carMetres, carShown, jetHeight, poseAt, train } from '../mapped/moving-routes.js';
import { rise } from './projection.js';

// 확대 단계(화소 하나의 m)가 이보다 멀면 그리지 않는다.
const far = { trains: 2, jets: 1.6 };
const pose = { x: 0, y: 0, z: 0, dx: 1, dz: 0 };
// 점묘. 선로 끝에서 전동차가 화소를 하나씩 채우며 나타난다.
const dither = (x, y) => (x * 7 + y * 13 & 15) / 16;

/** 앞이 `pose` 의 방향인 긴 네모를 화소로 채운다. `bow` 는 뾰족해지는 앞머리의 길이(m)다. `paint(front, side)` 는 그 자리의 색이다. */
function hull(ctx, camera, covered, over, length, width, bow, shown, paint) {
  const { metres } = camera, { canvas } = ctx, [px, py] = camera.project(pose.x, pose.z, pose.y), reach = Math.ceil(length / 2 / metres) + 1;
  if (px < -reach || py < -reach || px > canvas.width + reach || py > canvas.height + reach) return;
  const half = Math.max(width / 2, metres * .8), cx = Math.floor(px), cy = Math.floor(py);
  for (let row = -reach; row <= reach; row++) for (let col = -reach; col <= reach; col++) {
    const mx = (cx + col + .5 - px) * metres, mz = (cy + row + .5 - py) * metres, front = mx * pose.dx + mz * pose.dz, side = Math.abs(mz * pose.dx - mx * pose.dz), x = cx + col, y = cy + row;
    if (Math.abs(front) > length / 2 || side > (bow && front > length / 2 - bow ? half * (length / 2 - front) / bow : half) || shown < 1 && dither(x, y) >= shown) continue;
    // 옆면 한 줄을 아래에 그려 두께를 보인다.
    if (!covered(x, y + 1, over)) { ctx.fillStyle = '#2b333d'; ctx.fillRect(x, y + 1, 1, 1); }
    if (!covered(x, y, over)) { ctx.fillStyle = paint(front, side); ctx.fillRect(x, y, 1, 1); }
  }
}
const carPaint = (front, side) => side < train.width * .22 ? '#9aa0a6' : Math.abs(front) > train.length / 2 - 1.5 ? '#2a3846' : side > train.width * .38 ? '#2f8f5b' : '#d6d9dc';
const boatPaint = (front, side) => front > -12 && front < 6 && side < boat.width * .28 ? (side < boat.width * .12 ? '#c9ced2' : '#2a3846') : '#f2f3ee';

/**
 * `routes` 는 `placeRoutes` 가 돌려준 길이다. `covered(x, y, over)` 는 그 화소가 앞에 선 것에 가리는지이고, `over` 면 다리와 고가의 상판은 가리개로 치지 않는다.
 * `winter` 면 분수를 끈다.
 */
export function drawMoving(ctx, camera, routes, seconds, dusk, covered, winter) {
  const { metres } = camera;
  for (let index = 0; index < boat.count; index++) {
    poseAt(routes.boat, boatMetres(routes.boat, index, seconds), pose);
    // 배는 다리 밑을 지난다.
    hull(ctx, camera, covered, false, boat.length, boat.width, 7, 1, boatPaint);
  }
  if (metres <= far.trains) for (let line = 0; line < routes.trains.length; line++) for (let car = 0, route = routes.trains[line]; car < train.cars; car++) {
    const at = carMetres(route, line, seconds, car), shown = carShown(route, at);
    if (!(shown > 0)) continue;
    poseAt(route, at, pose);
    pose.y += train.deck + train.height;
    hull(ctx, camera, covered, true, train.length, train.width, 0, shown, carPaint);
  }
  if (metres > far.jets || winter) return;
  const { x, y, z, nozzles } = routes.fountain, [px, py] = camera.project(x, z, y), { canvas } = ctx;
  if (px < -80 / metres || py < -80 / metres || px > canvas.width + 80 / metres || py > canvas.height + 80 / metres) return;
  ctx.fillStyle = dusk ? '#bfe0ff' : '#eaf7ff';
  for (let i = 0; i < nozzles.length; i++) {
    const [dx, dz] = nozzles[i], col = Math.floor(px + dx / metres), foot = Math.floor(py + dz / metres), tall = Math.max(1, Math.round(jetHeight(dx, dz, seconds) * rise / metres));
    for (let up = 0; up < tall; up++) if (!covered(col, foot - up, false)) ctx.fillRect(col, foot - up, 1, 1);
  }
}
