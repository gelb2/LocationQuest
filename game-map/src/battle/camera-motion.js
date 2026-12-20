// 정본: [카메라와 화면](../../../game-mode/README.md#카메라와-화면)
export const shortestTurn = delta => Math.abs(delta) <= Math.PI ? delta : Math.atan2(Math.sin(delta), Math.cos(delta));
export const maxTurn = 12 * Math.PI / 180;
export const turnThreshold = 35 * Math.PI / 180;
export const turnDelay = 1.5;
export const defaultAside = .5;
export const behind = heading => heading + Math.PI + defaultAside;

export function hullView(heading, yaw = behind(heading)) {
  let offset, followed, pending, elapsed, movingFor, direction;
  function rebase(nextHeading, nextYaw) {
    offset = shortestTurn(nextYaw - nextHeading);
    followed = nextHeading;
    pending = elapsed = movingFor = direction = 0;
  }
  rebase(heading, yaw);
  return {
    rebase,
    at(nextHeading) {
      const nextYaw = nextHeading + offset;
      rebase(nextHeading, nextYaw);
      return nextYaw;
    },
    step(heading, yaw, dt, follow) {
      if (!follow) { pending = elapsed = movingFor = direction = 0; return yaw; }
      const turn = shortestTurn(heading - followed);
      if (Math.abs(turn) > turnThreshold) {
        const side = Math.sign(turn);
        if (side !== pending) { pending = side; elapsed = 0; }
        else if ((elapsed += dt) >= turnDelay) {
          followed = heading;
          pending = elapsed = 0;
        }
      } else pending = elapsed = 0;

      const remaining = shortestTurn(followed + offset - yaw);
      if (Math.abs(remaining) < .0005) { movingFor = 0; return yaw; }
      const side = Math.sign(remaining);
      if (side !== direction) { direction = side; movingFor = 0; }
      movingFor += dt;
      const t = Math.min(1, movingFor / .65);
      const limit = maxTurn * dt * t * t * (3 - 2 * t);
      return yaw + Math.sign(remaining) * Math.min(limit, Math.abs(remaining) * -Math.expm1(-1.8 * dt));
    },
  };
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
