// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { restCuts } from './cut.js';

/** 전투의 물체를 화면에 넣고 뺀다. `solid` 는 들어올 때 켜고, `drawn` 은 그릴 것이 생길 때 저마다 켠다. 물러날 때는 모두 끈다.
 * 차의 운전과 사람이 비키는 일도 이 사이에만 한다. */
export function battlePresence({ field, batches, shadows, renderer }, solid, drawn) {
  // 탐색에서는 늘 숨어 있다. 탐색의 셰이더를 준비할 때 건너뛴다(tile-warm.js).
  for (const object of [...solid, ...drawn]) object.userData.battleOnly = true;
  return {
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
