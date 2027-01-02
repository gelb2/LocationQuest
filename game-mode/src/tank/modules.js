import { playerScene } from './scene-port.js';
import { publish } from './state-port.js';
import * as THREE from '../compat/three.js';
import { fitted } from '../../../game-map/src/pictures/fitted.js';
import { sizes } from '../../../game-map/src/world-real/picture-size.js';
import { appliqueMat, armorMat, darkSteelMat, glowAmberMat, glowTealMat, gunMetalMat, makeBeveledBox } from './materials.js';
import { chassisPivot, turretYaw } from './hull.js';
import { SLOT_LABELS } from '../weapons/catalog.js';
import { makeMountBase, missileMat, radomeMat } from './modules-shared.js';
import { buildLOSATModule, makeLOSATRound } from './losat.js';
import { buildHAROPModule, buildLOCAASModule, buildTomahawkModule } from './modules-cruise.js';
import { makeHAROPRound, makeLOCAASCarrier, makeLOCAASDart, makeTomahawkRound } from './modules-cruise-rounds.js';
import { buildAutocannon30Module, buildFlak20Module, buildMLRSModule, buildMortar120Module, makeMLRSRocket } from './modules-added.js';


// --- E. MODULAR SECONDARY WEAPON TURRETS & DRAG-AND-DROP HARDPOINT SLOTS ---
export const slotIdleMat = new THREE.MeshBasicMaterial({ color: 0xe88a3c, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
export const slotHoverMat = new THREE.MeshBasicMaterial({ color: 0x3ef09a, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
export const slotUsedMat = new THREE.MeshBasicMaterial({ color: 0x5c7c99, transparent: true, opacity: 0.25, side: THREE.DoubleSide });

// 5 Hardpoint Slots on Turret & Hull
const hardpointSpecs = [
  { id: 'turret_front', label: SLOT_LABELS.turret_front, parent: turretYaw, pos: new THREE.Vector3(0.0, 2.83, 1.45) },
  { id: 'turret_left',  label: SLOT_LABELS.turret_left, parent: turretYaw, pos: new THREE.Vector3(-1.55, 2.83, 0.25) },
  { id: 'turret_rear',  label: SLOT_LABELS.turret_rear, parent: turretYaw, pos: new THREE.Vector3(-2.05, 3.11, -4.35) },
  { id: 'hull_left',    label: SLOT_LABELS.hull_left, parent: chassisPivot, pos: new THREE.Vector3(-4.45, 3.85, -0.35) },
  { id: 'hull_right',   label: SLOT_LABELS.hull_right, parent: chassisPivot, pos: new THREE.Vector3(4.45, 3.85, -0.35) }
];
export const hardpoints = hardpointSpecs.map(spec => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.72, 24), slotIdleMat.clone());
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(spec.pos);
  ring.position.y += 0.03;
  spec.parent.add(ring);
  const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.08, 12), darkSteelMat);
  peg.position.copy(spec.pos);
  spec.parent.add(peg);
  return { ...spec, ring, occupiedBy: null };
});

// Staging Equipment Pad beside the tank (right side, x = 10.6)
export const stagingPad = new THREE.Group();
const padBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 17.2), darkSteelMat);
padBase.position.set(10.6, 0.08, -1.9); padBase.receiveShadow = true; stagingPad.add(padBase);
playerScene.attach(stagingPad);

function makePadLabel(text, x, z) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(20,22,26,0.85)'; ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#c9582a'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#f0ede6'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(fitted(c, 256 * sizes.print)); tex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  plate.rotation.x = -Math.PI / 2; plate.position.set(x, 0.175, z + 1.15);
  stagingPad.add(plate);
}

// 부포 하나에만 쓰는 재질. 같은 부포를 여러 개 만들어도 재질은 하나다.
const ownMats = new Map();
function ownMat(name, make) {
  if (!ownMats.has(name)) ownMats.set(name, make());
  return ownMats.get(name);
}

// Module 1: Automatic Grenade Launcher (자동 유탄발사기)
function buildAGLModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());
  const head = new THREE.Group(); head.position.y = 0.16; root.add(head);
  const yoke = makeBeveledBox(0.68, 0.54, 0.56, armorMat, 0.055, 2, 2.2);
  yoke.position.y = 0.28; head.add(yoke);
  const receiver = makeBeveledBox(0.42, 0.42, 1.05, darkSteelMat, 0.045, 2, 2.0);
  receiver.position.set(0, 0.68, 0.15); head.add(receiver);
  // Side cylindrical drum magazine + feed chute collar
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.36, 18), appliqueMat);
  drum.rotation.z = Math.PI / 2; drum.position.set(-0.36, 0.64, 0.12); drum.castShadow = true; head.add(drum);
  const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 14), darkSteelMat);
  drumCap.rotation.z = Math.PI / 2; drumCap.position.set(-0.56, 0.64, 0.12); head.add(drumCap);
  // Stubby heavy 40mm grenade barrel with muzzle collar & hydraulic recoil group
  const barrelGrp = new THREE.Group();
  const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.95, 14), gunMetalMat);
  bbl.rotation.x = Math.PI / 2; bbl.position.set(0, 0.70, 1.05); bbl.castShadow = true; barrelGrp.add(bbl);
  const bblCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.12, 14), darkSteelMat);
  bblCollar.rotation.x = Math.PI / 2; bblCollar.position.set(0, 0.70, 1.46); barrelGrp.add(bblCollar);
  const bblBore = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 12), ownMat('aglBore', () => new THREE.MeshBasicMaterial({ color: 0x050506 })));
  bblBore.rotation.x = Math.PI / 2; bblBore.position.set(0, 0.70, 1.53); barrelGrp.add(bblBore);
  head.add(barrelGrp);
  const sight = makeBeveledBox(0.24, 0.22, 0.34, darkSteelMat, 0.03, 2, 1.6);
  sight.position.set(0.28, 0.92, 0.22); head.add(sight);
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), glowTealMat);
  lens.position.set(0.28, 0.92, 0.40); head.add(lens);
  root.userData = { id: 'agl', label: '자동 유탄발사기', head, spinPart: null, slot: null, barrelGrp, recoil: 0 };
  return root;
}

// Module 2: Twin Heavy Autocannon / HMG RWS (2연장 중기관총·대공포)
function buildTwinHMGModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());
  const head = new THREE.Group(); head.position.y = 0.16; root.add(head);
  const turret = makeBeveledBox(0.96, 0.62, 0.92, armorMat, 0.07, 2, 2.2);
  turret.position.y = 0.34; head.add(turret);
  // Dual heavy beveled armored ammo boxes on flanks
  [-0.64, 0.64].forEach(ax => {
    const ammo = makeBeveledBox(0.32, 0.46, 0.64, appliqueMat, 0.04, 2, 2.0);
    ammo.position.set(ax, 0.42, -0.05); head.add(ammo);
  });
  // Twin long heavy autocannon barrels with independent alternating recoil groups
  const barrelGrps = [];
  [-0.22, 0.22].forEach(bx => {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.95, 14), darkSteelMat);
    shroud.rotation.x = Math.PI / 2; shroud.position.set(bx, 0.44, 0.92); shroud.castShadow = true; head.add(shroud);
    const bg = new THREE.Group();
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.55, 12), gunMetalMat);
    bbl.rotation.x = Math.PI / 2; bbl.position.set(bx, 0.44, 1.85); bbl.castShadow = true; bg.add(bbl);
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.18, 10), darkSteelMat);
    brake.rotation.x = Math.PI / 2; brake.position.set(bx, 0.44, 2.66); bg.add(brake);
    head.add(bg);
    barrelGrps.push(bg);
  });
  // Beveled electro-optical targeting pod on top-right
  const opt = makeBeveledBox(0.34, 0.30, 0.46, darkSteelMat, 0.04, 2, 1.8);
  opt.position.set(0.34, 0.80, 0.15); head.add(opt);
  const optLens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), glowAmberMat);
  optLens.position.set(0.34, 0.80, 0.39); head.add(optLens);
  root.userData = { id: 'hmg', label: '2연장 중기관총', head, spinPart: null, slot: null, barrelGrps, recoils: [0, 0] };
  return root;
}

// Module 3: C-RAM Close-In Weapon System (C-RAM 근접방어포)
function buildCRAMModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());
  const head = new THREE.Group(); head.position.y = 0.16; root.add(head);
  // Circular heavy armored pedestal + ammo drum
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.68, 18), armorMat);
  ped.position.y = 0.34; ped.castShadow = true; head.add(ped);
  const ammoDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.72, 16), darkSteelMat);
  ammoDrum.rotation.x = Math.PI / 2; ammoDrum.position.set(0, 0.52, -0.12); head.add(ammoDrum);
  // Iconic tall white cylindrical radar dome
  const domeCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.95, 20), radomeMat);
  domeCyl.position.set(0, 1.28, -0.08); domeCyl.castShadow = true; head.add(domeCyl);
  const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.40, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), radomeMat);
  domeCap.position.set(0, 1.75, -0.08); domeCap.castShadow = true; head.add(domeCap);
  // 6-barrel rotary gatling cluster
  const gatling = new THREE.Group();
  gatling.position.set(0, 0.78, 0.48);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const gBbl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.55, 8), gunMetalMat);
    gBbl.rotation.x = Math.PI / 2;
    gBbl.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.72);
    gatling.add(gBbl);
  }
  [0.42, 0.95, 1.38].forEach(cz => {
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), darkSteelMat);
    clamp.rotation.x = Math.PI / 2; clamp.position.z = cz; gatling.add(clamp);
  });
  head.add(gatling);
  root.userData = { id: 'cram', label: 'C-RAM 근접방어포', head, spinPart: gatling, slot: null };
  return root;
}

// Module 4: Kashtan-style Combined CIWS (카쉬탄 복합 방공포탑)
function buildKashtanModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());
  const head = new THREE.Group(); head.position.y = 0.16; root.add(head);
  const body = makeBeveledBox(1.05, 0.78, 1.08, armorMat, 0.08, 3, 2.2);
  body.position.y = 0.42; head.add(body);
  // Twin side-mounted 6-barrel rotary cannons
  [-0.64, 0.64].forEach(sx => {
    const pod = new THREE.Group(); pod.position.set(sx, 0.44, 0.35);
    const housing = makeBeveledBox(0.28, 0.34, 0.62, darkSteelMat, 0.04, 2, 1.8);
    pod.add(housing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const gb = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 8), gunMetalMat);
      gb.rotation.x = Math.PI / 2;
      gb.position.set(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0.75);
      pod.add(gb);
    }
    head.add(pod);
  });
  // Dual 4-tube SAM missile pods angled upward with beveled cradle clamps & stepped canister collars
  const samCapMat = ownMat('samCap', () => new THREE.MeshStandardMaterial({ color: 0x7a4c36, roughness: 0.45, metalness: 0.5, envMapIntensity: 1.0 }));
  [-1.04, 1.04].forEach(mx => {
    const mPod = new THREE.Group();
    mPod.position.set(mx, 0.68, -0.05);
    mPod.rotation.x = -0.32;
    // Trunnion elevation arm linking missile cluster to turret flank
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.44, 12), darkSteelMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-Math.sign(mx) * 0.32, -0.06, 0.02);
    mPod.add(arm);
    // Front & rear beveled armored cradle clamp bands
    [-0.36, 0.36].forEach(cz => {
      const cradle = makeBeveledBox(0.50, 0.50, 0.14, appliqueMat, 0.035, 2, 1.8);
      cradle.position.set(0, 0, cz);
      mPod.add(cradle);
    });
    [[-0.125, 0.125], [0.125, 0.125], [-0.125, -0.125], [0.125, -0.125]].forEach(([ox, oy]) => {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.098, 1.38, 12), missileMat);
      tube.rotation.x = Math.PI / 2; tube.position.set(ox, oy, 0); tube.castShadow = true; mPod.add(tube);
      const frontRing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.105, 0.10, 12), darkSteelMat);
      frontRing.rotation.x = Math.PI / 2; frontRing.position.set(ox, oy, 0.66); mPod.add(frontRing);
      const noseCap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), samCapMat);
      noseCap.position.set(ox, oy, 0.69); mPod.add(noseCap);
      const rearNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.105, 0.14, 12), gunMetalMat);
      rearNozzle.rotation.x = Math.PI / 2; rearNozzle.position.set(ox, oy, -0.71); mPod.add(rearNozzle);
    });
    head.add(mPod);
  });
  // Top fire-control radar dish & electro-optical dome
  const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.42, 12), darkSteelMat);
  dishMast.position.set(0, 0.98, -0.15); head.add(dishMast);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.22, 0.18, 18), radomeMat);
  dish.rotation.x = Math.PI / 2 - 0.15; dish.position.set(0, 1.24, 0.05); dish.castShadow = true; head.add(dish);
  const eoBall = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 12), darkSteelMat);
  eoBall.position.set(0.32, 0.96, 0.35); head.add(eoBall);
  root.userData = { id: 'kashtan', label: '카쉬탄 방공포탑', head, spinPart: null, slot: null };
  return root;
}

// Module 5: Heavy Pressurized Flamethrower Turret (화염방사기)
function buildFlamerModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());
  const head = new THREE.Group(); head.position.y = 0.16; root.add(head);

  const fuelTankMat = ownMat('fuelTank', () => new THREE.MeshStandardMaterial({ color: 0x5c3424, roughness: 0.48, metalness: 0.42 }));
  const hazardBandMat = ownMat('hazardBand', () => new THREE.MeshStandardMaterial({ color: 0xd96b1f, roughness: 0.52, metalness: 0.25 }));

  const yoke = makeBeveledBox(0.76, 0.56, 0.68, armorMat, 0.055, 2, 2.2);
  yoke.position.y = 0.28; head.add(yoke);

  const manifold = makeBeveledBox(0.50, 0.44, 0.96, darkSteelMat, 0.045, 2, 2.0);
  manifold.position.set(0, 0.60, 0.05); manifold.castShadow = true; head.add(manifold);

  // Twin side-mounted pressurized cylindrical napalm tanks + retaining bands
  [-0.46, 0.46].forEach(sx => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.92, 12), fuelTankMat);
    tank.rotation.x = Math.PI / 2; tank.position.set(sx, 0.58, -0.22); tank.castShadow = true; head.add(tank);
    [-0.46, 0.46].forEach(ez => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), fuelTankMat);
      cap.position.set(sx, 0.58, -0.22 + ez); head.add(cap);
    });
    [-0.24, 0.22].forEach(bz => {
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.212, 0.07, 12), hazardBandMat);
      strap.rotation.x = Math.PI / 2; strap.position.set(sx, 0.58, -0.22 + bz); head.add(strap);
    });
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8), darkSteelMat);
    hose.rotation.z = sx > 0 ? 0.6 : -0.6; hose.position.set(sx * 0.62, 0.64, 0.24); head.add(hose);
  });

  // Heavy projector tube + perforated heat shroud + flared igniter nozzle
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.55, 12), gunMetalMat);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.60, 1.18); barrel.castShadow = true; head.add(barrel);

  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 1.02, 12), darkSteelMat);
  shroud.rotation.x = Math.PI / 2; shroud.position.set(0, 0.60, 1.05); head.add(shroud);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.10, 0.28, 12), gunMetalMat);
  nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0, 0.60, 2.02); head.add(nozzle);

  // Pilot igniter bracket & subtle ember glow
  const igniter = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.22), darkSteelMat);
  igniter.position.set(0, 0.45, 2.02); head.add(igniter);
  const pilotGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    ownMat('pilotGlow', () => new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }))
  );
  pilotGlow.position.set(0, 0.47, 2.15); head.add(pilotGlow);

  root.userData = { id: 'flamer', label: '화염방사기', head, spinPart: null, slot: null };
  return root;
}

const moduleBuilders = {
  agl: buildAGLModule,
  hmg: buildTwinHMGModule,
  cram: buildCRAMModule,
  kashtan: buildKashtanModule,
  flamer: buildFlamerModule,
  losat: buildLOSATModule,
  mlrs: buildMLRSModule,
  autocannon30: buildAutocannon30Module,
  mortar120: buildMortar120Module,
  flak20: buildFlak20Module,
  tomahawk: buildTomahawkModule,
  locaas: buildLOCAASModule,
  harop: buildHAROPModule,
};
// 날아가는 탄의 모형. 탄 모듈(weapons/added-shots.js)이 재질을 읽지 않고 받아 합친다.
publish('roundModels', {
  losat: makeLOSATRound, mlrs: makeMLRSRocket,
  tomahawk: makeTomahawkRound, locaas: makeLOCAASCarrier, locaasDart: makeLOCAASDart, harop: makeHAROPRound,
});
const moduleShapes = new Map(); // 무기 id → 처음 만든 부포의 지오메트리
/** 부포 하나를 새로 만든다. 부를 때마다 따로 도는 포탑과 따로 세는 상태를 주고, 지오메트리와 재질은 같은 부포끼리 나눠 쓴다. */
export function createWeaponModule(id) {
  const build = moduleBuilders[id];
  if (!build) throw new Error(`모르는 부포: ${id}`);
  const mod = build(), shapes = moduleShapes.get(id), made = [];
  mod.traverse(part => {
    if (!part.isMesh) return;
    if (shapes) part.geometry = shapes[made.length];
    made.push(part.geometry);
  });
  if (!shapes) moduleShapes.set(id, made);
  Object.assign(mod.userData, { fireCd: 0, missileCd: 0, shotParity: 0, spinBoost: 0, target: null });
  return mod;
}

const moduleConfigs = [
  { id: 'agl',     home: new THREE.Vector3(10.6, 0.16,  4.4) },
  { id: 'hmg',     home: new THREE.Vector3(10.6, 0.16,  1.2) },
  { id: 'cram',    home: new THREE.Vector3(10.6, 0.16, -2.0) },
  { id: 'kashtan', home: new THREE.Vector3(10.6, 0.16, -5.2) },
  { id: 'flamer',  home: new THREE.Vector3(10.6, 0.16, -8.4) }
];
export const weaponModules = moduleConfigs.map(cfg => {
  const mod = createWeaponModule(cfg.id);
  mod.position.copy(cfg.home);
  mod.userData.homePos = cfg.home.clone();
  // Add invisible hit-proxy box so thin barrels are easy to grab with mouse
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.1, 2.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 0.95;
  hitBox.userData.isHitProxy = true;
  mod.add(hitBox);
  playerScene.attach(mod);
  makePadLabel(mod.userData.label, cfg.home.x, cfg.home.z);
  return mod;
});
