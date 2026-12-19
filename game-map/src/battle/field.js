// 정본: [광주 지도 전투](../../../game-mode/README.md#광주-지도-전투)
// 원본 전투 코드가 땅·건물에 대해 묻는 것(game-mode/src/field/hook.js)을 지도의 조각들이 답하게 한다.
import * as THREE from './three.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';

// 상판보다 이만큼 넘게 낮은 물체는 다리 밑에 있는 것으로 본다.
const underDeck = 2;

export function wireField(world, start) {
  field.land = world.roadAt;
  field.height = (x, z, y) => {
    const road = world.travelAt(x, z);
    return y !== undefined && y < road - underDeck ? world.roadAt(x, z) : road;
  };
  const solid = (x, y, z) => y < world.roadAt(x, z) || y < world.topAt(x, z);
  /** 선이 땅이나 서 있는 건물에 처음 막히는 거리. */
  field.march = (o, d, reach, stride = 2, from = 0) => {
    for (let t = from; t <= reach; t += stride) {
      if (!solid(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) continue;
      let low = Math.max(from, t - stride), high = t;
      for (let k = 0; k < 6; k++) { const mid = (low + high) / 2; if (solid(o.x + d.x * mid, o.y + d.y * mid, o.z + d.z * mid)) high = mid; else low = mid; }
      return high;
    }
    return Infinity;
  };
  field.hits = ray => {
    const t = field.march(ray.origin, ray.direction, 320, 2);
    return t < Infinity ? [{ point: ray.origin.clone().addScaledVector(ray.direction, t), distance: t }] : [];
  };
  field.near = () => [];
  field.skyline = () => 0;
  for (const name of ['onShot', 'onHit', 'onFall', 'onCollapse', 'spawnWave', 'limitTank', 'restore']) field[name] = () => {};
  field.moveEnemy = () => 0;
  field.sees = () => true;
  field.separate = [];
  field.tankFalls = () => false;

  field.placeTank = () => {
    tankRoot.position.set(start.at[0], field.height(...start.at), start.at[1]);
    tankRoot.rotation.y = start.yaw;
    Object.assign(tankRoot.userData, { surfY: tankRoot.position.y, surfPitch: 0, surfRoll: 0, fall: 0 });
  };
  // 카메라와 탱크 사이에 건물이나 땅이 들면 앞으로 당긴다.
  const back = new THREE.Vector3();
  let reach;
  field.camReach = dt => {
    back.set(Math.sin(late.camYaw) * Math.cos(late.camPitch), Math.sin(late.camPitch), Math.cos(late.camYaw) * Math.cos(late.camPitch));
    const open = Math.max(11, Math.min(late.camDist, field.march(late.camTarget, back, late.camDist + 1, 1.5, 7) - 1));
    reach = reach === undefined || open < reach ? open : Math.min(late.camDist, reach + (open - reach) * Math.min(1, dt * 2.5));
    return reach;
  };
}
