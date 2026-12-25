// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { wrap } from './driving.js';
import { avoidBlock, bridgePoint, clearWay, drivenTrail, nearerNode } from './bridge-route.js';

export function navigationPilot() {
  const nav = field.navigation, p = tankRoot.position, control = { throttle: 0, steer: 0 };
  const out = (throttle, steer = 0) => { control.throttle = throttle; control.steer = steer; return control; };
  let checked = -Infinity, movedAt = 0, mx = p.x, mz = p.z, pauseUntil = 0, canPause = true;
  const trail = drivenTrail(), aside = [[0, 0]], run = yaw => field.clearRun(yaw, 24);
  let returning = false, asideX = Infinity, asideZ = Infinity;
  let path, local, cursor, retry = -Infinity, blocker, blocked, fitted = -1;
  function reset() {
    checked = retry = -Infinity; movedAt = field.clock; mx = p.x; mz = p.z;
    path = null; local = null; returning = false; blocker = blocked = null; canPause = true; pauseUntil = 0; fitted = -1;
    field.obstacle = null;
  }
  function towards() {
    if (!path?.length) return undefined;
    if (local) {
      while (cursor < local.length && Math.hypot(local[cursor][0] - p.x, local[cursor][1] - p.z) < 7) cursor++;
      if (cursor < local.length) return local[cursor];
      local = null;
      if (returning) { returning = false; nav.replan(); }
    }
    const point = path[nav.cursor];
    if (fitted !== nav.cursor && Math.hypot(point[0] - p.x, point[1] - p.z) < 145 && field.ready2(...point)) {
      fitted = nav.cursor;
      const entry = bridgePoint(path, fitted, p, field);
      if (entry) path[fitted] = entry;
    }
    return path[nav.cursor];
  }
  function connect(point) {
    const nearby = field.reached('heavy');
    if (!nearby) return;
    const best = nearerNode(nearby, point, p);
    if (best < 0) return;
    const found = field.routeTo('heavy', best);
    if (found?.points.length > 1) { local = found.points; cursor = 0; }
  }
  function ahead(yaw) {
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    let front;
    for (const e of enemies) {
      if (!e.alive || e.kind !== 'heavy') continue;
      const x = e.root.position.x - p.x, z = e.root.position.z - p.z, along = dx * x + dz * z;
      if (along > 5 && along <= 60 && Math.abs(dz * x - dx * z) < 7 && Math.abs(e.root.position.y - p.y) < 5) { front = e; break; }
    }
    if (!front) { blocker = null; canPause = true; pauseUntil = 0; }
    else if (front !== blocker) {
      blocker = front;
      if (canPause) { pauseUntil = field.clock + 3; canPause = false; }
    }
    blocked = null;
    for (let d = 8; d <= 34 && !blocked; d += 4) {
      const x = p.x + d * dx, z = p.z + d * dz;
      for (const b of field.cellOf(x, z)) {
        if (b.isDeck || b.over || b.state !== 'intact' || b.baseY > p.y + 6 || b.baseY + b.h < p.y + 1 || field.gap(b, x, z) > 4) continue;
        blocked = b;
        break;
      }
    }
    field.obstacle = blocked;
  }
  return {
    reset,
    drive() {
      const clock = field.clock;
      if (path !== nav.paths[0]) { reset(); path = nav.paths[0]; }
      // 스캔하려고 멈춘 동안에는 앞서 막던 건물을 잊고 적을 겨눈다. 다시 가면 앞을 새로 본다.
      if (nav.holding) { movedAt = clock; field.obstacle = null; return out(0); }
      if (!returning) trail.mark(p.x, p.z);
      const point = towards();
      if (!point) return clock < nav.glide ? out(.6) : nav.planning ? out(0) : null;
      const [x, z] = field.aroundPiers?.(point) ?? point, distance = Math.hypot(x - p.x, z - p.z);
      const yaw = Math.atan2(x - p.x, z - p.z), turn = wrap(yaw - tankRoot.rotation.y);
      const ready = field.ready2(p.x + 18 * Math.sin(yaw), p.z + 18 * Math.cos(yaw));
      if (clock >= checked) { checked = clock + .24; ahead(yaw); }
      if (Math.hypot(p.x - mx, p.z - mz) >= 3 || clock < pauseUntil || !ready) { movedAt = clock; mx = p.x; mz = p.z; }
      // 길이 물가를 비스듬히 따라가면 가운데 앞은 뭍이고 옆 궤도만 강에 걸린다. 앞의 양옆 6m 도 본다.
      const shore = !returning && clock - field.shore < .15 && [0, -6, 6].some(side => field.hanAt(p.x + 14 * Math.sin(yaw) + side * Math.cos(yaw), p.z + 14 * Math.cos(yaw) - side * Math.sin(yaw)));
      if (clock - movedAt >= (shore ? 3 : 20) && !nav.planning) {
        field.stats.tankStuck++;
        field.note(shore ? '한강 가장자리에서 다리 진입로 재탐색' : '탱크 20초 동안 3m 못 감', p);
        const back = !returning && trail.retreat(p.x, p.z);
        if (back?.length) { local = back; cursor = 0; returning = true; movedAt = clock; return out(0); }
        const way = back && shore ? clearWay(run, yaw) : null;
        if (way !== null) {
          const metres = run(way) + 5;
          aside[0][0] = p.x + metres * Math.sin(way); aside[0][1] = p.z + metres * Math.cos(way);
          local = aside; cursor = 0; returning = true; movedAt = clock;
          // 막힌 자리를 금지하면 길이 그 바깥에서 시작해 상판 틈을 가로지른다. 처음에는 금지를 풀고 원래 길을 다시 탄다.
          const first = Math.hypot(p.x - asideX, p.z - asideZ) > 40;
          asideX = p.x; asideZ = p.z;
          if (first) { nav.bans.length = 0; return out(0); }
        }
        avoidBlock(nav.bans, p.x + Math.sin(yaw) * 13 - nav.grid[0], p.z + Math.cos(yaw) * 13 - nav.grid[1], shore);
        if (way === null) nav.replan();
        movedAt = clock;
      } else if (!local && ready && !blocked && distance < 125 && distance > 20 && clock > retry && (clock - movedAt > 5 || field.water(p.x + 10 * Math.sin(yaw), p.z + 10 * Math.cos(yaw)) === 1 && !field.deckAt(p.x + 10 * Math.sin(yaw), p.z + 10 * Math.cos(yaw)))) {
        connect(point); retry = clock + 4;
      }
      if (clock < pauseUntil) return out(0);
      // 물가에서 되돌려지면 두 궤도가 함께 느려져 나아가면서는 돌지 못한다. 제자리에서 다 돌고 나간다.
      if (Math.abs(turn) > (clock - field.shore < .3 ? .06 : .65)) return out(0, Math.sign(turn));
      return out(ready ? 1 : .25, Math.max(-1, Math.min(1, turn * 2.4)));
    },
    heading() {
      const point = local?.[cursor] ?? path?.[nav.cursor];
      return point ? Math.atan2(point[0] - p.x, point[1] - p.z) : tankRoot.rotation.y;
    },
  };
}
