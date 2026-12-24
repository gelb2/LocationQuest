// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)

/** 조각에 붙은 묶음을 숨기고 보이는 일을 혼자 맡는다. 다른 코드는 숨길 까닭을 걸고 풀기만 한다.
 * 까닭이 하나도 없을 때만 보이므로, 한쪽이 풀어도 다른 쪽이 숨긴 묶음은 나오지 않는다. 걸린 까닭은 `userData.held` 에 있고 검사가 읽는다. */
export function shownParts() {
  function hold(group, why) {
    (group.userData.held ??= new Set()).add(why);
    group.visible = false;
  }
  function free(group, why) {
    const { held } = group.userData;
    held?.delete(why);
    group.visible = !held?.size;
  }
  return { hold, free, put(group, why, on) { (on ? hold : free)(group, why); return group.visible; } };
}
