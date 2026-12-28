// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 달리는 차 한 대마다 그릴지와 단계를 고른다. 끝 거리, 화면, 건물의 가림, 화소로 잰 단계의 차례로 거른다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, hold, pixelScale } from '../shared/draw-rules.js';
import { cellSight } from './cell-sight.js';
import { touch } from './picture-size.js';
import { shareOf, stepOf } from './step-of.js';
import { pixelStep } from './thin-parts.js';

/** 멈췄다가 다시 달리는 차도 있어 가림은 늘 전투에서 가장 빠른 차(m/초)로 견준다. */
const fastest = 20;
/** 차 밑의 그늘이 차체 밖으로 나가는 길이(m)와, 앞을 비추는 빛의 가운데가 차 끝에서 떨어진 거리와 반지름(m). */
const spill = 1.2, beam = { ahead: 5.1, radius: 6 };

/** `count` 는 차의 수다. `mirrorY` 는 강 거울의 수면 높이이고, 거울이 없는 조각은 비운다. */
export function trafficView(count, mirrorY) {
  const now = new Int8Array(count).fill(-1), was = new Int8Array(count).fill(-1), since = new Float64Array(count), eye = new THREE.Vector3(), facing = new THREE.Vector3(), sight = cellSight(0, 0);
  // 차는 매 장 다시 고르므로 시야를 넓히지 않는다.
  let view, rule, scale = 0, seconds = 0, east = 0, south = 0, dark = false;
  const forget = index => { now[index] = was[index] = -1; return false; };
  const inView = (x, y, z, reach) => sight.ball(x + east, y, z + south, reach) || mirrorY !== undefined && sight.ball(x + east, 2 * mirrorY - y, z + south, reach);
  return {
    /** 마지막에 물은 차의 몸체(`body`)와 앞을 비추는 빛(`beam`)이 화면에 드는가. 몸체만 밖인 차는 빛만 그린다. */
    body: true, beam: true,
    /** 지금 단계와 앞 단계. 0 은 모형, 1 은 LOD 상자, 2 는 임포스터 상자다. `fade` 가 1보다 작은 동안 앞 단계가 반대 화소에 남는다. */
    now, was,
    /** 화면을 그리는 카메라로 고르기 시작한다. `camera` 는 조각 좌표의 카메라이고 `camera.view` 가 화면의 것이다. `streets` 는 차가 다니는 길을 모두 싸는 구다. 끝보다 멀면 거짓이고, 고를 것이 없다. */
    open(camera, time, fighting, lit, streets) {
      view = camera?.view ?? camera; seconds = time; dark = lit;
      if (!view) return this.body = this.beam = true;
      rule = drawRules({ battle: fighting, touch }).movingCar;
      eye.copy(camera.position); east = view.position.x - eye.x; south = view.position.z - eye.z;
      scale = pixelScale(view, 2 / (pixelStep.value || 2 / 1080));
      view.getWorldDirection(facing);
      if (view.isPerspectiveCamera && streets.distanceToPoint(eye) > rule.end.m * (1 + hold)) return false;
      sight.aim(view);
      return true;
    },
    /** 차 `index` 를 그리는지. 길이 `long`, 높이 `high`(m)인 차가 (x, y, z)에 서 있다. `pose` 는 차의 행렬이고 첫 축이 앞이다. */
    shows(index, x, y, z, long, high, pose) {
      if (!view) { now[index] = was[index] = 0; return true; }
      const flat = !view.isPerspectiveCamera;
      let away, metres;
      if (flat) {
        // 위에서 본 지도의 거리는 보는 곳에서 재고, 화소는 어디서나 같다.
        const down = facing.y < -.01 ? (y - eye.y) / facing.y : 0;
        away = Math.hypot(x - eye.x - facing.x * down, z - eye.z - facing.z * down); metres = 1;
      } else away = metres = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      const before = now[index], half = long / 2, stage = stepOf(rule, before < 0 ? undefined : before, metres, scale, long, away);
      const front = half + beam.ahead;
      this.body = inView(x, y + high / 2, z, half + spill);
      this.beam = dark && inView(x + pose[0] * front, y + pose[1] * front, z + pose[2] * front, beam.radius);
      if (stage === rule.gone && before < 0 || !this.body && !this.beam) return forget(index);
      if (coveredByBuildings(view, x + east - half, y, z + south - half, x + east + half, y + high, z + south + half, fastest)) return forget(index);
      if (before < 0) { now[index] = was[index] = stage; since[index] = -Infinity; } else if (stage !== before) { was[index] = before; now[index] = stage; since[index] = seconds; }
      if (stage === rule.gone && this.fade(index) >= 1) return forget(index);
      return true;
    },
    /** 새 단계가 나타난 몫(0~1). */
    fade: index => was[index] === now[index] ? 1 : shareOf(since[index], seconds),
  };
}
