// 강하 컨테이너가 내릴 자리. 우리 전차의 네 방위에서 15~18m 를 지키고 건물·물·다리 난간을 비켜 돈다.

/** 투입 차례와 부포. 방향은 지도의 북·서·동·남이다(x 는 동쪽, z 는 남쪽). */
export const escortPosts = [
  { slot: 'agl', x: 0, z: -1 },
  { slot: 'kashtan', x: -1, z: 0 },
  { slot: 'cram', x: 1, z: 0 },
  { slot: 'hmg', x: 0, z: 1 },
];
export const landing = { near: 15, far: 18, rollout: 9.7 };
// 컨테이너(5.3 × 7.9m)의 귀퉁이까지와 두 기 사이의 가장 짧은 거리.
const reach = 4.8, apart = 9.6, radii = [16.5, 15, 18], turns = [0, 12, -12, 24, -24, 36, -36, 48, -48];
const wide = [60, -60, 80, -80, 100, -100, 125, -125, 150, -150, 180];

/** 한 자리의 나쁜 정도. 0 이면 그대로 쓴다. `ground` 는 { ready, height, water, buildings } 를 답한다. */
export function landingCost(ground, x, z, dx, dz, level, taken) {
  let cost = 0;
  for (const other of taken) if (Math.hypot(other.x - x, other.z - z) < apart) cost += 2000;
  if (!ground.ready(x, z)) return cost + 1000;
  const y = ground.height(x, z);
  // 전차가 있는 높이와 다르면 고가 위나 다리 밑이다.
  if (Math.abs(y - level) > 3) cost += 150;
  for (let i = 0; i <= 8; i++) {
    const a = i * Math.PI / 4, px = i < 8 ? x + Math.cos(a) * reach : x, pz = i < 8 ? z + Math.sin(a) * reach : z, wet = ground.water(px, pz);
    if (wet) cost += wet === 1 ? 90 : 40;
    if (Math.abs(ground.height(px, pz) - y) > 1.2) cost += 30;
  }
  cost += ground.buildings(x, z, reach) * 60;
  // 나오는 길. 막혔으면 밀고 나오므로 자리보다 가볍게 본다.
  const ex = x + dx * landing.rollout, ez = z + dz * landing.rollout;
  if (ground.water(ex, ez)) cost += 90;
  if (Math.abs(ground.height(ex, ez) - y) > 2.5) cost += 40;
  return cost + ground.buildings(ex, ez, 2.8) * 20;
}

/** `post` 쪽의 자리를 `out` 에 적는다. `taken` 은 먼저 정한 자리들이다. */
export function pickLanding(ground, center, post, taken, out) {
  const bearing = Math.atan2(post.x, post.z);
  let least = Infinity;
  const look = list => {
    for (const degrees of list) for (const radius of radii) {
      const a = bearing + degrees * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a), x = center.x + dx * radius, z = center.z + dz * radius;
      // 덜 돌수록 십자에 가깝다.
      const cost = landingCost(ground, x, z, dx, dz, center.y, taken) + Math.abs(degrees) * .25;
      if (cost < least) { least = cost; out.x = x; out.z = z; out.heading = a; }
      if (cost <= Math.abs(degrees) * .25) return true;
    }
    return false;
  };
  if (!look(turns) && least >= 180) look(wide);
  out.cost = least;
  return out;
}
