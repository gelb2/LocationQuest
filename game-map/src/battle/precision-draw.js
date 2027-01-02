// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 정밀공습의 기체를 거리 끝, 화면 밖, 건물에 가림, 거리 단계의 차례로 고른다. 먼 것은 유닛과 같은 그림판 드로우콜에 놓는다. 모형은 as03-model.js 다.
import { Quaternion, Vector3 } from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { unitLayer } from '../shared/unit-layers.js';
import { rules } from '../world-real/lod.js';
import { makeAS03 } from './as03-model.js';
import { view } from '../render/effect-view.js';
import { fastest } from './precision-flight.js';
import { coverOf, openStage } from '../render/stage.js';
import { sightOf } from '../render/unit-draw-sight.js';

/** 기체를 만들고 고르는 쪽. 로딩에서 한 번 연다. `craft` 를 makePrecision 에 넘기면 풀의 칸마다 하나씩 만든다. `clock()` 은 전투의 시계다. */
export function openPrecisionDraw({ clock }) {
  const crafts = [], sight = sightOf(), eye = new Vector3(), within = new Vector3(), turn = new Quaternion(), ball = new Float64Array(4), plain = { level: 0, prior: 0, blend: -1 }, mixed = { level: 0, prior: 1, blend: .5 };
  const { picture, gone } = rules.as03;
  let pictured;

  function craft() {
    const root = makeAS03(), model = root.userData.as03;
    // 붉은 눈의 빛무리와 배기 불꽃까지 담는 반지름이다.
    const each = { root, model, firing: false, reach: model.long * .75, stage: openStage(rules.as03, model.long) };
    root.traverse(object => object.layers.set(unitLayer));
    root.visible = false;
    model.show(plain);
    crafts.push(each);
    return { root, mounts: model.mounts,
      renew() { each.stage.renew(); },
      fire(on) { each.firing = on; } };
  }
  /** 카메라가 동체 상자 안이면 화면을 덮은 속면만 보인다. */
  function inside({ root, model }) {
    const box = model.tiers[0].boundingBox, at = within.copy(eye).sub(root.position).applyQuaternion(turn.copy(root.quaternion).invert());
    return at.x > box.min.x - .5 && at.x < box.max.x + .5 && at.y > box.min.y - .5 && at.y < box.max.y + .5 && at.z > box.min.z - .5 && at.z < box.max.z + .5;
  }
  function arrange(cards, camera) {
    if (view.rehearsing) return;
    let taken = false;
    for (let i = 0; i < crafts.length; i++) {
      const each = crafts[i], { root, model, stage } = each;
      if (!root.visible) { stage.renew(); continue; }
      if (!taken) { taken = true; eye.setFromMatrixPosition(camera.matrixWorld); sight.take(camera); }
      const { x, y, z } = root.position, { reach } = each;
      const away = Math.max(1, eye.distanceTo(root.position)), time = clock();
      stage.see(view.scale, away, time, pictured !== undefined);
      ball[0] = x; ball[1] = y; ball[2] = z; ball[3] = reach;
      root.unseen = stage.level >= gone && stage.blend < 0 || !sight.holds(ball, 0) || inside(each)
        || coveredByBuildings(camera, x - reach, y - reach, z - reach, x + reach, y + reach, z + reach, fastest);
      if (root.unseen) continue;
      model.show(stage);
      model.animate(time, each.firing);
      // 방금 켠 부품은 숨은 동안 행렬이 밀려 있다.
      root.updateWorldMatrix(false, true);
      model.face(camera);
      const cover = pictured === undefined ? 0 : coverOf(stage, picture);
      if (cover) cards.put(pictured, model.frame.matrixWorld, cover, 0, 1);
    }
  }
  return {
    craft, crafts,
    /** 풀을 만든 뒤에 읽는다. 기체의 도형을 함께 쓰므로 한 대만 찍는다. */
    get shots() { return crafts.length ? crafts[0].model.shots : []; },
    take(ids) { [pictured] = ids; },
    arrange,
    /** 준비 그림. 첫 기체는 평소의 재질, 둘째는 단계를 바꾸는 재질로 세워 모두 엮는다. */
    warm(on, spot) {
      for (let i = 0; i < crafts.length; i++) {
        const { root, model } = crafts[i];
        if (on) root.position.copy(spot);
        root.visible = on; root.unseen = false;
        model.show(on && i ? mixed : plain);
      }
    },
    dispose() { for (const { model } of crafts) model.dispose(); crafts.length = 0; },
  };
}
