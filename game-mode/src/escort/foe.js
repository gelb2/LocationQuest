// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 적 하나가 지금 노리는 차. 우리 전차면 undefined, 호위전차면 그 기체다. 누구를 노릴지는 escortPort.enemyTarget 한 곳에서 정한다.
import { escortPort } from './escort-port.js';
import * as THREE from '../compat/three.js';

export const lookEvery = .5; // 표적을 다시 정하는 간격(초)
const eye = new THREE.Vector3(), line = new THREE.Vector3();

export function foeOf(e) {
  const { squad } = escortPort;
  if (!squad) return undefined;
  if (e.isJet) return e.foe?.live ? e.foe : undefined; // 전투기는 강하마다 한 번 정한다(enemies/jets.js)
  if (e.foe && !e.foe.live) e.foeAt = undefined; // 부서지거나 돌아간 표적은 바로 다시 고른다
  if (e.foeAt === undefined || escortPort.clock >= e.foeAt || e.foeAt > escortPort.clock + 1) {
    // 처음 고르는지를 foeAt 으로 읽으므로 고른 뒤에 적는다.
    const foe = escortPort.enemyTarget?.(e.kind, e.country, e);
    e.foeAt = escortPort.clock + lookEvery + e.id % 5 * .02;
    if (e.foe !== foe) e.foeSeenAt = undefined;
    e.foe = foe?.escort ? foe : undefined;
  }
  if (!e.foe) return undefined;
  if (e.foeSeenAt === undefined || escortPort.tick - e.foeSeenAt >= 8 || e.foeSeenAt > escortPort.tick + 3) {
    // 우리 전차에서 적을 보는 escortPort.sees 와 같은 주기와 여유다.
    e.foeSeenAt = escortPort.tick + e.id % 3;
    const p = e.root.position, q = e.foe.root.position;
    eye.set(q.x, q.y + 2.9, q.z);
    line.set(p.x, p.y + e.aimY + 1.1, p.z).sub(eye);
    const reach = line.length();
    e.foeSeen = escortPort.march(eye, line.divideScalar(reach || 1), reach - 1.5, 2, 1) === Infinity;
  }
  return e.foe;
}
/** 노리는 차가 건물과 땅에 가리지 않는지. */
export const seesFoe = e => !e.isJet && foeOf(e) ? e.foeSeen : escortPort.sees(e);
