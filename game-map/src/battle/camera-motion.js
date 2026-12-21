// 정본: [카메라와 화면](../../../design/BATTLE-CANON.md#카메라와-화면)
export const shortestTurn = delta => Math.abs(delta) <= Math.PI ? delta : Math.atan2(Math.sin(delta), Math.cos(delta));
const defaultAside = .5;
export const behind = heading => heading + Math.PI + defaultAside;

function place(out, target, dx, dz, angle, distance) {
  const horizontal = Math.cos(angle) * distance;
  out.set(target.x + dx * horizontal, target.y + Math.sin(angle) * distance, target.z + dz * horizontal);
}

export function orbit(out, target, yaw, pitch, distance, ground) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  place(out, target, dx, dz, pitch, distance);
  if (out.y >= ground(out.x, out.z) + .65) return;
  let low = pitch, high = Math.PI * .5;
  for (let i = 0; i < 7; i++) {
    const next = (low + high) * .5;
    place(out, target, dx, dz, next, distance);
    if (out.y >= ground(out.x, out.z) + .65) high = next;
    else low = next;
  }
  place(out, target, dx, dz, high, distance);
}
