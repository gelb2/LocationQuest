// 정본: [도하](../../../../design/BATTLE-CANON.md#도하)
// 차체를 땅과 다리, 물 위에 앉힌다. 적과 호위전차가 함께 쓴다.
import * as THREE from 'three';
import { spawnSprite } from '../../../../game-mode/src/effects/spawn.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { fordHeight, fordHold, fordLean } from '../ford.js';

const _tmpSpray = new THREE.Vector3();
function touchdown(e) {
  e.fall = 0; e.hullRock = Math.min(.14, e.hullRock + .12); late.camShake = Math.min(.4, late.camShake + .08);
  for (let i = 0; i < 8; i++) spawnSprite({ pos: e.root.position, vel: _tmpSpray.set((Math.random() - .5) * 9, 1.5 + Math.random() * 2, (Math.random() - .5) * 9), color: 0x8a857e, size0: 1.6, size1: 6, life: 1.5, drag: .92, grav: .5, opacity: .5, useCloud: true });
}

export function seat(e, dt) {
  const p = e.root.position, yaw = e.root.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), half = e.kind === 'heavy' ? 2.6 : 2.2;
  const reach = field.deckReach(p, e.deckY, p.y + .5); // 우리 전차와 같은 상판에 머문다
  const h = (f, r) => field.height(p.x + sin * f + cos * r, p.z + cos * f - sin * r, reach);
  const front = h(half, 0), back = h(-half, 0), left = h(0, 1.4), right = h(0, -1.4), land = Math.max(h(0, 0), (front + back) / 2);
  // 호위전차는 우리 전차와 같은 규칙으로 물에 든다. 적은 다리 위로만 건너므로 `ford` 가 없다.
  const { ford } = e, floor = ford ? fordHeight(field, ford, p, land, dt) : land, level = ford?.wet ? 1 - ford.phase : 1;
  const slopePitch = level * Math.atan2(back - front, half * 2), slopeRoll = level * Math.atan2(left - right, 2.8), lean = ford && fordLean(field, ford, e.feet, p, yaw, slopePitch, slopeRoll, dt);
  if (ford) e.leanDeg = Math.hypot(lean.pitch, lean.roll) * THREE.MathUtils.RAD2DEG;
  if (ford && (ford.phase || ford.ahead)) e.fall = 0; // 물가에서는 떨어지지 않고 둑에 걸친 채 내려간다
  else if (floor < p.y - .8) {
    if (!e.fall && field.clock - (e.fellAt ?? -9) > 2) field.onFall(e.escort ? '호위전차' : e.kind === 'heavy' ? '적 중전차' : '적 장갑차');
    e.fellAt = field.clock; e.fall ||= 0;
    e.fall += 9.8 * dt; p.y = Math.max(floor, p.y - e.fall * dt);
    if (p.y <= floor) touchdown(e);
    return;
  }
  if (e.fall) touchdown(e);
  e.deckY = field.deckAt(p.x, p.z, reach) ? field.deckTop : NaN;
  p.y += (floor - p.y) * (1 - Math.exp(-dt * 9.5));
  e.root.rotation.order = 'YXZ';
  const ease = 1 - Math.exp(-dt * 6);
  e.root.rotation.x += (THREE.MathUtils.clamp(slopePitch + (lean ? lean.pitch : 0), -.5, .5) - e.root.rotation.x) * ease;
  e.root.rotation.z += (THREE.MathUtils.clamp(slopeRoll + (lean ? lean.roll : 0), -.4, .4) - e.root.rotation.z) * ease;
  if (ford) p.y = Math.max(p.y, fordHold(field, ford, e.feet, p, yaw, e.root.rotation.x, e.root.rotation.z));
}
