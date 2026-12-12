// 정본: [DuskSortie 모형과 비행](../../../SKY-ADS-CANON.md#dusksortie-모형과-비행)
// 하늘 광고 매체의 길. DuskSortie의 조기경보기 원 선회(stepAwacs)와 보급기 경유점 비행(stepSupplyRoute)을
// m 단위로 옮겼다(DuskSortie game/encounter-runtime.js). THREE 없는 계산이라 node 시험에서도 돈다.
// 방향각은 DuskSortie와 같다: 전방 = (−sin yaw, 0, −cos yaw).

/** 원 선회 한 걸음: 일정 속도로 원을 돈다. 기수는 원의 접선 방향. */
export function stepOrbit(orbit, dt) {
  orbit.angle += orbit.sense * orbit.speed * dt / orbit.radius;
  const x = orbit.centre[0] + Math.cos(orbit.angle) * orbit.radius, z = orbit.centre[1] + Math.sin(orbit.angle) * orbit.radius;
  const tx = -Math.sin(orbit.angle) * orbit.sense, tz = Math.cos(orbit.angle) * orbit.sense;
  return { x, y: orbit.y, z, yaw: Math.atan2(-tx, -tz) };
}

/** 경유점 비행 한 걸음: 다음 경유점으로 곧게 일정 속도로 가고, 닿으면 다음 경유점으로 바꾼다. */
export function stepRoute(route, dt) {
  let [gx, gz] = route.waypoints[route.next], dx = gx - route.x, dz = gz - route.z, distance = Math.hypot(dx, dz);
  if (distance < 1e-6) {
    route.next = (route.next + 1) % route.waypoints.length;
    [gx, gz] = route.waypoints[route.next];
    dx = gx - route.x; dz = gz - route.z; distance = Math.hypot(dx, dz);
  }
  if (distance) {
    const step = Math.min(distance, route.speed * dt) / distance;
    route.x += dx * step; route.z += dz * step;
    route.yaw = Math.atan2(-dx, -dz);
  }
  return { x: route.x, y: route.y, z: route.z, yaw: route.yaw };
}

/**
 * 카메라 기준 원 선회: 원의 가장 가까운 호가 `anchor`(카메라 앞 거리·고른 높이)를 지나고, 원 중심은 그 뒤 `radius`m.
 * `flat`은 카메라가 보는 수평 방향, `rightward`는 화면 오른쪽 수평 방향(단위 벡터 [x, z]). 기체는 화면 왼쪽 밖에서 들어온다.
 */
export function planOrbit({ anchor: [ax, ay, az], flat: [fx, fz], rightward: [rx, rz] }, { radius, speed, reach }) {
  const centre = [ax + fx * radius, az + fz * radius], a0 = Math.atan2(az - centre[1], ax - centre[0]);
  // 각이 늘 때 화면 오른쪽으로 가는지: 접선(−sin a0, cos a0)과 오른쪽 방향의 내적.
  const sense = -Math.sin(a0) * rx + Math.cos(a0) * rz >= 0 ? 1 : -1;
  return { centre, y: ay, radius, speed, sense, angle: a0 - sense * reach / radius };
}

/**
 * 카메라 기준 경기장형 길: 가까운 다리는 `anchor`를 지나 화면을 왼쪽 밖(−reach)에서 오른쪽 밖(+reach)까지 곧게 가로지르고,
 * 먼 다리는 그 뒤 `depth`m. 경유점 순서는 오른쪽 가까이 → 오른쪽 멀리 → 왼쪽 멀리 → 왼쪽 가까이.
 */
export function planRacetrack({ anchor: [ax, ay, az], flat: [fx, fz], rightward: [rx, rz] }, { reach, depth, speed }) {
  const a = [ax - rx * reach, az - rz * reach], b = [ax + rx * reach, az + rz * reach];
  return { waypoints: [b, [b[0] + fx * depth, b[1] + fz * depth], [a[0] + fx * depth, a[1] + fz * depth], a],
    next: 0, x: a[0], y: ay, z: a[1], yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), speed };
}
