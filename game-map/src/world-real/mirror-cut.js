// 정본: [거울에 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거울에-그리는-것)
import { stageKind } from './stage-paint.js';

// 물의 거울(water.js sharedMirror)에 비치지 않는 것을 가린다. 거울 카메라의 `userData` 에 조건표의 줄(`mirror`), 수면의 높이(`waterY`), 끝(`mirrorEnd`)이 적혀 있다.

/** 세계 좌표의 네모가 거울의 끝 밖인가. 눈에서 잰 수평 거리로 본다. */
export function pastMirror({ userData: { mirrorEnd }, matrixWorld: { elements: eye } }, x0, z0, x1, z1) {
  const dx = Math.max(x0 - eye[12], 0, eye[12] - x1), dz = Math.max(z0 - eye[14], 0, eye[14] - z1);
  return dx * dx + dz * dz > mirrorEnd * mirrorEnd;
}
/** 세계 좌표의 상자가 거울에 비치지 않는가. 수면 위로 솟지 않았거나 거울의 끝 밖이다. 전용 모형(`landmark`)이 높이 솟았으면 끝 밖에서도 비춘다. */
export function unmirrored(camera, landmark, x0, y0, z0, x1, y1, z1) {
  const { waterY, mirror } = camera.userData;
  return y1 <= waterY + mirror.dry || !(landmark && y1 - y0 >= mirror.tall) && pastMirror(camera, x0, z0, x1, z1);
}

/** 도형에서 가장 높이 솟은 칸의 높이(m). 칸으로 나누지 않은 도형은 통째로 잰다. */
function tallest(geometry) {
  const { spans } = geometry.userData;
  if (!spans) { if (!geometry.boundingBox) geometry.computeBoundingBox(); return geometry.boundingBox.max.y - geometry.boundingBox.min.y; }
  let most = 0;
  for (let i = 0; i < spans.count; i++) most = Math.max(most, spans.boxes[i * 6 + 4] - spans.boxes[i * 6 + 1]);
  return most;
}
const towers = new WeakMap(), none = [];
/** 조각의 자식 가운데 `tall` m 넘게 솟은 전용 모형이 든 것. 조각에 무엇이 붙거나 떠난 뒤에만 다시 찾는다. */
export function towersOf(group, tall) {
  let kept = towers.get(group);
  if (kept?.size === group.children.length) return kept.standing;
  const standing = group.children.filter(child => {
    let found = false;
    child.traverse(({ isMesh, geometry, material }) => { found ||= Boolean(isMesh && stageKind(material) === 'landmark' && tallest(geometry) >= tall); });
    return found;
  });
  towers.set(group, kept = { size: group.children.length, standing: standing.length ? standing : none });
  return kept.standing;
}
