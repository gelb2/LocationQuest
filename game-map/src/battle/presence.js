// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { restCuts } from './cut.js';

/** 전투의 물체를 화면에 넣고 뺀다. `solid` 는 들어올 때 켜고, `drawn` 은 그릴 것이 생길 때 저마다 켠다. 물러날 때는 모두 끈다.
 * 차의 운전과 사람이 비키는 일도 이 사이에만 한다. `lamps` 는 점광이 달린 물체다. */
export function battlePresence({ field, batches, shadows, renderer, lamps }, solid, drawn) {
  // 탐색에서는 늘 숨어 있다. 탐색의 셰이더를 준비할 때 건너뛴다(tile-warm.js).
  const all = [...solid, ...drawn], shown = all.map(() => false);
  for (const object of all) object.userData.battleOnly = true;
  return {
    /** 그림을 미리 준비하는 동안에만 켜거나 끈다. */
    previews: {
      previewLights(on) { for (const object of lamps) object.visible = on; },
      /** 탐색으로 나왔을 때처럼 전투의 물체와 빛을 모두 끈 채로 부르고, 부른 뒤 바로 되돌린다. */
      unseen(work) {
        for (let i = 0; i < all.length; i++) { shown[i] = all[i].visible; all[i].visible = false; }
        try { return work(); } finally { for (let i = 0; i < all.length; i++) all[i].visible = shown[i]; }
      },
    },
    enter() {
      for (const object of solid) object.visible = true;
      batches.leave(false);
      field.startDrivers();
      field.enterStreets();
    },
    /** 움직이던 것을 마저 끝내고 전투의 물체를 끈다. */
    leave() {
      field.restDrivers();
      field.endFalls();
      field.updateDecks(60);
      field.leaveStreets();
      for (const object of solid) object.visible = false;
      for (const object of drawn) object.visible = false;
    },
    /** 탐색은 묶음을 다시 적지 않는다. 멈춘 것만 남긴 그림을 마지막으로 적는다. */
    settle() {
      batches.leave(true);
      batches.sync();
      field.showTrees();
      restCuts(shadows);
      shadows.moved();
      renderer.shadowMap.needsUpdate = true;
    },
  };
}
