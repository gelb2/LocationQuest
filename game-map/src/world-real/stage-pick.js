// 정본: [벽과 지붕의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
import { Vector3 } from 'three';
import { drawRules, fadeSeconds, pixelScale, stageOf } from '../shared/draw-rules.js';
import { shareStages, stageEdges } from './stage-paint.js';

const none = 255;
/** 측정할 때만 쓰는 자리. 번호를 적으면 거리를 보지 않고 모두 그 단계로 그린다. */
export const stageHold = { level: undefined };
/** 한 장의 본 카메라와 시각, 그 장에 넘어가는 몫. 모든 메시가 함께 쓴다. */
const now = { frame: 0, camera: undefined, scale: 1, turn: 0, rules: drawRules() };

/** 한 장의 시작에 한 번 부른다. `height` 는 그림의 세로 화소다. 단계가 바뀐 칸은 다음 0.25초의 처음에 함께 넘어가기 시작해 그 끝에 함께 마친다. 넘어가는 몫이 모든 칸에 같아 재질 하나에 값 하나면 된다. */
export function openStages(camera, height, seconds, options) {
  now.frame++;
  now.camera = camera;
  now.rules = drawRules(options);
  const [lod, picture] = now.rules.wall.edges, scale = now.scale = pixelScale(camera, height);
  stageEdges.value.set(scale * lod.size / lod.px, scale * picture.size / picture.px);
  const turn = Math.floor(seconds / fadeSeconds);
  shareStages(Math.min(1, Math.max(0, seconds / fadeSeconds - turn)));
  now.turn = turn;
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
  return spans.stage ??= { now: new Uint8Array(count).fill(none), next: new Uint8Array(count).fill(none), turn: new Float64Array(count), seen: new Uint32Array(count) };
}

/** 구간 `i` 를 어느 단계로 그릴지 조건표의 한 줄 `rule` 로 정한다. 머물면 단계(0~2), 넘어가는 중이면 `나가는 단계 + 들어오는 단계 × 4 + 16` 을 준다. `scale` 은 1m가 1m 앞에서 차지하는 그림 화소다.
 * 본 카메라가 아닌 그림(건카메라, 재질을 준비하는 그림)은 그 자리에서 고르고 아무것도 기억하지 않는다. 물의 거울은 0m부터 임포스터다. */
export function stageAt(spans, rule, i, metres, camera, scale, size) {
  if (stageHold.level !== undefined) return stageHold.level;
  const last = rule.picture;
  if (camera.userData.mirror) return last;
  if (camera !== now.camera) return Math.min(last, stageOf(rule, undefined, metres, scale, size));
  const state = stateOf(spans), { frame, turn } = now, fresh = state.seen[i] + 1 < frame || state.now[i] === none;
  state.seen[i] = frame;
  if (fresh) {
    // 앞 장에 없던 칸은 섞을 앞 모습이 없다.
    state.next[i] = none;
    return state.now[i] = Math.min(last, stageOf(rule, undefined, metres, scale, size));
  }
  if (state.next[i] !== none && turn > state.turn[i]) { state.now[i] = state.next[i]; state.next[i] = none; }
  if (state.next[i] === none) {
    const wanted = Math.min(last, stageOf(rule, state.now[i], metres, scale, size));
    if (wanted !== state.now[i]) { state.next[i] = wanted; state.turn[i] = turn + 1; }
  }
  return state.next[i] !== none && turn === state.turn[i] ? state.now[i] + state.next[i] * 4 + 16 : state.now[i];
}
