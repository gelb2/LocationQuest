import * as THREE from '../compat/three.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { tankRoot } from '../tank/hull.js';
import { enemies, enemyGroup, hpBgMat } from './assets.js';
import { buildUnit } from './factory/unit.js';
import { specOf } from './units/index.js';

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
  const unit = buildUnit(kind, spec, tier);
  return Object.assign(unit, healthBar(unit.root, unit.hpY, unit.barW), { spec });
}

export function addEnemyInstance({ kind, x, y, z, rotY = 0, stationary = false, orbitAng = 0, orbitDist = 50, orbitSpd = 0, anchorX = 0, anchorZ = 0, spec, exhibit = false }) {
  if (field.hasRoom && !field.hasRoom()) return;
  const m = late.takeUnit && !exhibit ? late.takeUnit(kind, spec) : createEnemyMesh(kind, 0, spec); // 지도는 로딩 때 만들어 둔 유닛을 꺼내 쓴다
  if (!m) return;
  const groundY = kind === 'air' ? y : sampleTerrainHeight(x, z);
  m.root.position.set(x, groundY, z);
  m.root.rotation.y = rotY;
  enemyGroup.add(m.root);
  const crushLevel = kind === 'light' ? 1 : (kind === 'heavy' ? 2 : 99);
  const enemy = {
    id: late.enemySeq++, kind, country: m.spec.country, name: m.spec.name, alive: true, crushLevel, stationary,
    hp: m.maxHp, maxHp: m.maxHp, radius: m.radius, aimY: m.aimY, barW: m.barW,
    root: m.root, bodyPivot: m.bodyPivot, hpGroup: m.hpGroup, fill: m.fill, fillMat: m.fillMat,
    turretGrp: m.turretGrp, wheels: m.wheels, mainRotor: m.mainRotor, upperRotor: m.upperRotor, tailRotor: m.tailRotor,
    barrelRecoilGrp: m.barrelRecoilGrp, muzzleFlash: m.muzzleFlash,
    mgGrp: m.mgGrp, mgFlash: m.mgFlash, coaxFlash: m.coaxFlash,
    chinGunGrp: m.chinGunGrp, trackShoeMesh: m.trackShoeMesh, navStrobe: m.navStrobe, ports: m.ports, track: m.track, roll: m.roll, spec: m.spec,
    trackDist: 0, barrelRecoil: 0, hullRock: 0, muzzleFlashLife: 0, mgFlashLife: 0, smokeTimer: 0,
    crushing: false, crushProgress: 0, crushSoundCd: 0,
    crushTwistSign: Math.random() < 0.5 ? -1 : 1,
    mainFireCd: 1.4 + Math.random() * 2.2,
    mgBurstLeft: 0, mgShotCd: 0, mgBurstCd: 1.8 + Math.random() * 2.0,
    rocketCd: 3.4 + Math.random() * 2.6, rocketParity: 0,
    orbitAng, orbitDist, orbitAlt: y, orbitSpd, anchorX, anchorZ
  };
  enemies.push(enemy);
  return enemy;
}

export function spawnCrushLineup() {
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
