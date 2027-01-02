// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
/**
 * 단추를 누른 손가락이 하나라도 있으면 프레임마다 `fire` 를 부른다. 쏠 수 있는지는 `fire` 가 정한다.
 * 손가락 자리는 열 칸을 미리 만들어 두어 누를 때도 늘지 않는다.
 */
export function heldTrigger(fire) {
  const fingers = [null, null, null, null, null, null, null, null, null, null];
  let down = 0;
  return {
    press(id) {
      const free = fingers.indexOf(null);
      if (free < 0 || fingers.includes(id)) return;
      fingers[free] = id; down++;
    },
    lift(id) {
      const at = fingers.indexOf(id);
      if (at < 0) return;
      fingers[at] = null; down--;
    },
    letGo() { fingers.fill(null); down = 0; },
    step() { if (down > 0) fire(); },
  };
}
