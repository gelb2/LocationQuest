// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 남은 잔해를 전차의 궤도로 갈아 가루로 만든다. 간 자리는 건물 기록의 `cleared` 에 적어 조각을 다시 열어도 비어 있다.
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { concrete, hueOf, powder } from './crumble-dust.js';
import { clearedKey } from './ground.js';
import { addBox, emptyBox } from './shadow-patch.js';

const gone = new Float64Array(6);

const settleFor = 2;    // 무너진 뒤 이만큼은 잔해가 그대로 남는다(초)
const nearby = [];

// 탱크의 발밑(앞 궤도는 좁고 뒤 궤도는 넓다). `more` 는 조각의 반지름이다.
const under = (x, z, more) => {
  const { x: tx, z: tz } = tankRoot.position, sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y), dx = x - tx, dz = z - tz, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  return Math.abs(lx) < (lz > 2.8 ? 3.9 : 6.2) + more && lz > -7 - more && lz < 8.6 + more;
};
/** 남아 있는 잔해를 밀면 닿은 것부터 두 걸음에 세 개까지 가루가 된다. */
export function grind() {
  const { x: tx, z: tz } = tankRoot.position, policy = late.steeringPolicy;
  if (Math.abs(policy.vL) + Math.abs(policy.vR) < .6) return;
  let left = 3;
  for (const b of field.near(tx, tz, 11, nearby)) {
    if (b.isDeck || b.state !== 'ruined' || !b.rubbleMesh || field.clock - b.fellAt < settleFor) continue;
    const data = b.rubbleMesh.userData, { scraps, points, cuts } = data;
    for (let i = scraps.length - 1; i >= 0 && left > 0; i--) {
      if (scraps[i] === false) continue;
      const at = i * 5, x = points[at], y = points[at + 1], z = points[at + 2], size = points[at + 3];
      if (!under(x, z, Math.min(1.6, size * .4))) continue;
      field.groundParts.erase(data, i);
      powder(x, Math.max(y, field.land(x, z)), z, size, points[at + 4] ?? concrete);
      left--;
    }
    if (left > 0) for (const wall of cuts) if (bite(b, wall)) { left--; break; }
    for (let u = -3; u <= 3; u++) for (let v = -4; v <= 4; v++) { const x = tx + u * 2, z = tz + v * 2; if (under(x, z, -.4) && field.gap(b, x, z) < 2) (b.cleared ??= new Set()).add(clearedKey(x, z)); }
  }
}
/** 들쭉날쭉 남은 벽에서 궤도에 닿은 칸 하나를 떼어 낸다. */
function bite(b, wall) {
  const at = wall.geometry.attributes.position, { array } = at, { start = 0, count } = wall.geometry.drawRange;
  for (let i = 0; i < count; i += 6) {
    const k = (start + i) * 3;
    if (array[k + 1] === -1e4) continue;
    let x = 0, y = -Infinity, z = 0;
    for (let c = 0; c < 6; c++) { x += array[k + c * 3] / 6; y = Math.max(y, array[k + c * 3 + 1]); z += array[k + c * 3 + 2] / 6; }
    if (!under(x + b.x, z + b.z, .5)) continue;
    emptyBox(gone);
    for (let c = 0; c < 6; c++) { const px = array[k + c * 3] + b.x, py = array[k + c * 3 + 1] + b.baseY, pz = array[k + c * 3 + 2] + b.z; addBox(gone, px, py, pz, px, py, pz); }
    for (let c = 0; c < 6; c++) { array[k + c * 3] = array[k]; array[k + c * 3 + 1] = -1e4; array[k + c * 3 + 2] = array[k + 2]; }
    at.addUpdateRange(k, 18); at.needsUpdate = true;
    powder(x + b.x, b.baseY + Math.max(.3, y * .5), z + b.z, 1.6, hueOf(b));
    field.shade(gone);
    return true;
  }
  return false;
}
