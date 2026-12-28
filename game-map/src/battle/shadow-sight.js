// 정본: [유닛의 그림자](../../../design/BATTLE-CANON.md#유닛의-그림자)
// 움직이는 그림자가 본 화면이나 물의 거울에 닿는지 가린다. 그림자를 드리우는 것을 감싼 공을 해의 방향으로 가장 낮은 땅까지 쓸어, 그 자리가 어느 쪽에도 들지 않을 때만 뺀다.
import * as T from 'three';
import { shades } from '../shared/draw-rules.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { mirrorSight } from '../shared/mirror-sight.js';
import { sightOf } from './unit-draw-sight.js';

/** 그림자가 떨어질 수 있는 가장 낮은 땅(m). 두 도시의 가장 낮은 강바닥보다 낮다. */
const lowest = -15;
/** 가림을 견줄 때 그림자가 떨어진 땅에서 더 내려가 보는 길이(m)와, 땅을 다시 재는 움직임(m), 가림을 견주는 해의 가장 낮은 높이(사인)다. */
const below = 2, stir = 2, dusk = .05;
/** 게임의 값이다. 치트 검증판이 `spare` 를 끄면 화면에 닿지 않는 그림자까지 그린다. */
export const shadowSight = { spare: true };

/** 값은 배열로 주고받는다. 소수를 인자나 바깥 변수로 넘기면 부를 때마다 엔진이 객체를 만든다. */
export function openShadowSight() {
  const eye = sightOf(), glass = sightOf(), sky = sightOf(), sweep = new Float64Array(4), spot = new Float64Array(4), top = new Float64Array(1), round = new T.Sphere();
  const box = new Int32Array(6);
  let sun, view, mirrored = false;
  const seen = (balls, at) => eye.holds(balls, at, undefined, sweep) || mirrored && glass.holds(balls, at, undefined, sweep);
  /** `highest[at]` 는 가장 높은 곳이다. 해의 카메라는 제 +z 의 반대쪽을 본다. 거기에서 가장 낮은 땅까지 내려가는 길이만큼 쓸고, 그 카메라의 깊이보다 길게 쓸지 않는다. */
  function stretch(highest, at) {
    const { matrixWorld: { elements }, near, far } = sun, long = Math.min(Math.max(0, highest[at] - lowest) / Math.max(.02, elements[9]), far - near);
    for (let i = 0; i < 3; i++) sweep[i] = -elements[8 + i] * long;
  }
  const sight = {
    /** 그림자 지도의 한 칸이 가까운 도형을 쓸 만큼 작은지. */
    fine: true,
    /** `camera` 는 본 화면, `from` 은 해의 카메라, `width` 는 그림자 지도의 가로 칸 수다. */
    take(camera, from, width) {
      const texel = 2 / (from.projectionMatrix.elements[0] * width);
      sun = from; view = camera;
      sight.fine = texel <= shades.texel;
      // 그림자의 가장자리가 번지고 밀리는 몫이다.
      sweep[3] = .5 + 2 * texel;
      eye.take(camera); sky.take(from);
      mirrored = Boolean(mirrorSight.camera);
      if (mirrored) glass.take(mirrorSight.camera, true);
    },
    /** 한 기의 무리(unit-draw-sight.js 의 placeOf) 가운데 하나라도 그림자 지도에 드는지. */
    lit({ spots }) {
      for (let at = 0; at < spots.length; at += 4) if (spots[at + 3] >= 0 && sky.holds(spots, at)) return true;
      return false;
    },
    /** 한 기의 그림자가 보이는 자리에 닿는지. */
    reaches({ spots, bounds }) {
      if (!shadowSight.spare) return true;
      stretch(bounds, 4);
      for (let at = 0; at < spots.length; at += 4) if (spots[at + 3] >= 0 && seen(spots, at)) return true;
      return false;
    },
    /** 한 기의 그림자가 땅에 떨어지는 데까지 통째로 건물 뒤에 드는지. 물의 거울에 비치면 거짓이다. `land(x, z, y)` 는 땅의 높이다. */
    covered({ spots, bounds, ground }, land) {
      const { matrixWorld: { elements } } = sun;
      if (elements[9] < dusk) return false;
      const x = -elements[8] / elements[9], z = -elements[10] / elements[9];
      let far = !(Math.abs(bounds[4] - ground[2]) < stir);
      for (let i = 0; i < 2 && !far; i++) far = !(Math.abs(bounds[i * 2] + bounds[3 + i * 2] - ground[i]) < stir * 2);
      if (far) {
        // 바로 밑의 땅과 그림자가 떨어지는 땅 가운데 낮은 쪽까지 본다. 멈춘 기체의 땅은 다시 재지 않는다.
        ground[0] = bounds[0] + bounds[3]; ground[1] = bounds[2] + bounds[5]; ground[2] = bounds[4];
        const first = land(ground[0] / 2, ground[1] / 2, bounds[1]), drop = Math.max(0, bounds[4] - first);
        ground[3] = Math.min(first, land(ground[0] / 2 + x * drop, ground[1] / 2 + z * drop, first)) - below;
      }
      const long = Math.max(0, bounds[4] - ground[3]), wide = sweep[3];
      for (let i = 0; i < 3; i++) {
        const way = i === 0 ? x * long : i === 1 ? -long : z * long;
        box[i] = Math.floor(Math.min(bounds[i], bounds[i] + way) - wide); box[3 + i] = Math.ceil(Math.max(bounds[3 + i], bounds[3 + i] + way) + wide);
      }
      box[1] = Math.floor(Math.min(bounds[1], ground[3]));
      if (!coveredByBuildings(view, box[0], box[1], box[2], box[3], box[4], box[5], 0)) return false;
      if (mirrored) for (let at = 0; at < spots.length; at += 4) if (spots[at + 3] >= 0 && glass.holds(spots, at, undefined, sweep)) return false;
      return true;
    },
    /** 메시를 감싸는 공으로 본다. 화면에 드는지를 스스로 셈하면서 공을 적어 두지 않는 메시(ruin-walls.js)는 언제나 닿는 것으로 본다. */
    meets(mesh) {
      if (!shadowSight.spare || !mesh.frustumCulled || !mesh.boundingSphere && Object.hasOwn(mesh, 'intersectsFrustum')) return true;
      const { geometry } = mesh;
      if (mesh.boundingSphere === null) mesh.computeBoundingSphere();
      else if (mesh.boundingSphere === undefined && geometry.boundingSphere === null) geometry.computeBoundingSphere();
      round.copy(mesh.boundingSphere ?? geometry.boundingSphere);
      if (round.isEmpty()) return true;
      round.applyMatrix4(mesh.matrixWorld);
      round.center.toArray(spot); spot[3] = round.radius;
      top[0] = spot[1] + spot[3];
      stretch(top, 0);
      return seen(spot, 0);
    },
  };
  return sight;
}
