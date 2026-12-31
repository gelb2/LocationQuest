// 정본: [벽과 지붕의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
import { Vector3 } from 'three';
import { drawRules, pixelScale, stageOf } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';
import { stageEdges } from './stage-paint.js';

const none = 255;
/** 측정할 때만 쓰는 자리. 번호를 적으면 거리를 보지 않고 모두 그 단계로 그린다. */
export const stageHold = { level: undefined };
/** 한 장의 본 카메라와 조건표. 모든 메시가 함께 쓴다. `owner` 는 이 화면을 맡은 지도, `release` 는 그 지도가 단계와 함께 놓을 것(건물 가림, 눈)을 놓는 함수다. */
const now = { frame: 0, camera: undefined, scale: 1, rules: drawRules({ touch }), height: 0, owner: undefined, release: undefined };

/** 이 카메라와 조건표로 단계를 고르게 한다. */
function bind(camera, height, rules) {
  now.rules = rules;
  const [lod, picture] = rules.wall.edges, scale = now.scale = pixelScale(camera, height);
  stageEdges.value.set(scale * lod.size / lod.px, scale * picture.size / picture.px);
}
/** 한 장의 시작에 한 번 부른다. `height` 는 그림의 세로 화소다. 카메라나 조건표가 앞 장과 다르면 참을 주고 `release(false)` 로 앞의 가림을 놓는다.
 * 메시마다의 이력은 바로 앞 장의 번호일 때만 잇는다(`stageAt`). 다르면 번호를 하나 건너뛰어, 메시를 훑지 않고 모든 이력을 한 번에 끊는다. */
export function openStages(camera, height, options, owner, release) {
  const rules = drawRules(options), fresh = owner !== now.owner || camera !== now.camera || rules !== now.rules;
  now.frame += fresh ? 2 : 1;
  now.camera = camera;
  now.height = height;
  now.owner = owner;
  now.release = release;
  bind(camera, height, rules);
  if (fresh) release?.(false);
  return fresh;
}
/** 지도 `owner` 가 보던 화면을 떠난다. 카메라를 놓아 다음 장이 같은 카메라로 열려도 앞의 단계를 잇지 않고, 조건표는 다음 화면(`options`)의 것으로 바꾼다.
 * 지도들이 함께 쓰므로 다른 지도가 화면을 맡았으면 그대로 두고 거짓을 준다. `away` 가 거짓이면 같은 모드로 이어 가는 것이라 이력과 가림만 놓고 눈은 둔다. */
export function closeStages(owner, options, away = true) {
  const { release } = now;
  if (now.owner !== owner && (now.owner || now.camera)) return false;
  now.camera = undefined;
  now.rules = drawRules(options);
  if (away) now.owner = now.release = undefined;
  release?.(away);
  return true;
}
/** 화면에 보이지 않는 준비 그림을 `camera` 와 그 모드(`options`)의 조건표로 그린다. `work` 는 기다리지 않고 끝나는 일이다. 끝나면 보던 화면의 것으로 되돌린다.
 * 화면을 맡은 카메라와 같은 카메라라도 모드가 다르면 묶지 않은 것으로 쳐서, 그 이력을 읽지도 적지도 않는다. */
export function previewStages(camera, options, work) {
  const rules = drawRules(options), { camera: main, rules: before, scale, height } = now, { x, y } = stageEdges.value;
  if (camera === main && rules === before) return work();
  if (camera === main) now.camera = undefined;
  // 아직 한 장도 열지 않았으면 그림의 높이를 모른다. 조건표만 바꾼다.
  if (height) bind(camera, height, rules); else now.rules = rules;
  try { return work(); } finally {
    now.camera = main;
    now.rules = before;
    now.scale = scale;
    stageEdges.value.set(x, y);
  }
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
