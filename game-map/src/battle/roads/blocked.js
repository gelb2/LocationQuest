// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 지상 적의 앞을 막는 것. 건물과 다른 적을 재기만 하고 아무것도 바꾸지 않는다.
import { enemies } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';

const body = 4.5;

export function walled(x, z) {
  for (const b of field.cellOf(x, z)) if (!b.isDeck && !b.over && b.state === 'intact' && field.gap(b, x, z) === 0) return true;
  return false;
}
/** 건물이 8m 안에 있는 자리. 트인 곳에서는 몰려 있던 적이 흩어지면 틈이 나므로 앞차를 지나치지 않는다. */
export const alley = p => field.near(p.x, p.z, 8).some(b => !b.isDeck && !b.over && b.state === 'intact' && field.gap(b, p.x, p.z) < 8);
/** 비켜 갈 틈이 없어 지나치는 중인 앞차. 그 밖의 적과는 겹치지 않는다. */
export const passing = nav => field.clock < nav.pass ? nav.through : undefined;
/** 다음 걸음에 차체가 겹칠 만큼 더 가까워지는 지상 적. */
export function touching(e, nx, nz) {
  const p = e.root.position, through = passing(e.nav);
  for (const o of enemies) {
    if (o === e || o === through || !o.alive || o.kind === 'air') continue;
    const q = o.root.position, d = Math.hypot(q.x - nx, q.z - nz);
    if (d < body && d < Math.hypot(q.x - p.x, q.z - p.z) && Math.abs(q.y - p.y) < 4) return o;
  }
  return undefined;
}
export const overlapped = e => {
  const p = e.root.position;
  for (const o of enemies) if (o !== e && o.alive && o.kind !== 'air' && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < body && Math.abs(o.root.position.y - p.y) < 4) return true;
  return false;
};
export function sameEnd(a, b) {
  if (!a?.length || !b?.length) return false;
  const p = a[a.length - 1], q = b[b.length - 1];
  return Math.hypot(p[0] - q[0], p[1] - q[1]) < 12;
}
/** 앞으로 10m 안의 길에 차체가 걸리는 적. 차로로 옮겨 가려고 옆을 볼 때 나란히 선 적은 앞차가 아니다. */
export function ahead(nav, { root: { position: q } }) {
  for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 5); k < end; k++) if (Math.hypot(nav.path[k][0] - q.x, nav.path[k][1] - q.z) < body) return true;
  return false;
}
/** 길에서 앞차를 막 지난 점의 번호. */
export function beyond(nav, { root: { position: q } }) {
  let next = nav.i + 1;
  for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 16); k < end; k++) if (Math.hypot(nav.path[k][0] - q.x, nav.path[k][1] - q.z) < body + 2) next = k + 1;
  return next;
}
