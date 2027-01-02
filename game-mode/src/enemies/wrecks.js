// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import * as THREE from '../compat/three.js';
import { ReusePool } from '../reuse-pool.js';

export const crushedWrecks = [];
function unlink(list, item) {
  const at = list.indexOf(item);
  if (at < 0) return;
  for (let j = at + 1; j < list.length; ++j) list[j - 1] = list[j];
  list.pop();
}

function retire(w) {
  unlink(crushedWrecks, w);
  w.root.visible = false;
  w.root = w.mainRotor = w.upperRotor = null;
}

const hulls = new ReusePool(256, () => ({
  root: null, mainRotor: null, upperRotor: null, vel: new THREE.Vector3(), angVel: new THREE.Vector3(),
  baseY: 0, radius: 0, wreckBumpH: 0, age: 0, holdDur: 0, fadeDur: 0, smokeCd: 0,
  isFallingAir: false, isJet: false, crashed: true, struck: false,
}), retire);

const flashes = ['muzzleFlash', 'mgFlash', 'coaxFlash'];
export function knockOut(enemy, baseY, bump, hold, fade, air = false) {
  const w = hulls.dequeue();
  // 쏘던 순간에 부서지면 포구의 불꽃을 가라앉히는 셈(parts.js 의 settleRecoil)이 더는 돌지 않아, 잔해에 켜진 채로 남는다.
  for (let i = 0; i < flashes.length; i++) if (enemy[flashes[i]]) enemy[flashes[i]].visible = false;
  w.root = enemy.root;
  w.baseY = baseY;
  w.radius = enemy.radius;
  w.wreckBumpH = bump;
  w.holdDur = hold;
  w.fadeDur = fade;
  w.age = w.smokeCd = 0;
  w.isFallingAir = air;
  w.isJet = air && !!enemy.isJet;
  w.crashed = !air;
  w.struck = false;
  w.mainRotor = air ? enemy.mainRotor : null;
  w.upperRotor = air ? enemy.upperRotor : null;
  w.vel.set(0, 0, 0);
  w.angVel.set(0, 0, 0);
  crushedWrecks.push(w);
  return w;
}

export function retireHull(w) {
  if (hulls.release(w)) retire(w);
}

// 포탑은 원래 부품으로 남긴다. 파괴 뒤에는 차체의 움직임을 물려받지 않고 세계 좌표로 그린다.
const turrets = new ReusePool(256, () => {
  const item = {
    mesh: null, debris: null, sizeY: .48, life: 8.5, age: 0,
    vel: new THREE.Vector3(), angVel: new THREE.Vector3(),
    sync() {
      const m = item.mesh;
      m.updateMatrix();
      m.matrixWorld.copy(m.matrix);
      m.matrixWorldNeedsUpdate = true;
    },
    recycle() {
      if (!turrets.release(item)) return;
      item.mesh.visible = false;
      item.mesh.matrixWorldAutoUpdate = true;
      item.mesh = item.debris = null;
    },
  };
  return item;
}, item => { unlink(item.debris, item); item.recycle(); });

export function flyingTurret(mesh, debris) {
  const item = turrets.dequeue();
  item.age = 0;
  item.mesh = mesh;
  item.debris = debris;
  mesh.matrixWorldAutoUpdate = false;
  item.sync();
  debris.push(item);
  return item;
}

export function releaseWrecks(owns) {
  for (const item of turrets.items) if (item.mesh && owns(item.mesh)) {
    unlink(item.debris, item);
    item.recycle();
  }
  for (const item of hulls.items) if (item.root && owns(item.root)) retireHull(item);
}
export function wreckInventory() {
  return { turrets: turrets.counts(), hulls: hulls.counts() };
}
