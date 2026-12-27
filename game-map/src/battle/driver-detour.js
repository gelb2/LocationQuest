// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 막힌 길을 돌아가는 길 찾기와 길 선으로 돌아오기. 한 걸음에 한 대만 길을 찾는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { go } from './driver-car.js';
import { along, laneWay, nearest } from './driver-lanes.js';
import { ride } from './driver-motion.js';
import { findPath, rightSide, wrap } from './driving.js';

const { abs, atan2, hypot, min } = Math;

export function driverDetour({ shut }, wrecks) {
  let searched = -1;
  /** 막힌 곳을 빼고 길을 찾는다. 다른 길이 없으면 반대 차로로 돌아간다. */
  function detour(c, tick) {
    if (searched === tick) return;
    searched = tick;
    const net = field.networks?.civil, { x, z } = tankRoot.position, [, near] = nearest(c.lane, c.x, c.z);
    // 분리대가 있는 길에서는 트인 자리까지 온 길을 뒷걸음한 뒤에 돈다.
    if (!c.backed && c.lane.back && abs(wrap(c.yaw + atan2(...laneWay(c.lane, near)))) < .7) {
      let d = 0;
      for (; d < 150 && near - d > 6; d += 4) { const [px, pz] = along(c.lane, near - d, c.part), [qx, qz] = along(c.lane.back, c.lane.back.length * (1 - (near - d) / c.lane.length), 1); if (!shut(px, pz, qx, qz)) break; }
      if (d > 8) { c.path = []; for (let k = 4; k <= d + 6 && near - k > 3; k += 4) c.path.push(along(c.lane, near - k, 1).slice(0, 2)); if (c.path.length) { c.backed = true; c.back = true; c.to = c.lane; c.way = '뒷걸음'; c.at = 0; c.shifts = 0; c.moved = [c.x, c.z, 0]; go(c, 'detour'); return; } }
    }
    c.back = c.backed = false;
    const bans = [[x, z, 24], ...wrecks.filter(w => hypot(w.x - c.x, w.z - c.z) < 160).map(w => [w.x, w.z, 3]), ...(c.stopAt && hypot(c.stopAt[0] - c.x, c.stopAt[1] - c.z) < 60 ? [[...c.stopAt, 5]] : [])];
    const goal = min(c.lane.length - 4, near + 85);
    let points;
    if (net && !c.plain && goal > near + 25) { const [gx, gz] = along(c.lane, goal, 1); points = findPath(net, [c.x, c.z], [gx, gz], bans, 900); }
    const long = points?.reduce((sum, p, i) => i ? sum + hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0, 0);
    if (points && long < 900) { c.path = rightSide(points); c.path.push(along(c.lane, goal, 1).slice(0, 2), along(c.lane, goal + 8, 1).slice(0, 2)); c.to = c.lane; c.way = 'A*'; }
    else if (c.lane.back) {
      const back = c.lane.back, [, at] = nearest(back, c.x, c.z);
      c.path = []; c.to = back; c.way = '되돌아감';
      for (let d = 7; d <= 60; d += 4) c.path.push(along(back, at + d, 1).slice(0, 2));
    } else { go(c, 'halt', 4); return; }
    c.at = 0; c.shifts = 0; c.moved = [c.x, c.z, 0];
    go(c, 'detour');
  }
  /** 가려는 길 위에 바르게 올라섰으면 선에 탄다. */
  function settle(c, lane) {
    const [away, s] = nearest(lane, c.x, c.z);
    if (away > 1.7 || s > lane.length - 3 || c.gear < 0) return false;
    const keep = [c.x, c.z, c.yaw], from = c.lane;
    c.lane = lane; c.part = 1; c.s = s; c.off = [0, 0, 0];
    const tilt = c.pitch, y = c.y;
    ride(c, 0);
    const bend = wrap(keep[2] - c.yaw), off = [keep[0] - c.x, keep[1] - c.z, bend];
    [c.x, c.z, c.yaw] = keep; c.pitch = tilt; c.y = y;
    if (abs(bend) > .55) { c.lane = from; return false; }
    c.off = off; go(c, 'drive'); c.path = undefined; c.stopAt = undefined; c.plain = false;
    return true;
  }
  return { detour, settle, searched: () => searched };
}
