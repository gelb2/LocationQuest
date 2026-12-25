// 몰로트(МОЛОТ-01) 궤도 강하 컨테이너. 시안 원본 references/Gemini/ht_01_molot_3d.html 의 makeMolotStencilMat, buildMolotDropPod, updateMolotDropPod 를 옮겼다.
// 시안과 다른 곳: 점광과 빛나는 고리를 넣지 않고, 착지는 지금 게임의 폭탄과 같은 불길·흙먼지·연기로 그린다.
import * as THREE from '../compat/three.js';
import { fitted } from '../../../game-map/src/pictures/fitted.js';
import { sizes } from '../../../game-map/src/world-real/picture-size.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { appliqueMat, armorMat, darkSteelMat, glowAmberMat, glowRedMat, gunMetalMat, makeBeveledBox, pbr, trussMat } from '../tank/materials.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { buildingGap, buildingsNear, collapseBuilding, damageBuilding, refBuildings } from '../world/buildings.js';
import { spawnImpactExplosion, spawnSprite } from '../effects/spawn.js';
import { enemies } from '../enemies/assets.js';
import { escortPosts, landing, pickLanding } from './landing.js';

function makeMolotStencilMat() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#363a38'; ctx.fillRect(0, 0, 512, 512);
  // Heavy riveted frame border
  ctx.strokeStyle = '#181a1c'; ctx.lineWidth = 14; ctx.strokeRect(12, 12, 488, 488);
  ctx.strokeStyle = 'rgba(175,180,184,0.28)'; ctx.lineWidth = 3; ctx.strokeRect(24, 24, 464, 464);
  // Industrial hazard chevron band at bottom
  ctx.fillStyle = '#c98e2b'; ctx.fillRect(28, 412, 456, 36);
  ctx.fillStyle = '#191a1c';
  for (let x = 20; x < 484; x += 42) {
    ctx.beginPath();
    ctx.moveTo(x, 448); ctx.lineTo(x + 20, 448);
    ctx.lineTo(x + 36, 412); ctx.lineTo(x + 16, 412);
    ctx.closePath(); ctx.fill();
  }
  // Russian orbital drop stencil
  ctx.fillStyle = 'rgba(232,226,210,0.78)';
  ctx.font = 'bold 54px monospace'; ctx.textAlign = 'center';
  ctx.fillText('МОЛОТ-01', 256, 148);
  ctx.fillStyle = 'rgba(215,78,52,0.85)';
  ctx.fillRect(96, 174, 320, 8);
  ctx.fillStyle = 'rgba(210,206,195,0.68)';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('HT-01 // DROP BAY', 256, 224);
  ctx.font = '20px monospace';
  ctx.fillStyle = 'rgba(195,190,178,0.52)';
  ctx.fillText('ORBITAL ASSAULT MODULE', 256, 260);
  // Rivet dots around perimeter
  for (let i = 44; i <= 468; i += 42) {
    [[i, 38], [i, 474], [38, i], [474, i]].forEach(([rx, ry]) => {
      ctx.fillStyle = '#141517'; ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#686e6a'; ctx.beginPath(); ctx.arc(rx - 1, ry - 1, 3, 0, Math.PI * 2); ctx.fill();
    });
  }
  const tex = new THREE.CanvasTexture(fitted(c, sizes.stencil));
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.74, metalness: 0.78, envMapIntensity: 1.05
  });
}
let molotStencilMat;

/** 강하 컨테이너 하나. */
export function buildMolotDropPod() {
  const root = new THREE.Group();
  // Compact armored monolith sized tightly around a single HT-01: W=5.3, H=4.6, D=7.9
  const W = 5.3, H = 4.6, D = 7.9;
  const wallT = 0.38;

  // 1. Floor deck & armored inner guide rails
  const floor = makeBeveledBox(W, 0.42, D, darkSteelMat, 0.07, 2, 3.0);
  floor.position.set(0, 0.21, 0); root.add(floor);
  [-1.62, 1.62].forEach(rx => {
    const rail = makeBeveledBox(0.52, 0.09, D - 0.7, trussMat, 0.02, 1, 2.2);
    rail.position.set(rx, 0.45, 0); root.add(rail);
  });

  // 2. Left & Right compact riveted monolith sidewalls + 2-tier thermal-shield applique slabs
  [-1, 1].forEach(s => {
    const wall = makeBeveledBox(wallT, H - 0.4, D, armorMat, 0.07, 2, 3.2);
    wall.position.set(s * (W / 2 - wallT / 2), H / 2 + 0.14, 0);
    root.add(wall);
    for (let k = 0; k < 2; k++) {
      const tile = makeBeveledBox(0.20, 1.68, D - 1.15, appliqueMat, 0.045, 2, 2.8);
      tile.position.set(s * (W / 2 + 0.07), 1.38 + k * 1.92, 0);
      root.add(tile);
    }
    [-D / 2 + 0.24, D / 2 - 0.24].forEach(gz => {
      const girder = makeBeveledBox(0.42, H + 0.12, 0.44, darkSteelMat, 0.055, 2, 2.4);
      girder.position.set(s * (W / 2 + 0.02), H / 2 + 0.06, gz);
      root.add(girder);
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, D - 1.4), glowAmberMat);
    strip.position.set(s * (W / 2 - wallT - 0.04), H - 0.72, 0);
    root.add(strip);
  });

  // 3. Rear sealed bulkhead wall + external stiffening ribs
  const rearWall = makeBeveledBox(W - wallT * 2 + 0.18, H - 0.4, wallT, armorMat, 0.07, 2, 3.2);
  rearWall.position.set(0, H / 2 + 0.14, -D / 2 + wallT / 2);
  root.add(rearWall);
  for (let ry = 1.3; ry <= 3.6; ry += 1.15) {
    const rib = makeBeveledBox(W - 0.75, 0.22, 0.24, darkSteelMat, 0.035, 2, 2.4);
    rib.position.set(0, ry, -D / 2 - 0.07);
    root.add(rib);
  }

  // 4. Compact Monolith Top Cap + Orbital Docking Collar + 4 Corner Aero-Brake Fins
  const roof = makeBeveledBox(W + 0.20, 0.52, D + 0.20, darkSteelMat, 0.08, 2, 3.0);
  roof.position.set(0, H + 0.06, 0); root.add(roof);
  const dockCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.48, 0.42, 20), appliqueMat);
  dockCollar.position.set(0, H + 0.50, 0); dockCollar.castShadow = true; root.add(dockCollar);
  const dockCore = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.48, 16), darkSteelMat);
  dockCore.position.set(0, H + 0.52, 0); root.add(dockCore);
  const topBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10), glowRedMat);
  topBeacon.position.set(1.75, H + 0.42, 2.6); root.add(topBeacon);

  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const fin = makeBeveledBox(0.92, 0.14, 1.12, trussMat, 0.025, 1, 2.0);
    fin.position.set(sx * (W / 2 + 0.36), H - 0.34, sz * (D / 2 - 0.75));
    fin.rotation.z = -sx * 0.40;
    root.add(fin);
  });

  // 5. Four Corner Thruster Nozzles & Crush-Skid Shock Pads at Base
  const nozzles = [];
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const nx = sx * (W / 2 + 0.24), nz = sz * (D / 2 - 0.65);
    const pod = makeBeveledBox(0.64, 1.18, 0.88, darkSteelMat, 0.05, 2, 2.0);
    pod.position.set(nx, 0.96, nz); root.add(pod);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.34, 0.54, 14), gunMetalMat);
    bell.position.set(nx, 0.28, nz); bell.castShadow = true; root.add(bell);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 2.4, 12),
      new THREE.MeshBasicMaterial({ color: 0xffb84a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    flame.rotation.x = Math.PI;
    flame.position.set(nx, -1.25, nz);
    root.add(flame);
    nozzles.push({ x: nx, z: nz, flame });
  });

  // 6. Detachable Explosive-Bolt Front Armored Door (sized to compact H=4.6 bay)
  const frontDoor = new THREE.Group();
  const doorBasePos = new THREE.Vector3(0, H / 2 + 0.12, D / 2 + 0.05);
  frontDoor.position.copy(doorBasePos);
  const doorSlab = makeBeveledBox(W - 0.50, H - 0.65, 0.34, armorMat, 0.06, 2, 3.0);
  frontDoor.add(doorSlab);
  const stencilPlate = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), molotStencilMat ??= makeMolotStencilMat());
  stencilPlate.position.set(0, 0.08, 0.19);
  frontDoor.add(stencilPlate);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([bx, by]) => {
    const bolt = makeBeveledBox(0.34, 0.34, 0.24, darkSteelMat, 0.035, 2, 1.6);
    bolt.position.set(bx * (W / 2 - 0.54), by * (H / 2 - 0.58), 0.19);
    frontDoor.add(bolt);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), glowRedMat);
    led.position.set(bx * (W / 2 - 0.54), by * (H / 2 - 0.58), 0.32);
    frontDoor.add(led);
  });
  root.add(frontDoor);
  return { root, frontDoor, doorBasePos, nozzles, stencilPlate };
}

/** 시안의 강하 값. */
export const molot = {
  alt: 125, vy: -96, pull: 36, flash: 18, doorAfter: .42, rollout: .72,
  gap: [.08, .12], leave: [8, 10], sink: 2.2,
  collapse: 5.5, damage: 11.5, buildingHit: 260, crush: 6.5, blast: 14.5, crushHit: 999, blastHit: 140,
};
const at = new THREE.Vector3(), way = new THREE.Vector3(), slam = new THREE.Vector3(), push = new THREE.Vector3(), forward = new THREE.Vector3();
const spread = size => (Math.random() - .5) * size;

/** 착지 충격. 건물과 땅의 적에게만 닿는다. 우리 전차와 호위전차, 그리고 이들이 딛는 다리 상판은 맞지 않는다. */
function strike(x, y, z) {
  slam.set(x, y + .5, z);
  field.blame = 'escortDeploy';
  try {
    if (refBuildings.visible) {
      const nearby = buildingsNear(x, z, molot.damage);
      for (let i = 0; i < nearby.length; i++) {
        const b = nearby[i];
        if (b.state !== 'intact' || b.isDeck || b.isPier) continue;
        const gap = buildingGap(b, x, z);
        if (gap > molot.damage) continue;
        push.set(b.x - x, 0, b.z - z).normalize();
        if (gap <= molot.collapse) collapseBuilding(b, push, slam, 'shatter');
        else damageBuilding(b, molot.buildingHit, slam, push);
      }
    }
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.alive || enemy.kind === 'air') continue;
      const p = enemy.root.position, away = Math.hypot(p.x - x, p.z - z);
      if (away <= molot.blast) late.damageEnemy(enemy, away <= molot.crush ? molot.crushHit : molot.blastHit, slam);
    }
  } finally { field.blame = undefined; }
}

function dustRing(x, y, z) {
  for (let d = 0; d < 28; d++) {
    const angle = d / 28 * Math.PI * 2 + spread(.2), speed = 12 + Math.random() * 16, hot = d % 4 === 0;
    spawnSprite({
      pos: at.set(x + Math.cos(angle) * 2.8, y + .5, z + Math.sin(angle) * 2.8), vel: way.set(Math.cos(angle) * speed, 2.2 + Math.random() * 5.2, Math.sin(angle) * speed),
      color: hot ? 0xff9838 : d % 2 === 0 ? 0x5c5750 : 0xa39b8e, size0: 2.6, size1: 13, life: 1.9 + Math.random(), drag: .9, grav: .45,
      additive: hot, opacity: hot ? .8 : .66, useCloud: true,
    });
  }
  field.floorDust?.(x, y, z, 9, 26);
}

/** 네 기의 강하. `tanks` 는 buildEscortTankMesh 가 만든 네 대이고, 출격이 끝나면 `onReady(index, position, heading)` 를 부른다.
 * 물체는 여기서 처음에 다 만든다. 컨테이너와 문은 따로 놓인 두 물체다. */
export function createMolotDrop({ tanks, center, ground, onReady = () => {}, posts = escortPosts, random = Math.random }) {
  const taken = [], called = [];
  let lead = 0;
  const pods = posts.map((post, index) => {
    const pod = buildMolotDropPod();
    // 문은 날아가므로 처음부터 컨테이너와 따로 둔다. 닫힌 동안에는 자리를 맞춰 준다.
    pod.frontDoor.removeFromParent();
    pod.root.rotation.order = pod.frontDoor.rotation.order = 'YXZ';
    pod.root.visible = pod.frontDoor.visible = false;
    return Object.assign(pod, {
      index, post, tank: tanks[index], state: 'idle', timer: 0, wait: 0, alt: 0, vy: 0, burn: 0, wake: 0,
      spot: { x: 0, z: 0, heading: 0, cost: 0 }, groundY: 0, doorVel: new THREE.Vector3(), doorSpin: new THREE.Vector3(), open: false, bounced: false, doorRests: false, progress: 0, leaveAt: 0,
    });
  });
  const working = pod => pod.state !== 'idle' && pod.state !== 'empty' && pod.state !== 'sinking';

  function closeDoor(pod) {
    const { frontDoor, doorBasePos, root } = pod;
    frontDoor.position.copy(doorBasePos).applyQuaternion(root.quaternion).add(root.position);
    frontDoor.quaternion.copy(root.quaternion);
  }
  function begin(pod, wait) {
    const { spot, root } = pod;
    pod.groundY = ground.height(spot.x, spot.z);
    pod.alt = molot.alt; pod.vy = molot.vy; pod.burn = .28; pod.wake = 0;
    pod.state = 'waiting'; pod.wait = wait; pod.timer = pod.progress = 0;
    pod.open = pod.bounced = pod.doorRests = false;
    root.position.set(spot.x, pod.groundY + pod.alt, spot.z);
    root.rotation.set(0, spot.heading, 0);
    closeDoor(pod);
    pod.tank.root.visible = false;
  }
  /** 부른 기체의 자리를 떨어지는 순간의 전차 둘레에서 정한다. */
  function send() {
    taken.length = 0;
    let wait = 0;
    for (const index of called) {
      const pod = pods[index];
      taken.push(pickLanding(ground, center, pod.post, taken, pod.spot));
      begin(pod, wait);
      wait += molot.gap[0] + random() * (molot.gap[1] - molot.gap[0]);
    }
    called.length = 0;
  }
  function fall(pod, dt) {
    const { root } = pod, low = pod.alt < molot.flash;
    pod.vy -= molot.pull * dt;
    pod.burn = low ? .85 : .28;
    // 시안은 한 프레임에 하나씩 낸다. 프레임 수와 상관없이 1초에 60개다.
    for (pod.wake += dt * 60; pod.wake >= 1; pod.wake--) spawnSprite({
      pos: at.set(root.position.x + spread(2.6), root.position.y + 4.4 - pod.vy * dt * Math.random(), root.position.z + spread(2.6)), vel: way.set(spread(3), 12, spread(3)),
      color: low ? 0xffa838 : 0xc8c4bc, size0: 1.8, size1: 8.2, life: .85, drag: .93, grav: .6, additive: low, opacity: .52, useCloud: true,
    });
    pod.alt += pod.vy * dt;
    if (pod.alt <= 0) {
      pod.alt = pod.vy = pod.burn = pod.timer = 0;
      pod.state = 'landed';
      const { x, z } = pod.spot;
      late.camShake = Math.min(.65, late.camShake + .48);
      spawnImpactExplosion(slam.set(x, pod.groundY + .5, z), 1.45);
      dustRing(x, pod.groundY, z);
      strike(x, pod.groundY, z);
    }
    root.position.y = pod.groundY + pod.alt;
    closeDoor(pod);
  }
  function blow(pod) {
    const { frontDoor, doorVel, doorSpin, tank, spot } = pod;
    pod.state = 'rollout'; pod.timer = 0; pod.open = true;
    forward.set(0, 0, 1).applyQuaternion(frontDoor.quaternion).normalize();
    doorVel.copy(forward).multiplyScalar(17.5); doorVel.y += 4.8;
    doorSpin.set(2.8, spread(.8), spread(.6));
    audio.playEscortCannon();
    late.camShake = Math.min(.45, Math.max(late.camShake, late.camShake + .16));
    for (let b = 0; b < 12; b++) {
      const hot = b < 5;
      spawnSprite({
        pos: at.copy(frontDoor.position).add(push.set(spread(4.2), spread(6.5), spread(.8))),
        vel: way.copy(forward).multiplyScalar(8 + Math.random() * 10).add(push.set(spread(5), 2 + Math.random() * 4, spread(5))),
        color: hot ? 0xffb844 : 0x989692, size0: 1.1, size1: 4.8, life: hot ? .28 : 1.25, drag: .9, grav: .8, additive: hot, opacity: hot ? .95 : .55, useCloud: true,
      });
    }
    tank.root.position.set(spot.x, pod.groundY, spot.z);
    tank.root.rotation.set(0, spot.heading, 0);
    tank.root.visible = true;
  }
  function flyDoor(pod, dt) {
    const { frontDoor, doorVel, doorSpin } = pod, p = frontDoor.position;
    if (pod.doorRests) return;
    const floor = sampleTerrainHeight(p.x, p.z, p.y) + .35;
    const turn = frontDoor.rotation, flat = (Math.floor(turn.x / Math.PI) + .5) * Math.PI;
    if (pod.bounced) {
      // 시안의 문은 기운 채 땅에 박혀 멈춘다. 여기서는 먼저 닿은 뒤 가까운 면으로 눕는다.
      const lie = 1 - Math.exp(-7 * dt);
      turn.x += (flat - turn.x) * lie; turn.z -= turn.z * lie;
      if (p.y <= floor && doorVel.lengthSq() <= .25 && Math.abs(flat - turn.x) + Math.abs(turn.z) < .01) { pod.doorRests = true; return; }
    }
    doorVel.y -= 24 * dt;
    p.addScaledVector(doorVel, dt);
    turn.y += doorSpin.y * dt;
    if (!pod.bounced) { turn.x += doorSpin.x * dt; turn.z += doorSpin.z * dt; }
    if (p.y > floor) return;
    p.y = floor;
    if (!pod.bounced) {
      pod.bounced = true;
      audio.playVehicleCrush(false);
      field.floorDust?.(p.x, floor - .3, p.z, 2.4, 10);
    }
    doorVel.y = Math.abs(doorVel.y) > 2 ? -doorVel.y * .24 : 0;
    doorVel.x *= .62; doorVel.z *= .62;
    doorSpin.multiplyScalar(.55);
  }
  function drive(pod, dt) {
    const { tank, spot } = pod, before = landing.rollout * (1 - Math.pow(1 - pod.progress, 2.4));
    pod.progress = Math.min(1, pod.progress + dt * molot.rollout);
    const run = landing.rollout * (1 - Math.pow(1 - pod.progress, 2.4)), x = spot.x + Math.sin(spot.heading) * run, z = spot.z + Math.cos(spot.heading) * run;
    tank.root.position.set(x, sampleTerrainHeight(x, z, tank.root.position.y + 1), z);
    tank.roll(run - before, run - before);
    if (pod.progress < 1) return;
    pod.state = 'empty'; pod.timer = 0;
    pod.leaveAt = molot.leave[0] + Math.random() * (molot.leave[1] - molot.leave[0]);
    onReady(pod.index, tank.root.position, spot.heading);
  }
  function leave(pod, dt) {
    // 부서진 차와 같은 식으로 땅에 가라앉는다. 컨테이너는 키가 커서 그만큼 더 내려간다.
    const share = Math.min(1, pod.timer / molot.sink), before = pod.root.position.y;
    pod.root.position.y = pod.groundY - 5.6 * share * share;
    pod.frontDoor.position.y += pod.root.position.y - before;
    if (share >= 1) { pod.state = 'idle'; pod.root.visible = pod.frontDoor.visible = false; }
  }
  return {
    pods,
    get busy() { return pods.some(working); },
    get active() { return pods.some(pod => pod.state !== 'idle'); },
    /** `list` 의 기체를 `after` 초 뒤에 내려보낸다. 이미 내려오는 중이면 false 다. */
    deploy(list = pods.map(pod => pod.index), after = 0) {
      if (list.some(index => working(pods[index]))) return false;
      for (const index of list) { called.push(index); pods[index].state = 'called'; }
      lead = after;
      if (!lead) send();
      return true;
    },
    update(dt) {
      if (called.length && (lead -= dt) <= 0) send();
      for (const pod of pods) {
        if (pod.state === 'idle' || pod.state === 'called') continue;
        pod.timer += dt;
        if (pod.state === 'waiting') {
          if (pod.timer < pod.wait) continue;
          pod.state = 'falling';
          pod.root.visible = pod.frontDoor.visible = true;
        }
        if (pod.state === 'falling') fall(pod, dt);
        else if (pod.state === 'landed' && pod.timer >= molot.doorAfter) blow(pod);
        if (pod.state === 'rollout') drive(pod, dt);
        else if (pod.state === 'empty' && pod.timer >= pod.leaveAt) { pod.state = 'sinking'; pod.timer = 0; }
        else if (pod.state === 'sinking') leave(pod, dt);
        if (pod.open && pod.state !== 'sinking') flyDoor(pod, dt);
      }
    },
    /** 전투를 닫는다. 내려오던 것도 남기지 않는다. */
    clear() {
      called.length = 0;
      for (const pod of pods) {
        if (working(pod)) pod.tank.root.visible = false;
        pod.state = 'idle';
        pod.root.visible = pod.frontDoor.visible = false;
      }
    },
  };
}
