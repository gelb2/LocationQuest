// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)

/** 전투의 물체를 화면에 넣고 뺀다. `solid` 는 들어올 때 켜고, `drawn` 은 그릴 것이 생길 때 저마다 켠다. 물러날 때는 모두 끈다.
 * 셰이더 줄도 이 사이에만 새 조각을 숨긴다. */
export function battlePresence(field, solid, drawn) {
  return {
    enter() {
      field.weaveOpen();
      for (const object of solid) object.visible = true;
    },
    leave() {
      field.weaveClose();
      for (const object of solid) object.visible = false;
      for (const object of drawn) object.visible = false;
    },
  };
}
