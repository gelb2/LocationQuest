// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 끊긴 칸의 두 조각이 떨어져 멈추고, 멈춘 자리는 밟을 수 있는 면(field.slabs)이 된다.
import { Vector3 } from 'three';
import { containsAt } from '../mapped/polygon-coverage.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { spawnFloorDust } from '../../../game-mode/src/world/buildings.js';
import { spanShade } from './deck-spans.js';

export function deckFall(strips) {
  const axis = new Vector3(), falling = [];
  function pose(b, half, y, tilt) {
    const { grp } = half;
    if (grp) {
      grp.position.y = y;
      grp.quaternion.setFromAxisAngle(axis.set(b.dir[1], 0, -b.dir[0]), tilt);
    } else if (b.bridge.foot) {
      half.y = y;
      half.tilt = tilt;
      half.fold?.(y, tilt);
    }
  }
  /** 떨어진 조각이 멈추는 기울기와 높이. */
  function restOf(b, half) {
    const bed = field.land(...half.center), under = Math.max(0, b.deckY - bed), tilt = Math.min(.3, Math.atan2(under * .55, half.half * 2));
    return { tilt: tilt * half.inner, rest: Math.min(b.deckY, bed + .4 + half.half * Math.sin(tilt) * .9) };
  }
  /** 떨어진 조각을 멈춘 자리에 놓고 밟을 수 있는 면으로 만든다. */
  function lay(b, half, { tilt, rest } = restOf(b, half)) {
    const { grp, center, ring, box } = half, { dir } = b, slope = Math.tan(tilt), face = { ring, holes: half.holes ?? [] };
    if (!grp && !b.bridge.foot) return; // 그림을 내준 조각은 밟는 면도 없다
    pose(b, half, rest, tilt);
    half.slab = { b, top: (x, z) => x < box[0] || x > box[2] || z < box[1] || z > box[3] || !containsAt(face, x, z) ? -Infinity : rest - ((x - center[0]) * dir[0] + (z - center[1]) * dir[1]) * slope };
    field.slabs.push(half.slab);
  }
  /** 떨어진 조각의 밟는 면을 치운다. */
  function lift(half) {
    const at = field.slabs.indexOf(half.slab);
    if (at >= 0) field.slabs.splice(at, 1);
    half.slab = null;
  }
  return {
    lay, lift,
    /** 두 조각이 떨어지기 시작한다. */
    start(b) { for (const half of b.halves) falling.push({ b, half, y: half.grp?.position.y ?? b.deckY, v: 0, angle: 0, ...restOf(b, half) }); },
    step(dt) {
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i], { center } = f.half;
        f.v += 9.8 * dt;
        f.y = Math.max(f.rest, f.y - f.v * dt);
        f.angle += (f.tilt - f.angle) * Math.min(1, dt * 3.2);
        // dir 쪽이 내려가는 기울기: 축은 dir 를 왼쪽으로 돌린 수평선이다.
        pose(f.b, f.half, f.y, f.angle);
        if (f.y > f.rest || Math.abs(f.angle - f.tilt) > .01) continue;
        falling.splice(i, 1);
        f.b.state = 'ruined';
        late.camShake = Math.min(.58, late.camShake + .2);
        spawnFloorDust(center[0], f.rest + .4, center[1], f.half.half + f.b.d * .3, 14);
        lay(f.b, f.half, f);
        if (f.b.bridge.foot) field.shade(spanShade(f.b));
      }
    },
    /** 끊긴 칸의 두 조각과 그 위를 밟던 면을 치운다. */
    drop(b) {
      for (const half of b.halves) { strips.discard(half); lift(half); }
      for (let i = falling.length - 1; i >= 0; i--) if (falling[i].b === b) falling.splice(i, 1);
      b.halves = [];
    },
    clear() { falling.length = 0; field.slabs.length = 0; },
  };
}
