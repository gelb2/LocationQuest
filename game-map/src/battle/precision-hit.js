// 정본: [정밀공습](../../../design/BATTLE-CANON.md#정밀공습)
// 정밀공습의 판정. 탄은 총구에서 탄착점으로 가는 길에서 멈추고, 기총은 한 발씩, 로켓은 터진 자리 둘레를 친다.
import { Vector3 } from 'three';
import { HITS } from '../../../game-mode/src/weapons/catalog.js';
import { groundUnit } from './precision-line.js';

const { autocannon30, harop } = HITS;
/** 한 발의 피해와 닿는 거리(m). 기총은 30mm 쌍열 기관포의 두 배, 로켓은 HAROP 직격 값이다. */
export const power = {
  gun: { damage: autocannon30.damage * 2, building: autocannon30.buildingDamage * 2, pad: 1.4 },
  rocket: { damage: harop.damage, reach: harop.splashRadiusM, fade: harop.falloffM, building: harop.buildingDamage, wall: 6 },
  /** 탄착점 앞 이 거리(m)까지만 길을 본다. */
  short: .3,
};
// 한 번의 호출 안에서만 쓴다.
const at = new Vector3(), mark = new Vector3(), way = new Vector3();

/** `nearby` 는 둘레 건물을 담을 배열이다. `floors` 는 { apartFloors, roofAt, soffitAt } 이다. */
export function precisionHits({ field, enemies, damage, crumble, floors, nearby }) {
  const { apartFloors, roofAt, soffitAt } = floors;

  /** `from` 에서 `heading` 으로 `end` m 를 `stride` 이하의 걸음으로 훑는다. 막히면 막은 것을 주고 마지막으로 비어 있던 거리를 `clear` 에 둔다. */
  let clear = 0;
  function sweep(from, heading, end, stride) {
    const steps = Math.ceil(end / stride);
    clear = 0;
    for (let s = 1; s <= steps; s++) {
      const t = end * s / steps;
      at.copy(from).addScaledVector(heading, t);
      let body = field.blocker(at.x, at.y, at.z, undefined, field.floor);
      if (!body) { clear = t; continue; }
      let blocked = t;
      for (let k = 0; k < 6; k++) {
        const mid = (clear + blocked) / 2;
        at.copy(from).addScaledVector(heading, mid);
        const found = field.blocker(at.x, at.y, at.z, undefined, field.floor);
        if (found) { blocked = mid; body = found; } else clear = mid;
      }
      return body;
    }
    return null;
  }
  /** 탄의 길. 막히면 `spot` 을 막힌 곳 바로 앞으로 옮긴다. 안 막히면 `spot` 은 그대로다. */
  function aim(muzzle, heading, far, spot) {
    const body = sweep(muzzle, heading, Math.max(0, far - power.short), 1);
    if (body) spot.copy(muzzle).addScaledVector(heading, clear);
    return body;
  }
  function blamed(act, target, amount, point, push) {
    const prior = field.blame;
    field.blame = 'precisionStrike';
    try { act(target, amount, point, push); }
    finally { field.blame = prior; }
  }
  /** 기총 한 발. `body` 는 `aim` 이 준 것이다. */
  function round(spot, body, push) {
    const { damage: amount, building, pad } = power.gun;
    if (body && body !== 'ground') {
      if (!body.lasting) blamed(crumble, body, building, spot, push);
      return;
    }
    let hit, least = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!groundUnit(e)) continue;
      const { x, y, z } = e.root.position, away = Math.hypot(x - spot.x, z - spot.z);
      if (away >= least || away > (e.radius ?? 0) + pad || apartFloors(spot.y, y, away)) continue;
      hit = e; least = away;
    }
    if (!hit) return;
    mark.copy(hit.root.position).y += hit.aimY ?? 1;
    blamed(damage, hit, amount, mark);
  }
  /** 로켓 한 발이 `spot` 에서 터진다. */
  function blast(spot, push) {
    const { damage: amount, reach, fade, building, wall } = power.rocket;
    // 격파된 적은 목록에서 빠질 수 있어 뒤에서부터 본다.
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!groundUnit(e)) continue;
      const { x, y, z } = e.root.position;
      if (apartFloors(spot.y, y, Math.hypot(x - spot.x, z - spot.z))) continue;
      mark.set(x, y + (e.aimY ?? 1), z);
      const d = spot.distanceTo(mark);
      if (d > reach) continue;
      // 탄착점 1m 위에서 조준점까지 막히면 닿지 않는다.
      way.copy(mark); way.y -= 1; way.sub(spot);
      const far = way.length();
      way.multiplyScalar(1 / Math.max(1e-3, far));
      spot.y += 1;
      const covered = sweep(spot, way, far, .5);
      spot.y -= 1;
      if (!covered) blamed(damage, e, amount * (1 - d / fade), mark);
    }
    const houses = field.near(spot.x, spot.z, wall, nearby);
    for (let i = 0; i < houses.length; i++) {
      const b = houses[i];
      if (b.state !== 'intact' || b.lasting) continue;
      const d = Math.hypot(field.gap(b, spot.x, spot.z), Math.max(0, soffitAt(b, spot.x, spot.z) - spot.y, spot.y - roofAt(b, spot.x, spot.z)));
      if (d < wall) blamed(crumble, b, building * (1 - d / wall), spot, push);
    }
  }
  return { aim, round, blast };
}
