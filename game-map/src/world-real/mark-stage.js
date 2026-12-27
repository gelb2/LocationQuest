// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 걷는 길과 고른 장소의 표시를 어느 모습으로 그릴지 조건표의 `mark` 로 정한다. 전투에서는 둘 다 그리지 않는다.
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, nearer, pixelScale, stageOf } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';
import { stageEye } from './stage-pick.js';

const { mark } = drawRules({ touch });
/** 임포스터의 단계와, 그리지 않는 단계. */
export const { picture, gone } = mark;
const fromAbove = { m: mark.end.above };

/** 1m가 1m 앞에서 차지하는 그림 화소. `pictureTall()` 은 그림의 세로 화소다. 주지 않으면 이 장의 본 카메라로 셈해 둔 값을 쓴다. */
export const markScale = (camera, pictureTall) => pictureTall ? pixelScale(camera, pictureTall()) : stageEye().scale;

const ahead = { x: 0, z: 0 };
/** 카메라 바로 아래의 땅. 평행하게 내려다보는 지도(`y` 가 땅의 높이)에서는 그림 한가운데의 땅이다. */
export function under(camera, y) {
  const { x, y: high, z } = camera.position, { elements: e } = camera.matrixWorld, away = camera.isPerspectiveCamera ? 0 : (high - y) / Math.max(.01, e[9]);
  ahead.x = x - e[8] * away; ahead.z = z - e[10] * away;
  return ahead;
}

/** 표시의 단계. `now` 는 지금 단계이고 처음에는 비운다. `size` 는 표시의 폭(m), `metres` 는 카메라에서, `beside` 는 카메라 바로 아래 땅에서 잰 거리다. 위에서 내려다보는 지도는 끝을 땅에서 잰다. */
export function markStage(now, camera, scale, size, metres, beside) {
  const above = !camera.isPerspectiveCamera || camera.userData.mapAerial === true, held = now === undefined ? undefined : now !== gone;
  if (!(above ? nearer(fromAbove, held, beside) : nearer(mark.end, held, metres))) return gone;
  // 평행하게 보면 멀어도 같은 크기다.
  return Math.min(picture, stageOf(mark, now, camera.isPerspectiveCamera ? metres : 1, scale, size));
}

/** 표시의 네모(낮은 쪽 x·y·z, 높은 쪽 x·y·z)가 본 화면에서 건물에 다 가렸는가. */
export const markCovered = (camera, x0, y0, z0, x1, y1, z1) => coveredByBuildings(camera, x0, y0, z0, x1, y1, z1);
