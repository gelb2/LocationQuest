// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import { useHint } from './hints.js';

const frontLimit = Math.cos(100 * Math.PI / 180);
// 자동 조종 중 앞에 쏠 적이 없으면 이 거리까지 따라붙은 뒤쪽 적을 쏜다.
export const rearReach = 60;
let rear = false;
const unlimited = { min: 0, max: Infinity, time: 0 };

function distanceTo(enemy, origin, sin, cos, driven, matches, mode) {
  if (!enemy.alive || !enemy.root.visible || !matches(mode, enemy)) return Infinity;
  const p = enemy.root.position, dx = p.x - origin.x, dz = p.z - origin.z;
  const flat = dx * dx + dz * dz;
  if (!driven && !(rear && flat <= rearReach ** 2) && dx * sin + dz * cos < frontLimit * Math.sqrt(flat)) return Infinity;
  const dy = p.y + enemy.aimY - origin.y;
  return flat + dy * dy;
}

function before(distance, id, otherDistance, otherId) {
  return distance < otherDistance || (distance === otherDistance && id < otherId);
}

export function targetLock(onSwitch = () => {}) {
  let excluded, turns = 0, canSwitch = false;
  let tracked, farSince = Infinity, pitchSince = Infinity, outOfRange = false;
  let aim = unlimited, shotOrigin;
  const rangeReleased = new WeakSet(), pitchReleased = new WeakMap();
  function shotDistance(enemy) {
    const p = enemy.root.position, dx = p.x - shotOrigin.x, dy = p.y - shotOrigin.y, dz = p.z - shotOrigin.z;
    return dx * dx + dy * dy + dz * dz;
  }
  function inRange(distance) {
    return distance >= aim.min ** 2 && distance <= aim.max ** 2;
  }
  function suppressed(enemy) {
    if ((pitchReleased.get(enemy) ?? -Infinity) > aim.time) return true;
    if (!rangeReleased.has(enemy)) return false;
    if (!inRange(shotDistance(enemy))) return true;
    rangeReleased.delete(enemy);
    return false;
  }
  function select(enemies, origin, yaw, driven, matches, mode, current) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    rear = false;
    if (!driven) rear = !enemies.some(enemy => distanceTo(enemy, origin, sin, cos, driven, matches, mode) < Infinity && inRange(shotDistance(enemy)) && !suppressed(enemy));
    const oldDistance = current && enemies.includes(current) ? distanceTo(current, origin, sin, cos, driven, matches, mode) : Infinity;
    const valid = oldDistance < Infinity && !suppressed(current);
    const distance = valid ? shotDistance(current) : Infinity;
    const inside = valid && inRange(distance);
    const tooFar = valid && (distance > (aim.max * 1.15) ** 2 || distance < aim.min ** 2);
    if (tracked !== current) { tracked = current; farSince = pitchSince = Infinity; }
    farSince = tooFar ? Math.min(farSince, aim.time) : Infinity;
    pitchSince = valid && aim.pitchBlocked ? Math.min(pitchSince, aim.time) : Infinity;
    const distanceExpired = aim.time - farSince >= 1.5 - 1e-9;
    const pitchExpired = aim.time - pitchSince >= 4 - 1e-9;
    if (!turns && inside && !pitchExpired) {
      outOfRange = false;
      canSwitch = false;
      for (const enemy of enemies) {
        if (enemy !== current && distanceTo(enemy, origin, sin, cos, driven, matches, mode) < Infinity && inRange(shotDistance(enemy)) && !suppressed(enemy)) {
          canSwitch = true;
          break;
        }
      }
      return current;
    }
    let count = 0;
    let nearest = null, nearestDistance = Infinity, next = null, nextDistance = Infinity;
    for (const enemy of enemies) {
      if (enemy === current || (!turns && enemy === excluded)) continue;
      const distance = distanceTo(enemy, origin, sin, cos, driven, matches, mode);
      if (distance === Infinity || !inRange(shotDistance(enemy)) || suppressed(enemy)) continue;
      count++;
      if (before(distance, enemy.id, nearestDistance, nearest?.id)) {
        nearest = enemy;
        nearestDistance = distance;
      }
      if (turns && inside && before(oldDistance, current.id, distance, enemy.id) && before(distance, enemy.id, nextDistance, next?.id)) {
        next = enemy;
        nextDistance = distance;
      }
    }
    if (!turns && valid && !distanceExpired && !pitchExpired && !nearest) {
      canSwitch = false;
      outOfRange = tooFar;
      return current;
    }
    const selected = next ?? nearest;
    if (valid && !inside) rangeReleased.add(current);
    if (pitchExpired) pitchReleased.set(current, aim.time + 3);
    if (turns) {
      turns--;
      if (current && selected) onSwitch();
      else excluded = current ?? excluded;
    }
    outOfRange = false;
    canSwitch = Boolean(selected) && ((inside && !pitchExpired) || count > 1);
    if (selected) excluded = null;
    return selected;
  }
  return {
    select(enemies, origin, yaw, driven, matches, mode, current, fireControl = unlimited) {
      aim = fireControl;
      shotOrigin = aim.origin ?? origin;
      do { current = select(enemies, origin, yaw, driven, matches, mode, current); } while (turns);
      return current;
    },
    next() { turns++; },
    suppressed,
    get canSwitch() { return canSwitch; },
    get outOfRange() { return outOfRange; },
    reset() {
      tracked = excluded = null;
      farSince = pitchSince = Infinity;
      turns = 0;
      canSwitch = outOfRange = false;
    },
  };
}

export function wireTargetLock(field) {
  const lock = field.targetLock = targetLock(() => useHint('battle-hint-target', field.records));
  window.addEventListener('lq:next-target', lock.next);
  return () => window.removeEventListener('lq:next-target', lock.next);
}
