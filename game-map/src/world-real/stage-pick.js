// 정본: [벽과 지붕의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
import { Vector3 } from 'three';
import { drawRules, pixelScale, stageOf } from '../shared/draw-rules.js';
import { stageEdges } from './stage-paint.js';

const none = 255;
/** 측정할 때만 쓰는 자리. 번호를 적으면 거리를 보지 않고 모두 그 단계로 그린다. */
export const stageHold = { level: undefined };
/** 한 장의 본 카메라와 조건표. 모든 메시가 함께 쓴다. */
const now = { frame: 0, camera: undefined, scale: 1, rules: drawRules() };

/** 한 장의 시작에 한 번 부른다. `height` 는 그림의 세로 화소다. 카메라나 조건표가 앞 장과 다르면 참을 준다.
 * 메시마다의 이력은 바로 앞 장의 번호일 때만 잇는다(`stageAt`). 다르면 번호를 하나 건너뛰어, 메시를 훑지 않고 모든 이력을 한 번에 끊는다. */
export function openStages(camera, height, options) {
  const rules = drawRules(options), fresh = camera !== now.camera || rules !== now.rules;
  now.frame += fresh ? 2 : 1;
  now.camera = camera;
  now.rules = rules;
  const [lod, picture] = rules.wall.edges, scale = now.scale = pixelScale(camera, height);
  stageEdges.value.set(scale * lod.size / lod.px, scale * picture.size / picture.px);
  return fresh;
}
/** `camera` 로 보던 화면을 떠난다. 카메라를 놓아 다음 장이 같은 카메라로 열려도 앞의 단계를 잇지 않고, 조건표는 다음 화면(`options`)의 것으로 바꾼다.
 * 지도들이 함께 쓰므로 다른 지도의 카메라가 이미 묶였으면 그대로 두고 거짓을 준다. */
export function closeStages(camera, options) {
  if (now.camera && now.camera !== camera) return false;
  now.camera = undefined;
  now.rules = drawRules(options);
  return true;
}
export const stageFrame = () => now.frame;
/** 이 장의 본 카메라(`camera`), 1m가 1m 앞에서 차지하는 그림 화소(`scale`), 이 화면의 조건표(`rules`). */
export const stageEye = () => now;
const at = new Vector3(), ahead = new Vector3();
/** `frustum` 이 본 카메라의 것인가. 앞면이 눈에서 떨어진 거리와 보는 쪽이 같은지로 안다. */
export function ofMainEye(frustum) {
  const { camera } = now, [, , , , , { normal, constant }] = frustum.planes;
  if (!camera) return false;
  at.setFromMatrixPosition(camera.matrixWorld);
  ahead.setFromMatrixColumn(camera.matrixWorld, 2);
  return Math.abs(normal.dot(at) + constant + camera.near) < .01 && normal.dot(ahead) < -.9999;
}

export function stateOf(spans) {
  const { count } = spans;
  return spans.stage ??= { now: new Uint8Array(count).fill(none), seen: new Uint32Array(count) };
}

/** 구간 `i` 를 어느 단계(0~2)로 그릴지 조건표의 한 줄 `rule` 로 정한다. `scale` 은 1m가 1m 앞에서 차지하는 그림 화소다. LOD 의 셰이더가 두 자리에서 앞뒤의 모습과 같아지므로 섞지 않고 바로 바꾼다.
 * 본 카메라가 아닌 그림(건카메라, 재질을 준비하는 그림)은 그 자리에서 고르고 아무것도 기억하지 않는다. 물의 거울은 0m부터 임포스터다. */
export function stageAt(spans, rule, i, metres, camera, scale, size) {
  if (stageHold.level !== undefined) return stageHold.level;
  const last = rule.picture;
  if (camera.userData.mirror) return last;
  if (camera !== now.camera) return Math.min(last, stageOf(rule, undefined, metres, scale, size));
  const state = stateOf(spans), { frame } = now, held = state.now[i];
  // 앞 장에 없던 칸은 들고 나는 여유를 두지 않는다.
  const before = held === none || state.seen[i] + 1 < frame ? undefined : held;
  state.seen[i] = frame;
  return state.now[i] = Math.min(last, stageOf(rule, before, metres, scale, size));
}
