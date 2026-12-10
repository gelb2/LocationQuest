import { Raycaster, Vector2, Vector3 } from 'three';

export const limits = Object.freeze({
  screenShare: 0.015, creativeShare: 0.5, angleDegrees: 55, imageMs: 1000, videoMs: 2000,
});

export function measureView(mesh, camera, blockers) {
  const { width, height } = mesh.geometry.parameters;
  const center = mesh.getWorldPosition(new Vector3());
  const normal = new Vector3(0, 0, 1).transformDirection(mesh.matrixWorld);
  const towardCamera = camera.getWorldPosition(new Vector3()).sub(center).normalize();
  const angleDegrees = Math.acos(Math.min(1, Math.max(-1, normal.dot(towardCamera)))) * 180 / Math.PI;
  const ray = new Raycaster();
  const sample = new Vector2();
  const columns = 16;
  const rows = 8;
  const projected = (x, y) => mesh.localToWorld(new Vector3(
    (x / columns - 0.5) * width, (y / rows - 0.5) * height, 0,
  )).project(camera);

  const points = Array.from({ length: rows + 1 }, (_, y) =>
    Array.from({ length: columns + 1 }, (_, x) => projected(x, y)));
  const corners = [points[0][0], points[0][columns], points[rows][columns], points[rows][0]];
  const zero = { screenShare: 0, creativeShare: 0, projectedShare: 0, angleDegrees };
  if (angleDegrees >= 90 || corners.some(point => point.z < -1 || point.z > 1)) return zero;

  let totalArea = 0;
  let visibleArea = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const cell = [points[y][x], points[y][x + 1], points[y + 1][x + 1], points[y + 1][x]];
      const area = Math.abs(cell.reduce((sum, point, i) => {
        const next = cell[(i + 1) % cell.length];
        return sum + point.x * next.y - next.x * point.y;
      }, 0)) / 2;
      totalArea += area;
      const point = projected(x + 0.5, y + 0.5);
      if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1) continue;
      ray.setFromCamera(sample.set(point.x, point.y), camera);
      const distance = point.unproject(camera).distanceTo(ray.ray.origin);
      ray.far = distance - 0.001;
      if (ray.intersectObjects(blockers, true).length === 0) visibleArea += area;
    }
  }
  return { screenShare: visibleArea / 4, creativeShare: visibleArea / totalArea, projectedShare: totalArea / 4, angleDegrees };
}

export function viewGate(kind, report) {
  const requiredMs = kind === 'video' ? limits.videoMs : limits.imageMs;
  const tolerance = 1e-10; // 투영 면적을 합할 때 생기는 부동소수점 오차.
  let started = null;
  let continuousMs = 0;
  let sent = false;
  function reset() { started = null; continuousMs = 0; }
  return {
    reset,
    update(now, measurement, active) {
      const meets = active && measurement.screenShare + tolerance >= limits.screenShare
        && measurement.creativeShare + tolerance >= limits.creativeShare
        && measurement.angleDegrees <= limits.angleDegrees + tolerance;
      if (!meets) reset();
      else {
        started ??= now;
        continuousMs = now - started;
        if (!sent && continuousMs >= requiredMs) {
          sent = true;
          report({ ...measurement, continuousMs });
        }
      }
      return { continuousMs, sent };
    },
  };
}
