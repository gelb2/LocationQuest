// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 지상 적의 앞을 막는 것. 건물과 다른 적을 재기만 하고 아무것도 바꾸지 않는다.

const body = 4.5;
// 길의 점은 2m 간격이다. 앞길은 여덟 점까지 견주고, 만나는 자리가 네 점 안이면 그 앞에서 기다린다.
const reach = 8, room = 4;

export function createBlocked(ports) {
  function walled(x, z) {
    for (const b of ports.cellOf(x, z)) if (!b.isDeck && !b.over && b.state === 'intact' && ports.gap(b, x, z) === 0) return true;
    return false;
  }
  /** 건물이 8m 안에 있는 자리. 트인 곳에서는 몰려 있던 적이 흩어지면 틈이 나므로 앞차를 지나치지 않는다. */
  const alley = p => ports.near(p.x, p.z, 8).some(b => !b.isDeck && !b.over && b.state === 'intact' && ports.gap(b, p.x, p.z) < 8);
  /** 비켜 갈 틈이 없어 지나치는 중인 앞차. 그 밖의 적과는 겹치지 않는다. */
  const passing = nav => ports.clock() < nav.pass ? nav.through : undefined;
  /** 다음 걸음에 차체가 겹칠 만큼 더 가까워지는 지상 적. */
  function touching(e, nx, nz) {
    const p = ports.position(e), through = passing(e.nav);
    for (const o of ports.enemies) {
      if (o === e || o === through || !o.alive || o.kind === 'air') continue;
      const q = ports.position(o), d = Math.hypot(q.x - nx, q.z - nz);
      if (d < body && d < Math.hypot(q.x - p.x, q.z - p.z) && Math.abs(q.y - p.y) < 4) return o;
    }
    return undefined;
  }
  const overlapped = e => {
    const p = ports.position(e);
    for (const o of ports.enemies) if (o !== e && o.alive && o.kind !== 'air' && Math.hypot(ports.position(o).x - p.x, ports.position(o).z - p.z) < body && Math.abs(ports.position(o).y - p.y) < 4) return true;
    return false;
  };
  function sameEnd(a, b) {
    if (!a?.length || !b?.length) return false;
    const p = a[a.length - 1], q = b[b.length - 1];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) < 12;
  }
  /** 앞으로 10m 안의 길에 차체가 걸리는 적. 차로로 옮겨 가려고 옆을 볼 때 나란히 선 적은 앞차가 아니다. */
  function ahead(nav, enemy) {
    const q = ports.position(enemy);
    for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 5); k < end; k++) if (Math.hypot(nav.path[k][0] - q.x, nav.path[k][1] - q.z) < body) return true;
    return false;
  }
  /** `e` 와 `o` 의 앞길 16m 가 만나는 자리까지 `e` 가 더 멀면 그 사이의 점 수, 아니면 -1. 누가 물어도 같은 답이 나오게 번호가 앞선 적부터 견준다. */
  function later(e, o) {
    const swap = e.id > o.id, a = swap ? o.nav : e.nav, b = swap ? e.nav : o.nav;
    let least = Infinity, i = 0, j = 0;
    for (let k = 0; k < reach && k < least && a.i + k < a.path.length; k++) for (let n = 0; n < reach && k + n < least && b.i + n < b.path.length; n++) {
      const p = a.path[a.i + k], q = b.path[b.i + n];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < body) { least = k + n; i = k; j = n; }
    }
    if (least === Infinity) return -1;
    const mine = swap ? j : i, its = swap ? i : j;
    return mine > its || mine === its && swap ? mine : -1;
  }
  /** 두 앞길이 26도 안에서 나란한지. 한 길에서 몸을 돌리고 선 적은 옆길에서 온 적이 아니다. */
  function alongside(a, b) {
    const p = a.path[a.i], q = a.path[Math.min(a.i + 2, a.path.length - 1)], r = b.path[b.i], s = b.path[Math.min(b.i + 2, b.path.length - 1)];
    const ax = q[0] - p[0], az = q[1] - p[1], bx = s[0] - r[0], bz = s[1] - r[1];
    return ax * bx + az * bz > .9 * Math.hypot(ax, az) * Math.hypot(bx, bz);
  }
  /** 옆에서 같은 길로 들어오고, 길이 만나는 자리에 `e` 보다 먼저 닿는 적이 있는지. 그 자리가 10m 안일 때만 본다. */
  function yields(e) {
    const p = ports.position(e);
    for (const o of ports.enemies) {
      const { nav } = o;
      if (o === e || !o.alive || o.kind === 'air' || o.stationary || !nav?.path || nav.i >= nav.path.length) continue;
      // 쏘거나 기다리거나 비켜 가는 적은 곧 지나가지 않는다.
      if (nav.firing || nav.parked || nav.wait > 1.5 || nav.turn < nav.aside.length) continue;
      const q = ports.position(o);
      if (Math.hypot(q.x - p.x, q.z - p.z) > 24 || Math.abs(q.y - p.y) > 4 || alongside(e.nav, nav)) continue;
      // 굽은 길에서 내 앞길에 이미 들어선 앞차는 옆길에서 온 적이 아니다. 앞차 규칙이 줄을 세운다.
      if (ahead(e.nav, o) && !ahead(nav, e)) continue;
      const left = later(e, o);
      if (left >= 0 && left <= room) return true;
    }
    return false;
  }
  /** 길에서 앞차를 막 지난 점의 번호. */
  function beyond(nav, enemy) {
    const q = ports.position(enemy);
    let next = nav.i + 1;
    for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 16); k < end; k++) if (Math.hypot(nav.path[k][0] - q.x, nav.path[k][1] - q.z) < body + 2) next = k + 1;
    return next;
  }
  return { ahead, alley, beyond, overlapped, passing, sameEnd, touching, walled, yields };
}
