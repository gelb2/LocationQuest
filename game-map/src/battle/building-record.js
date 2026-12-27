// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 조각의 건물 자료 → 전투가 쓰는 건물 기록. 체력, 떼어 낸 층, 밀린 시간, 잔해가 모두 이 기록 하나에 적힌다.
import { boxOf } from '../mapped/area-index.js';
import { upright } from './wall-damage.js';

/** 가장 긴 변에 나란한 상자: 가운데, 폭, 깊이, 방향. */
export function turnedBox(ring) {
  let span = 0, yaw = 0;
  for (let i = 1; i < ring.length; i++) {
    const dx = ring[i][0] - ring[i - 1][0], dz = ring[i][1] - ring[i - 1][1], length = Math.hypot(dx, dz);
    if (length > span) { span = length; yaw = -Math.atan2(dz, dx); }
  }
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) { const u = x * cos - z * sin, v = x * sin + z * cos; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { x: u * cos + v * sin, z: -u * sin + v * cos, w: u1 - u0, d: v1 - v0, yaw };
}

/** 조각 안 건물 → 전투가 쓰는 건물. 체력·높은 건물 기준·붕괴 방식 고르기는 원본 registerDestructibleBuilding 의 식이다. 40m부터는 원본의 고층 전도 방식으로 넘어진다. */
export function record(tile, item) {
  const [ox, oz] = tile.offset, move = ring => ring.map(([x, z]) => [x + ox, z + oz]), ring = move(item.ring), box = turnedBox(ring), h = item.heightM, isTall = h > 16, hp = isTall ? Math.round(280 + h * 3.5) : Math.round(125 + h * 2.5);
  return {
    name: item.name ?? item.id, id: item.id, key: tile.id + '|' + item.id, item, tile, ring, holes: item.holes.map(move), box: boxOf({ ring }), ...box, baseY: item.baseY, h,
    group: null, pivot: null, coreMesh: null, hitMeshes: [], tiers: [], isTall, isLandmark: false,
    collapseMode: h >= 40 ? 'topple' : ['cake', 'shatter', 'scatter'][Math.abs(Math.round(box.x * 5 + box.z * 3)) % 3],
    hp, maxHp: hp, damageStage: 0, state: 'intact', leanAngle: 0, targetLean: 0, leanAxis: upright,
    shake: 0, hitCooldown: 0, smokeAcc: 0, rubbleMesh: null, craters: [], ruinH: isTall ? 1.1 : .7, pushed: 0, fellAt: -99, cleared: null, push: null,
    large: undefined, ahead: null, // 큰 전용 모형인지, 작업 스레드에 맡긴 조각(cut-ahead.js)
  };
}

const turnedAt = [0, 0];
/** 건물 축의 점. 배열 하나를 계속 쓰므로 받은 곳에서 바로 읽는다. */
export function turned(b, u, v) {
  const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw);
  turnedAt[0] = b.x + u * cos + v * sin;
  turnedAt[1] = b.z - u * sin + v * cos;
  return turnedAt;
}
