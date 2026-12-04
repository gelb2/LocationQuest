import { Vector3 } from 'three';

const forward = new Vector3();
const steps = [130, 190, 280, 420, 640, 960];

/** Centre and half width of the ground that needs shadows. Half widths come in steps so zooming rarely redraws the map. */
export function shadowArea(camera, [west, north, east, south], compact, floor = 6) {
  camera.getWorldDirection(forward);
  const drop = Math.max(.02, -forward.y), height = Math.max(4, camera.position.y - floor);
  const toGround = height / drop;
  let reach, along;
  if (camera.isPerspectiveCamera) {
    along = Math.min(toGround, 60 + height * 1.4, 260);
    reach = along * 1.05 + height * .5 + (compact ? 20 : 45);
  } else {
    along = toGround;
    reach = Math.hypot(camera.top, camera.right) / camera.zoom * .92;
  }
  const limit = Math.max(east - west, south - north) * .68;
  return {
    x: Math.min(east, Math.max(west, camera.position.x + forward.x * along)),
    z: Math.min(south, Math.max(north, camera.position.z + forward.z * along)),
    reach: Math.min(limit, steps.find(step => step >= reach) ?? limit),
  };
}
