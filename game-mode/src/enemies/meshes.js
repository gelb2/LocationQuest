import * as THREE from '../compat/three.js';
import { enemies, hpBgMat } from './assets.js';
import { renewState } from './station.js';
import { buildUnit } from './factory/unit.js';
import { flyingSize, specOf } from './units/index.js';

let spawns;
export function bindEnemySpawns(ports) {
  spawns = ports;
  return () => { if (spawns === ports) spawns = undefined; };
}

/** 체력 막대. 규칙의 하나라 기종이 달라도 같다. */
function healthBar(root, hpY, barW) {
  const hpGroup = new THREE.Group();
  hpGroup.position.y = hpY;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(barW + 0.18, 0.44), hpBgMat);
  hpGroup.add(bg);
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xff4d4d, side: THREE.DoubleSide });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(barW, 0.28), fillMat);
  fill.position.z = 0.02;
  hpGroup.add(fill);
  root.add(hpGroup);
  return { hpGroup, fill, fillMat };
}

/** 적 유닛 하나. `kind` 는 게임의 종류(heavy·light·air), `tier` 는 거리 단계(0 가까이, 1 중간, 2 멀리), `spec` 은 기종 값이다. */
export function createEnemyMesh(kind, tier = 0, spec = specOf(kind)) {
  const unit = buildUnit(kind, spec, tier), size = flyingSize[kind] ?? 1;
  Object.assign(unit, healthBar(unit.root, unit.hpY, unit.barW), { spec });
  if (size === 1) return unit;
  unit.root.scale.setScalar(size);
  unit.hpGroup.scale.setScalar(1 / size); // 체력 막대의 크기는 그대로 둔다.
  unit.radius *= size;
  unit.aimY *= size;
  return unit;
}

export function addEnemyInstance({ kind, x, y, z, rotY = 0, stationary = false, orbitAng = 0, orbitDist = 50, orbitSpd = 0, anchorX = 0, anchorZ = 0, spec }) {
  if (!spawns?.hasRoom()) return;
  const m = spawns.takeUnit(kind, spec);
  if (!m) return;
  const groundY = kind === 'air' ? y : spawns.heightAt(x, z);
  m.root.position.set(x, groundY, z);
  m.root.rotation.y = rotY;
  m.root.visible = true;
  const crushLevel = kind === 'light' ? 1 : (kind === 'heavy' ? 2 : 99);
  const enemy = m.state;
  renewState(enemy, x, z, spawns.clock());
  enemy.id = spawns.nextId();
  enemy.kind = kind;
  enemy.country = m.spec.country;
  enemy.name = m.spec.name;
  enemy.calibre = m.spec.size?.calibre;
  enemy.alive = true;
  enemy.crushLevel = crushLevel;
  enemy.stationary = stationary;
  enemy.hp = m.maxHp;
  enemy.maxHp = m.maxHp;
  enemy.radius = m.radius;
  enemy.aimY = m.aimY;
  enemy.barW = m.barW;
  enemy.root = m.root;
  enemy.bodyPivot = m.bodyPivot;
  enemy.hpGroup = m.hpGroup;
  enemy.fill = m.fill;
  enemy.fillMat = m.fillMat;
  enemy.turretGrp = m.turretGrp;
  enemy.wheels = m.wheels;
  enemy.mainRotor = m.mainRotor;
  enemy.upperRotor = m.upperRotor;
  enemy.tailRotor = m.tailRotor;
  enemy.barrelRecoilGrp = m.barrelRecoilGrp;
  enemy.muzzleFlash = m.muzzleFlash;
  enemy.mgGrp = m.mgGrp;
  enemy.mgFlash = m.mgFlash;
  enemy.coaxFlash = m.coaxFlash;
  enemy.chinGunGrp = m.chinGunGrp;
  enemy.trackShoeMesh = m.trackShoeMesh;
  enemy.navStrobe = m.navStrobe;
  enemy.ports = m.ports;
  enemy.track = m.track;
  enemy.roll = m.roll;
  enemy.spec = m.spec;
  enemy.trackDist = 0;
  enemy.barrelRecoil = 0;
  enemy.hullRock = 0;
  enemy.muzzleFlashLife = 0;
  enemy.mgFlashLife = 0;
  enemy.smokeTimer = 0;
  enemy.crushing = false;
  enemy.crushProgress = 0;
  enemy.crushSoundCd = 0;
  enemy.crushTwistSign = Math.random() < 0.5 ? -1 : 1;
  enemy.mainFireCd = 1.4 + Math.random() * 2.2;
  enemy.mgBurstLeft = 0;
  enemy.mgShotCd = 0;
  enemy.mgBurstCd = 1.8 + Math.random() * 2.0;
  enemy.rocketCd = 3.4 + Math.random() * 2.6;
  enemy.rocketParity = 0;
  enemy.orbitAng = orbitAng;
  enemy.orbitDist = orbitDist;
  enemy.orbitAlt = y;
  enemy.orbitSpd = orbitSpd;
  enemy.anchorX = anchorX;
  enemy.anchorZ = anchorZ;
  enemies.push(enemy);
  return enemy;
}

export function spawnCrushLineup() {
  if (!spawns) return;
  const tankRoot = spawns.playerRoot();
  const sinY = Math.sin(tankRoot.rotation.y);
  const cosY = Math.cos(tankRoot.rotation.y);
  const rightX = cosY, rightZ = -sinY;
  const lineup = [
    { kind: 'light', fwd: 17.5, lat: -1.8 },
    { kind: 'heavy', fwd: 29.0, lat:  2.0 },
    { kind: 'light', fwd: 41.0, lat: -2.2 },
    { kind: 'heavy', fwd: 53.0, lat:  0.8 }
  ];
  lineup.forEach(item => {
    addEnemyInstance({
      kind: item.kind,
      x: tankRoot.position.x + sinY * item.fwd + rightX * item.lat,
      y: 0,
      z: tankRoot.position.z + cosY * item.fwd + rightZ * item.lat,
      rotY: tankRoot.rotation.y + Math.PI + (Math.random() - 0.5) * 0.45,
      stationary: true
    });
  });
}
