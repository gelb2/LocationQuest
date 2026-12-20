// 정본: [카메라와 화면](../../../game-mode/README.md#카메라와-화면)
export const shortestTurn = delta => Math.atan2(Math.sin(delta), Math.cos(delta));
export const maxTurn = 25 * Math.PI / 180;
export const asideHold = 4;
export const viewPause = 3;

export function followYaw(yaw, desired, dt, resumedFor) {
  const distance = shortestTurn(desired - yaw), ease = Math.min(1, resumedFor / viewPause);
  const limit = maxTurn * dt * ease;
  return yaw + Math.max(-limit, Math.min(limit, distance * (1 - Math.exp(-2 * dt))));
}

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
