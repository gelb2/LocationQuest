// 정본: [다리 기둥 밀기](../../../design/BATTLE-CANON.md#다리-기둥-밀기)
// 전차와 다리 기둥. 직접 몰면 기둥을 밀고, 자동 주행은 차도 안에서 비켜 간다.
import { Vector3 } from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { touch } from './ground.js';

export function pierRam({ near, stands }) {
  const touching = [], looking = [], beside = [0, 0], travel = new Vector3(), contact = new Vector3();
  let body = 0; // 전차의 충돌 반지름. 원본 resolveTankBuildingCollisions 가 건넨다.
  /** 전차가 기둥에 닿은 걸음(원본 resolveTankBuildingCollisions 가 부른다). 직접 몰 때만 밀린다. 자동 주행은 막지도 무너뜨리지도 않는다. */
  field.ramPiers = (dt, sinY, cosY, drive, reach) => {
    body = reach;
    if (!field.driven()) return;
    const { x, y, z } = tankRoot.position, way = Math.sign(drive.linearVel || 1), list = near(x, z, 8, touching);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.state !== 'intact' || c.inRoad) continue;
      const [cx, cz] = touch(c, tankRoot.position.x, tankRoot.position.z), dx = tankRoot.position.x - cx, dz = tankRoot.position.z - cz, dist = Math.hypot(dx, dz);
      if (dist >= reach || !stands(c) || y >= c.roof) continue;
      field.ram(c, dt, dx, dz, dist, reach, drive, travel.set(sinY * way, 0, cosY * way), contact.set(cx, c.baseY + 3, cz));
    }
  };
  /** 옆 자리 (x, z) 가 차도이고 다른 기둥에 닿지 않는지. */
  function clearBeside(x, z, passed) {
    const { tile } = passed.pier, [ox, oz] = tile.offset;
    if (!tile.roadsAt?.(x - ox, z - oz).length) return false;
    for (let i = 0; i < looking.length; i++) { const c = looking[i]; if (c !== passed && stands(c) && Math.hypot(c.x - x, c.z - z) < body + c.r) return false; }
    return true;
  }
  /** 자동 주행이 겨눌 점. 앞의 기둥을 차도 안에서 옆으로 비켜 갈 수 있으면 그 옆 자리이고, 아니면 가던 점 그대로다(기둥은 길을 막지 않는다). */
  field.aroundPiers = point => {
    const { x, y, z } = tankRoot.position, long = Math.hypot(point[0] - x, point[1] - z);
    if (!long || !body) return point;
    const ux = (point[0] - x) / long, uz = (point[1] - z) / long, list = near(x, z, 34, looking);
    let first, nearest = 34, aside = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i], along = (c.x - x) * ux + (c.z - z) * uz, off = (c.x - x) * uz - (c.z - z) * ux;
      if (along <= 0 || along >= nearest || Math.abs(off) >= body + c.r || !stands(c) || y >= c.roof) continue;
      first = c; nearest = along; aside = off;
    }
    if (!first) return point;
    // 기둥을 둘러 충돌 원이 비껴가는 접선을 겨눈다. 옆 자리를 곧장 겨누면 그 원에 스친다.
    const keep = body + first.r, cx = first.x - x, cz = first.z - z, away = Math.hypot(cx, cz);
    if (away <= keep) return point;
    const sin = keep / away, cos = Math.sqrt(1 - sin * sin);
    for (let side = aside > 0 ? -1 : 1, tries = 0; tries < 2; tries++, side = -side) {
      const vx = (cx * cos + cz * sin * side) * cos, vz = (cz * cos - cx * sin * side) * cos;
      // .65 라디안보다 크게 꺾으면 조종이 제자리에서 돈다(navigation-pilot.js).
      if ((vx * ux + vz * uz) / Math.hypot(vx, vz) < Math.cos(.65) || !clearBeside(first.x + uz * keep * side, first.z - ux * keep * side, first)) continue;
      beside[0] = x + vx; beside[1] = z + vz;
      return beside;
    }
    return point;
  };
}
