// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 걷는 길과 고른 장소의 표시를 어느 모습으로 그릴지 조건표의 `mark` 로 정한다. 전투에서는 둘 다 그리지 않는다.
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, stageOf } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';

const { mark } = drawRules({ touch });
/** 임포스터의 단계와, 그리지 않는 단계. */
export const { picture, gone } = mark;

const fromAbove = camera => !camera.isPerspectiveCamera || camera.userData.mapAerial === true;

/** 카메라에서 `metres` 떨어진 표시의 단계. `now` 는 지금 단계이고 처음에는 비운다.
 * 위에서 내려다보는 지도는 눈이 땅에서 1km 넘게 떨어진다. 표의 끝은 땅에서 볼 때의 값이라 거기에서는 끝을 두지 않는다. 고른 길과 장소가 지도에서 사라지지 않는다. */
export function markStage(now, metres, camera) {
  const stage = stageOf(mark, now, metres);
  return stage === gone && fromAbove(camera) ? picture : stage;
}

/** 표시의 네모(낮은 쪽 x·y·z, 높은 쪽 x·y·z)가 본 화면에서 건물에 다 가렸는가. */
export const markCovered = (camera, x0, y0, z0, x1, y1, z1) => coveredByBuildings(camera, x0, y0, z0, x1, y1, z1);
