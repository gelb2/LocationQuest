import { useHint } from './hints.js';

const frontLimit = Math.cos(100 * Math.PI / 180);

function distanceTo(enemy, origin, sin, cos, driven, matches, mode) {
  if (!enemy.alive || !enemy.root.visible || !matches(mode, enemy)) return Infinity;
  const p = enemy.root.position, dx = p.x - origin.x, dz = p.z - origin.z;
  const flat = dx * dx + dz * dz;
  if (!driven && dx * sin + dz * cos < frontLimit * Math.sqrt(flat)) return Infinity;
  const dy = p.y + enemy.aimY - origin.y;
  return flat + dy * dy;
}

function before(distance, id, otherDistance, otherId) {
  return distance < otherDistance || (distance === otherDistance && id < otherId);
}

export function targetLock(onSwitch = () => {}) {
  let excluded, turns = 0, canSwitch = false;
  function select(enemies, origin, yaw, driven, matches, mode, current) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const oldDistance = current && enemies.includes(current) ? distanceTo(current, origin, sin, cos, driven, matches, mode) : Infinity;
    if (!turns && oldDistance < Infinity) {
      canSwitch = false;
      for (const enemy of enemies) {
        if (enemy !== current && distanceTo(enemy, origin, sin, cos, driven, matches, mode) < Infinity) {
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
      if (distance === Infinity) continue;
      count++;
      if (before(distance, enemy.id, nearestDistance, nearest?.id)) {
        nearest = enemy;
        nearestDistance = distance;
      }
      if (turns && oldDistance < Infinity && before(oldDistance, current.id, distance, enemy.id) && before(distance, enemy.id, nextDistance, next?.id)) {
        next = enemy;
        nextDistance = distance;
      }
    }
    const selected = next ?? nearest;
    if (turns) {
      turns--;
      if (current && selected) onSwitch();
    }
    canSwitch = Boolean(selected) && (oldDistance < Infinity || count > 1);
    excluded = selected ? null : current ?? excluded;
    return selected;
  }
  return {
    select(enemies, origin, yaw, driven, matches, mode, current) {
      do { current = select(enemies, origin, yaw, driven, matches, mode, current); } while (turns);
      return current;
    },
    next() { turns++; },
    get canSwitch() { return canSwitch; },
    reset() { excluded = null; turns = 0; canSwitch = false; },
  };
}

export function wireTargetLock(field) {
  const lock = field.targetLock = targetLock(() => useHint('battle-hint-target'));
  window.addEventListener('lq:next-target', lock.next);
  return () => window.removeEventListener('lq:next-target', lock.next);
}
