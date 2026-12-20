import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { darkSteelMat, evalPolyLoop, glowAmberMat, glowTealMat, gunMetalMat, hydraulicMat, makeBeveledBox, makePlanExtruded, makeSideExtruded, makeStrut, trackBandMatL, trackBandMatR, treadMat, trussMat } from '../tank/materials.js';
import { tankRoot } from '../tank/hull.js';
import { MBT_SHOES_PER_SIDE, enemies, enemyApcDarkMat, enemyApcMat, enemyBoreMat, enemyBrassBeltMat, enemyCanopyMat, enemyGreenNavMat, enemyGroup, enemyHeliMat, enemyMbtDarkMat, enemyMbtMat, enemyOpticMat, enemyPilotHelmetMat, enemyRotorBlurMat, enemyRubberMat, enemyShoeDummy, enemyStripeMat, enemyTailLightMat, enemyTireMat, enemyWarnYellowMat, hpBgMat, hydraFaceMat, makeEnemyMuzzleFlash, mbtTrackBandGeo, mbtTrackLoop, mbtTrackShoeGeo } from './assets.js';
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

export function createEnemyMesh(kind, tier = 0, spec = specOf(kind)) {
  if (spec) { const unit = buildUnit(kind, spec, tier); return Object.assign(unit, healthBar(unit.root, unit.hpY, unit.barW), { spec }); }
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  let maxHp = 100, radius = 2.6, aimY = 1.6, hpY = 4.2, barW = 3.8;
  let turretGrp = null, wheels = [], mainRotor = null, tailRotor = null;
  let barrelRecoilGrp = null, muzzleFlash = null, muzzleLight = null;
  let mgGrp = null, mgFlash = null, coaxFlash = null;
  let chinGunGrp = null, trackShoeMesh = null, navStrobe = null;

  if (kind === 'heavy') {
    // Modern Main Battle Tank (M1A2 Abrams / Leopard 2A7 HT-03-Grade Full-Detail Reference)
    maxHp = 180; radius = 3.5; aimY = 1.75; hpY = 4.6; barW = 4.6;

    // 1. Sculpted Sloped Glacis Hull + Upper Composite Deck + Spare Track Links + Tow Cable
    const mbtHullProf = [[-3.58, 0.46], [2.95, 0.46], [3.74, 0.94], [2.25, 1.48], [-3.28, 1.52], [-3.72, 1.06]];
    const hull = makeSideExtruded(mbtHullProf, 2.74, enemyMbtMat, 0.065, 2.4);
    bodyPivot.add(hull);
    const noseApplique = makeBeveledBox(2.58, 0.24, 1.45, enemyMbtDarkMat, 0.04, 2, 2.2);
    noseApplique.position.set(0, 1.24, 2.72); noseApplique.rotation.x = 0.34; bodyPivot.add(noseApplique);
    const iffNose = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.28), enemyStripeMat);
    iffNose.position.set(0, 1.38, 2.86); iffNose.rotation.x = 0.34; bodyPivot.add(iffNose);

    // Spare track links mounted on lower glacis + front braided tow cable
    [-0.78, -0.26, 0.26, 0.78].forEach(tx => {
      const sp = makeBeveledBox(0.42, 0.10, 0.32, darkSteelMat, 0.015, 1, 1.4);
      sp.position.set(tx, 0.88, 3.44); sp.rotation.x = 0.48; bodyPivot.add(sp);
    });
    bodyPivot.add(makeStrut(new THREE.Vector3(-0.84, 0.78, 3.68), new THREE.Vector3(0.0, 0.72, 3.74), 0.032, trussMat));
    bodyPivot.add(makeStrut(new THREE.Vector3(0.0, 0.72, 3.74), new THREE.Vector3(0.84, 0.78, 3.68), 0.032, trussMat));

    // Driver hatch + 3 armored periscope blocks + front mud flaps + tow shackles + caged headlights + rear tail lights
    const drvHatch = makeBeveledBox(0.76, 0.14, 0.68, enemyMbtDarkMat, 0.03, 2, 1.8);
    drvHatch.position.set(0.0, 1.52, 1.86); bodyPivot.add(drvHatch);
    [-0.22, 0, 0.22].forEach(px => {
      const vp = makeBeveledBox(0.16, 0.11, 0.14, darkSteelMat, 0.015, 1, 1.2);
      vp.position.set(px, 1.60, 2.18); bodyPivot.add(vp);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.03), glowTealMat);
      gl.position.set(px, 1.60, 2.26); bodyPivot.add(gl);
    });
    [-1.16, 1.16].forEach(lx => {
      const s = Math.sign(lx);
      const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 8, 12), trussMat);
      shackle.position.set(lx * 0.72, 0.78, 3.68); bodyPivot.add(shackle);
      const hlBox = makeBeveledBox(0.34, 0.24, 0.28, darkSteelMat, 0.03, 2, 1.6);
      hlBox.position.set(lx, 1.22, 3.44); bodyPivot.add(hlBox);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.05), glowAmberMat);
      bulb.position.set(lx, 1.22, 3.59); bodyPivot.add(bulb);
      const fender = makeBeveledBox(0.72, 0.12, 0.62, enemyMbtDarkMat, 0.025, 2, 1.8);
      fender.position.set(s * 1.56, 1.18, 3.52); fender.rotation.x = 0.26; bodyPivot.add(fender);
      // Rear mudflap + glowing red brake/tail light
      const rearFlap = makeBeveledBox(0.68, 0.34, 0.08, enemyRubberMat, 0.015, 1, 1.2);
      rearFlap.position.set(s * 1.56, 0.88, -3.76); rearFlap.rotation.x = -0.18; bodyPivot.add(rearFlap);
      const tailBox = makeBeveledBox(0.26, 0.16, 0.14, darkSteelMat, 0.02, 1, 1.2);
      tailBox.position.set(s * 1.18, 1.28, -3.66); bodyPivot.add(tailBox);
      const tailLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.04), enemyTailLightMat);
      tailLens.position.set(s * 1.18, 1.28, -3.74); bodyPivot.add(tailLens);
    });

    // Rear raised turbine engine deck + louvered grilles + exhaust diffuser + armored fuel caps
    const engDeck = makeBeveledBox(2.58, 0.26, 2.42, enemyMbtDarkMat, 0.045, 2, 2.2);
    engDeck.position.set(0, 1.58, -2.06); bodyPivot.add(engDeck);
    for (let gi = -2; gi <= 2; gi++) {
      const louver = makeBeveledBox(0.36, 0.08, 1.62, darkSteelMat, 0.015, 1, 1.6);
      louver.position.set(gi * 0.46, 1.72, -2.06); bodyPivot.add(louver);
    }
    const rearGrille = makeBeveledBox(1.85, 0.56, 0.18, darkSteelMat, 0.03, 2, 1.8);
    rearGrille.position.set(0, 1.06, -3.68); bodyPivot.add(rearGrille);
    const exhaustGlow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 0.06), glowAmberMat);
    exhaustGlow.position.set(0, 1.04, -3.77); bodyPivot.add(exhaustGlow);

    // 2. Continuous Filleted Steel Tracks + 3D Instanced Track Shoes + Toothed Sprockets + 7 Roadwheels + Bolted Skirts
    [-1.56, 1.56].forEach(sx => {
      const sSign = Math.sign(sx);
      const trackMesh = new THREE.Mesh(mbtTrackBandGeo, sSign > 0 ? trackBandMatL : trackBandMatR);
      trackMesh.position.x = sx; trackMesh.castShadow = true; trackMesh.receiveShadow = true;
      root.add(trackMesh);

      const idler = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.68, 14), darkSteelMat);
      idler.rotation.z = Math.PI / 2; idler.position.set(sx, 0.72, 3.36); root.add(idler);
      wheels.push(idler);

      const spGrp = new THREE.Group();
      spGrp.position.set(sx, 0.70, -3.40);
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.72, 16), gunMetalMat);
      sprocket.rotation.z = Math.PI / 2; spGrp.add(sprocket);
      for (let ti = 0; ti < 8; ti++) {
        const ta = (ti / 8) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.09), darkSteelMat);
        tooth.position.set(0, Math.sin(ta) * 0.40, Math.cos(ta) * 0.40);
        tooth.rotation.x = -ta; spGrp.add(tooth);
      }
      root.add(spGrp);
      wheels.push(spGrp);

      for (let wi = 0; wi < 7; wi++) {
        const wz = -2.74 + wi * 0.91;
        const rwGrp = new THREE.Group();
        rwGrp.position.set(sx, 0.43, wz);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.64, 14), enemyRubberMat);
        tire.rotation.z = Math.PI / 2; rwGrp.add(tire);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.67, 12), enemyMbtMat);
        rim.rotation.z = Math.PI / 2; rwGrp.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.71, 8), darkSteelMat);
        hub.rotation.z = Math.PI / 2; rwGrp.add(hub);
        root.add(rwGrp);
        wheels.push(rwGrp);
        if (wi % 2 === 0) {
          root.add(makeStrut(new THREE.Vector3(sx - sSign * 0.22, 0.44, wz), new THREE.Vector3(sx - sSign * 0.42, 0.96, wz - 0.22), 0.045, hydraulicMat));
        }
      }
      // 7-panel heavy composite ballistic side skirts with hinge ribs & hex fasteners
      for (let si = 0; si < 7; si++) {
        const skZ = -2.92 + si * 0.99;
        const sk = makeBeveledBox(0.14, 0.68, 0.96, si === 0 ? enemyMbtMat : enemyMbtDarkMat, 0.025, 2, 2.0);
        sk.position.set(sx + sSign * 0.34, 0.98, skZ);
        bodyPivot.add(sk);
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.28), darkSteelMat);
        hinge.position.set(sx + sSign * 0.42, 1.24, skZ);
        bodyPivot.add(hinge);
      }
    });

    // 3D Sculpted Track Shoes InstancedMesh (both sides in 1 draw call!)
    trackShoeMesh = new THREE.InstancedMesh(mbtTrackShoeGeo, treadMat, MBT_SHOES_PER_SIDE * 2);
    trackShoeMesh.castShadow = true;
    trackShoeMesh.receiveShadow = true;
    trackShoeMesh.frustumCulled = false;
    let shoeIdx = 0;
    [-1.56, 1.56].forEach(sx => {
      for (let si = 0; si < MBT_SHOES_PER_SIDE; si++) {
        const ev = evalPolyLoop(mbtTrackLoop.segs, mbtTrackLoop.totalLen, si / MBT_SHOES_PER_SIDE);
        enemyShoeDummy.position.set(sx, ev.y, ev.z);
        enemyShoeDummy.rotation.set(ev.rx, 0, 0);
        enemyShoeDummy.scale.set(0.64, 0.72, 0.72);
        enemyShoeDummy.updateMatrix();
        trackShoeMesh.setMatrixAt(shoeIdx++, enemyShoeDummy.matrix);
      }
    });
    trackShoeMesh.instanceMatrix.needsUpdate = true;
    root.add(trackShoeMesh);

    // 3. Sculpted Multi-Faceted Composite Turret + ERA + Bustle Basket + Recoiling 120mm L/55 + Coax & Cupola MGs
    turretGrp = new THREE.Group();
    turretGrp.position.set(0, 1.56, 0.15);
    const turRing = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.52, 0.22, 22), darkSteelMat);
    turRing.position.y = 0.08; turretGrp.add(turRing);

    const turPlan = [
      [-1.38, -2.48], [1.38, -2.48], [1.64, -0.35], [1.54, 0.98],
      [0.82, 2.08], [-0.82, 2.08], [-1.54, 0.98], [-1.64, -0.35]
    ];
    const turMain = makePlanExtruded(turPlan, 0.92, enemyMbtMat, 0.075, 2.4);
    turMain.position.y = 0.50; turretGrp.add(turMain);

    const turRoof = makeBeveledBox(2.28, 0.16, 3.15, enemyMbtDarkMat, 0.04, 2, 2.2);
    turRoof.position.set(0, 1.00, -0.35); turretGrp.add(turRoof);
    // Blowout ammo-compartment panel seams on rear turret roof + crosswind sensor mast
    [-0.58, 0.58].forEach(bx => {
      const bp = makeBeveledBox(0.96, 0.05, 1.15, enemyMbtMat, 0.015, 1, 1.6);
      bp.position.set(bx, 1.09, -1.48); turretGrp.add(bp);
    });
    const metMast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.72, 8), darkSteelMat);
    metMast.position.set(-0.98, 1.42, -1.92); turretGrp.add(metMast);
    const metCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), gunMetalMat);
    metCap.position.set(-0.98, 1.78, -1.92); turretGrp.add(metCap);

    // Angled arrowhead cheek wedges + bolted ERA blocks + grab rails + 4-tube smoke launchers
    [-1, 1].forEach(s => {
      const wedge = makeBeveledBox(1.02, 0.76, 1.24, enemyMbtMat, 0.06, 2, 2.0);
      wedge.position.set(s * 0.94, 0.48, 1.62); wedge.rotation.y = -s * 0.56; turretGrp.add(wedge);
      for (let ei = 0; ei < 3; ei++) {
        const ez = 0.65 - ei * 0.78;
        const era = makeBeveledBox(0.18, 0.56, 0.68, enemyMbtDarkMat, 0.03, 2, 1.8);
        era.position.set(s * 1.66, 0.50, ez);
        era.rotation.z = s * 0.14; turretGrp.add(era);
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6), trussMat);
        bolt.rotation.z = Math.PI / 2; bolt.position.set(s * 1.76, 0.66, ez); turretGrp.add(bolt);
      }
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 1.25), enemyStripeMat);
      st.position.set(s * 1.76, 0.52, -0.55); turretGrp.add(st);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.95, 8), trussMat);
      rail.rotation.x = Math.PI / 2; rail.position.set(s * 1.22, 1.08, -0.75); turretGrp.add(rail);
      for (let g = 0; g < 4; g++) {
        const sm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.38, 8), gunMetalMat);
        sm.position.set(s * 1.58, 0.76, 0.58 - g * 0.18);
        sm.rotation.set(0.45, s * 0.35, -s * 0.38); turretGrp.add(sm);
      }
    });

    // Open-frame steel truss bustle stowage basket + ammo cans inside
    const bCorners = [
      new THREE.Vector3(-1.26, 0.34, -2.52), new THREE.Vector3(1.26, 0.34, -2.52),
      new THREE.Vector3(-1.14, 0.34, -3.18), new THREE.Vector3(1.14, 0.34, -3.18),
      new THREE.Vector3(-1.26, 0.88, -2.52), new THREE.Vector3(1.26, 0.88, -2.52),
      new THREE.Vector3(-1.14, 0.88, -3.18), new THREE.Vector3(1.14, 0.88, -3.18)
    ];
    [[0,2],[1,3],[2,3],[4,6],[5,7],[6,7],[2,6],[3,7],[0,6],[1,7]].forEach(([a, b]) => {
      turretGrp.add(makeStrut(bCorners[a], bCorners[b], 0.028, trussMat));
    });
    [-0.55, 0.45].forEach(bx => {
      const pack = makeBeveledBox(0.68, 0.38, 0.48, darkSteelMat, 0.04, 2, 1.8);
      pack.position.set(bx, 0.56, -2.84); turretGrp.add(pack);
    });

    // Cast gun mantlet + fixed hydraulic recuperators + coaxial MG + RECOILING 120mm L/55 barrel group
    const mantlet = makeBeveledBox(0.96, 0.66, 0.82, darkSteelMat, 0.07, 2, 2.0);
    mantlet.position.set(0, 0.48, 2.08); turretGrp.add(mantlet);
    [-0.24, 0.24].forEach(rx => {
      const rec = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 8), hydraulicMat);
      rec.rotation.x = Math.PI / 2; rec.position.set(rx, 0.48, 2.48); turretGrp.add(rec);
    });
    const coaxBbl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.030, 0.72, 8), gunMetalMat);
    coaxBbl.rotation.x = Math.PI / 2; coaxBbl.position.set(-0.34, 0.50, 2.64); turretGrp.add(coaxBbl);
    coaxFlash = makeEnemyMuzzleFlash(0.45, 0xffd27a);
    coaxFlash.position.set(-0.34, 0.50, 3.02); turretGrp.add(coaxFlash);

    barrelRecoilGrp = new THREE.Group();
    barrelRecoilGrp.position.set(0, 0.48, 0);
    const bblBase = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.18, 1.65, 14), gunMetalMat);
    bblBase.rotation.x = Math.PI / 2; bblBase.position.set(0, 0, 2.98); bblBase.castShadow = true; barrelRecoilGrp.add(bblBase);
    const evac = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.78, 16), enemyMbtDarkMat);
    evac.rotation.x = Math.PI / 2; evac.position.set(0, 0, 3.88); barrelRecoilGrp.add(evac);
    const bblTip = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.128, 2.65, 14), gunMetalMat);
    bblTip.rotation.x = Math.PI / 2; bblTip.position.set(0, 0, 5.28); bblTip.castShadow = true; barrelRecoilGrp.add(bblTip);
    const bblBore = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.06, 12), enemyBoreMat);
    bblBore.rotation.x = Math.PI / 2; bblBore.position.set(0, 0, 6.61); barrelRecoilGrp.add(bblBore);
    [2.75, 4.75, 5.85].forEach(cz => {
      const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.10, 12), darkSteelMat);
      clamp.rotation.x = Math.PI / 2; clamp.position.set(0, 0, cz); barrelRecoilGrp.add(clamp);
    });
    const mrs = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), darkSteelMat);
    mrs.position.set(0, 0.17, 6.52); barrelRecoilGrp.add(mrs);
    muzzleFlash = makeEnemyMuzzleFlash(1.65, 0xffdf99);
    muzzleFlash.position.set(0, 0, 6.66); barrelRecoilGrp.add(muzzleFlash);
    turretGrp.add(barrelRecoilGrp);

    // Commander CITV thermal optic + Loader hatch + 6-Periscope Cupola + Pintle .50 cal M2 MG with brass belt
    const citvBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.46, 14), darkSteelMat);
    citvBase.position.set(-0.76, 1.20, 0.35); turretGrp.add(citvBase);
    const citvHead = makeBeveledBox(0.42, 0.28, 0.42, enemyMbtDarkMat, 0.03, 2, 1.6);
    citvHead.position.set(-0.76, 1.48, 0.35); turretGrp.add(citvHead);
    const citvLens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), enemyOpticMat);
    citvLens.position.set(-0.76, 1.48, 0.57); turretGrp.add(citvLens);

    const loaderHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.12, 14), enemyMbtMat);
    loaderHatch.position.set(-0.62, 1.12, -0.48); turretGrp.add(loaderHatch);

    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.50, 0.26, 16), enemyMbtMat);
    cup.position.set(0.68, 1.12, -0.35); turretGrp.add(cup);
    for (let pi = 0; pi < 6; pi++) {
      const pa = (pi / 6) * Math.PI * 2;
      const pGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.04), glowTealMat);
      pGlass.position.set(0.68 + Math.sin(pa) * 0.45, 1.16, -0.35 + Math.cos(pa) * 0.45);
      pGlass.rotation.y = pa; turretGrp.add(pGlass);
    }
    mgGrp = new THREE.Group();
    mgGrp.position.set(0.68, 1.36, -0.25);
    const mgBox = makeBeveledBox(0.22, 0.20, 0.48, darkSteelMat, 0.025, 1, 1.4);
    mgGrp.add(mgBox);
    const ammoCan = makeBeveledBox(0.14, 0.22, 0.28, enemyMbtDarkMat, 0.02, 1, 1.2);
    ammoCan.position.set(-0.20, -0.02, 0.02); mgGrp.add(ammoCan);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.14), enemyBrassBeltMat);
    belt.position.set(-0.12, 0.05, 0.02); mgGrp.add(belt);
    const mgShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.34, 8), darkSteelMat);
    mgShroud.rotation.x = Math.PI / 2; mgShroud.position.set(0, 0.02, 0.36); mgGrp.add(mgShroud);
    const mg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.96, 8), gunMetalMat);
    mg.rotation.x = Math.PI / 2; mg.position.set(0, 0.02, 0.88); mgGrp.add(mg);
    mgFlash = makeEnemyMuzzleFlash(0.55, 0xffd27a);
    mgFlash.position.set(0, 0.02, 1.38); mgGrp.add(mgFlash);
    turretGrp.add(mgGrp);

    [-1.18, 1.18].forEach((ax, idx) => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 2.2 + idx * 0.55, 6), darkSteelMat);
      ant.position.set(ax, 2.02, -2.25); turretGrp.add(ant);
    });
    bodyPivot.add(turretGrp);
  } else if (kind === 'light') {
    // Modern 8x8 Wheeled IFV / APC (Stryker / LAV-25 / BTR-82A HT-03-Grade Full-Detail Reference)
    maxHp = 75; radius = 2.7; aimY = 1.45; hpY = 4.2; barW = 3.6;

    // 1. Sculpted V-Hull Boat-Nosed Armored Body + Trim Vane + Roof Hatches + Brush Guards + Rear Jerry Cans
    const apcProf = [[-3.18, 0.66], [2.46, 0.66], [3.38, 1.28], [2.15, 1.96], [-2.96, 2.00], [-3.28, 1.24]];
    const body = makeSideExtruded(apcProf, 2.38, enemyApcMat, 0.065, 2.2);
    bodyPivot.add(body);
    const trimVane = makeBeveledBox(2.18, 0.44, 0.10, enemyApcDarkMat, 0.025, 2, 2.0);
    trimVane.position.set(0, 1.46, 3.24); trimVane.rotation.x = -0.45; bodyPivot.add(trimVane);
    // Front tow cable across glacis
    bodyPivot.add(makeStrut(new THREE.Vector3(-0.70, 0.98, 3.36), new THREE.Vector3(0.70, 0.98, 3.36), 0.028, trussMat));

    [-1, 1].forEach(s => {
      const sidePlate = makeBeveledBox(0.24, 0.72, 5.25, enemyApcMat, 0.045, 2, 2.0);
      sidePlate.position.set(s * 1.24, 1.54, -0.32); sidePlate.rotation.z = s * 0.24; bodyPivot.add(sidePlate);
      for (let ti = 0; ti < 4; ti++) {
        const tile = makeBeveledBox(0.10, 0.52, 1.05, enemyApcDarkMat, 0.02, 2, 1.8);
        tile.position.set(s * 1.38, 1.54, -2.05 + ti * 1.22); tile.rotation.z = s * 0.24; bodyPivot.add(tile);
      }
      const iffBand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 1.45), enemyStripeMat);
      iffBand.position.set(s * 1.45, 1.58, 0.42); bodyPivot.add(iffBand);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 4.2, 8), trussMat);
      rail.rotation.x = Math.PI / 2; rail.position.set(s * 1.12, 2.06, -0.65); bodyPivot.add(rail);
      const bin = makeBeveledBox(0.32, 0.36, 1.15, darkSteelMat, 0.03, 2, 1.6);
      bin.position.set(s * 1.32, 1.72, -1.85); bodyPivot.add(bin);
      // Rear troop roof hatches with hinge bars
      const rHatch = makeBeveledBox(0.68, 0.08, 0.76, enemyApcDarkMat, 0.02, 1, 1.4);
      rHatch.position.set(s * 0.44, 2.04, -1.88); bodyPivot.add(rHatch);
      // Rear jerry cans & glowing red tail lights
      const jCan = makeBeveledBox(0.26, 0.44, 0.18, enemyApcDarkMat, 0.02, 1, 1.4);
      jCan.position.set(s * 1.04, 1.42, -3.26); bodyPivot.add(jCan);
      const tLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.05), enemyTailLightMat);
      tLight.position.set(s * 1.04, 1.78, -3.22); bodyPivot.add(tLight);
    });

    const ramp = makeBeveledBox(1.82, 1.22, 0.18, enemyApcDarkMat, 0.035, 2, 2.0);
    ramp.position.set(0, 1.32, -3.24); ramp.rotation.x = 0.16; bodyPivot.add(ramp);
    [-0.78, 0.78].forEach(hx => {
      bodyPivot.add(makeStrut(new THREE.Vector3(hx, 0.88, -3.22), new THREE.Vector3(hx, 1.72, -3.32), 0.04, hydraulicMat));
    });
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.75, 12), darkSteelMat);
    muffler.rotation.x = Math.PI / 2; muffler.position.set(1.42, 1.62, -1.55); bodyPivot.add(muffler);
    for (let p = -1; p <= 1; p++) {
      const peri = makeBeveledBox(0.28, 0.16, 0.24, darkSteelMat, 0.02, 2, 1.2);
      peri.position.set(p * 0.36 - 0.35, 2.04, 1.75); bodyPivot.add(peri);
      const pgl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.04), glowTealMat);
      pgl.position.set(p * 0.36 - 0.35, 2.05, 1.88); bodyPivot.add(pgl);
    }
    [-0.96, 0.96].forEach(hx => {
      const hlC = makeBeveledBox(0.32, 0.20, 0.22, darkSteelMat, 0.025, 1, 1.4);
      hlC.position.set(hx, 1.44, 3.08); bodyPivot.add(hlC);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.06), glowAmberMat);
      hl.position.set(hx, 1.44, 3.20); bodyPivot.add(hl);
      // Steel brush-guard bar framing headlight
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.04), trussMat);
      guard.position.set(hx, 1.56, 3.22); bodyPivot.add(guard);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.038, 8, 12), trussMat);
      hook.position.set(hx * 0.72, 0.96, 3.38); bodyPivot.add(hook);
    });

    // 2. 8x8 Heavy Off-Road Chevron-Tread Tires + 6-Lug Wheel Bolts + Beadlock Rings + Control Arms
    const axleZs = [-2.22, -0.78, 0.72, 2.16];
    axleZs.forEach(wz => {
      [-1.36, 1.36].forEach(wx => {
        const s = Math.sign(wx);
        const arch = makeBeveledBox(0.56, 0.10, 1.22, enemyApcDarkMat, 0.02, 1, 1.6);
        arch.position.set(wx, 1.22, wz); bodyPivot.add(arch);
        root.add(makeStrut(new THREE.Vector3(wx - s * 0.22, 0.62, wz), new THREE.Vector3(wx - s * 0.44, 1.18, wz), 0.055, hydraulicMat));
        root.add(makeStrut(new THREE.Vector3(wx - s * 0.18, 0.56, wz), new THREE.Vector3(wx - s * 0.62, 0.72, wz), 0.045, darkSteelMat));

        const wGrp = new THREE.Group();
        wGrp.position.set(wx, 0.57, wz);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.46, 18), enemyTireMat);
        tire.rotation.z = Math.PI / 2; tire.castShadow = true; wGrp.add(tire);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.49, 14), enemyApcMat);
        rim.rotation.z = Math.PI / 2; wGrp.add(rim);
        const bead = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 6, 14), darkSteelMat);
        bead.rotation.y = Math.PI / 2; bead.position.x = s * 0.245; wGrp.add(bead);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.53, 8), darkSteelMat);
        hub.rotation.z = Math.PI / 2; wGrp.add(hub);
        // 6 wheel lug nuts around hub
        for (let li = 0; li < 6; li++) {
          const la = (li / 6) * Math.PI * 2;
          const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 6), gunMetalMat);
          lug.rotation.z = Math.PI / 2;
          lug.position.set(s * 0.255, Math.sin(la) * 0.22, Math.cos(la) * 0.22);
          wGrp.add(lug);
        }
        root.add(wGrp);
        wheels.push(wGrp);
      });
    });

    // 3. Sculpted 30mm Unmanned RWS Autocannon (Recoiling) + Coax MG + Twin ATGM Pod + Smoke Dischargers
    turretGrp = new THREE.Group();
    turretGrp.position.set(0, 2.02, -0.15);
    const rwsRing = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.16, 18), darkSteelMat);
    rwsRing.position.y = 0.06; turretGrp.add(rwsRing);
    const rwsPlan = [[-0.68, -0.88], [0.68, -0.88], [0.78, 0.25], [0.48, 0.88], [-0.48, 0.88], [-0.78, 0.25]];
    const rwsBody = makePlanExtruded(rwsPlan, 0.64, enemyApcMat, 0.055, 1.8);
    rwsBody.position.y = 0.42; turretGrp.add(rwsBody);
    const cannonShroud = makeBeveledBox(0.32, 0.30, 0.96, darkSteelMat, 0.035, 2, 1.6);
    cannonShroud.position.set(0, 0.44, 1.05); turretGrp.add(cannonShroud);

    barrelRecoilGrp = new THREE.Group();
    barrelRecoilGrp.position.set(0, 0.44, 0);
    const cannonBbl = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.075, 2.25, 12), gunMetalMat);
    cannonBbl.rotation.x = Math.PI / 2; cannonBbl.position.set(0, 0, 2.30); cannonBbl.castShadow = true; barrelRecoilGrp.add(cannonBbl);
    [1.85, 2.55].forEach(rz => {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.09, 10), darkSteelMat);
      rib.rotation.x = Math.PI / 2; rib.position.set(0, 0, rz); barrelRecoilGrp.add(rib);
    });
    const muzzleBrake = makeBeveledBox(0.14, 0.14, 0.24, darkSteelMat, 0.02, 1, 1.2);
    muzzleBrake.position.set(0, 0, 3.45); barrelRecoilGrp.add(muzzleBrake);
    const ifvBore = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.04, 10), enemyBoreMat);
    ifvBore.rotation.x = Math.PI / 2; ifvBore.position.set(0, 0, 3.58); barrelRecoilGrp.add(ifvBore);
    muzzleFlash = makeEnemyMuzzleFlash(0.88, 0xffd26a);
    muzzleFlash.position.set(0, 0, 3.62); barrelRecoilGrp.add(muzzleFlash);
    turretGrp.add(barrelRecoilGrp);

    // Coax 7.62mm MG beside 30mm cannon
    const ifvCoax = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.78, 8), gunMetalMat);
    ifvCoax.rotation.x = Math.PI / 2; ifvCoax.position.set(-0.24, 0.44, 1.38); turretGrp.add(ifvCoax);
    coaxFlash = makeEnemyMuzzleFlash(0.42, 0xffd27a);
    coaxFlash.position.set(-0.24, 0.44, 1.80); turretGrp.add(coaxFlash);

    // Twin ATGM launcher pod with cradle clamps & rear exhaust nozzles
    const atgmCradle = makeBeveledBox(0.32, 0.56, 0.62, enemyApcDarkMat, 0.03, 2, 1.6);
    atgmCradle.position.set(0.92, 0.48, 0.05); turretGrp.add(atgmCradle);
    [0.14, -0.14].forEach(oy => {
      const atgm = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.108, 1.52, 12), darkSteelMat);
      atgm.rotation.x = Math.PI / 2; atgm.position.set(0.94, 0.48 + oy, 0.05); turretGrp.add(atgm);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), enemyStripeMat);
      cap.position.set(0.94, 0.48 + oy, 0.80); turretGrp.add(cap);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 0.14, 10), gunMetalMat);
      nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0.94, 0.48 + oy, -0.74); turretGrp.add(nozzle);
    });
    const eoPod = makeBeveledBox(0.36, 0.34, 0.48, darkSteelMat, 0.035, 2, 1.6);
    eoPod.position.set(-0.48, 0.86, 0.25); turretGrp.add(eoPod);
    const eoLens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), enemyOpticMat);
    eoLens.position.set(-0.48, 0.86, 0.50); turretGrp.add(eoLens);
    for (let sg = 0; sg < 3; sg++) {
      const sm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.30, 8), gunMetalMat);
      sm.position.set(-0.82, 0.62, 0.42 - sg * 0.16); sm.rotation.set(0.45, -0.35, 0.38); turretGrp.add(sm);
    }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 1.95, 6), darkSteelMat);
    ant.position.set(-0.56, 1.62, -0.68); turretGrp.add(ant);
    bodyPivot.add(turretGrp);
  } else {
    // Modern Tandem-Seat Attack Helicopter (AH-64D Apache Longbow HT-03-Grade Full-Detail Reference)
    maxHp = 45; radius = 3.2; aimY = 0.2; hpY = 3.7; barW = 4.2;

    // 1. Sculpted Narrow Tandem Fuselage + EFAB Avionics Bays + Wire Cutters + UHF/Pitot Antennas
    const heliProf = [
      [-6.55, 0.55], [-6.05, 1.95], [-5.25, 1.92], [-4.85, 0.65], [-1.85, 0.45],
      [-1.35, 1.08], [0.85, 1.18], [2.45, 0.72], [3.68, 0.16], [3.90, -0.32],
      [2.45, -0.70], [-1.45, -0.64], [-2.15, -0.12], [-5.48, 0.18]
    ];
    const fuselage = makeSideExtruded(heliProf, 1.16, enemyHeliMat, 0.065, 2.4);
    bodyPivot.add(fuselage);

    [-0.78, 0.78].forEach(ex => {
      const efab = makeBeveledBox(0.54, 0.58, 3.15, enemyHeliMat, 0.06, 2, 2.0);
      efab.position.set(ex, -0.22, 1.25); efab.rotation.z = Math.sign(ex) * 0.18; bodyPivot.add(efab);
    });
    const wspsTop = makeBeveledBox(0.06, 0.34, 0.42, darkSteelMat, 0.01, 1, 1.0);
    wspsTop.position.set(0, 1.28, 0.85); wspsTop.rotation.x = -0.45; bodyPivot.add(wspsTop);
    const wspsBot = makeBeveledBox(0.06, 0.28, 0.38, darkSteelMat, 0.01, 1, 1.0);
    wspsBot.position.set(0, -0.82, 3.15); wspsBot.rotation.x = 0.45; bodyPivot.add(wspsBot);
    // UHF/VHF blade antennas on dorsal tail boom & belly
    const uhfTop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.14), darkSteelMat);
    uhfTop.position.set(0, 0.72, -3.55); uhfTop.rotation.x = -0.32; bodyPivot.add(uhfTop);
    const uhfBot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.12), darkSteelMat);
    uhfBot.position.set(0, -0.22, -3.85); uhfBot.rotation.x = 0.28; bodyPivot.add(uhfBot);

    // 2. Semi-Transparent Stepped Armored Tandem Canopy + Visible Cockpit Crew/Seats/HUD + Windshield Wipers
    // Tandem armored bucket seats, side consoles & crew helmets inside canopy
    [[0.42, 2.05], [0.76, 0.85]].forEach(([sy, sz]) => {
      const seat = makeBeveledBox(0.46, 0.48, 0.16, darkSteelMat, 0.02, 1, 1.0);
      seat.position.set(0, sy, sz - 0.18); seat.rotation.x = -0.15; bodyPivot.add(seat);
      const torso = makeBeveledBox(0.38, 0.32, 0.24, enemyMbtDarkMat, 0.03, 1, 1.0);
      torso.position.set(0, sy - 0.02, sz - 0.04); bodyPivot.add(torso);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), enemyPilotHelmetMat);
      helmet.position.set(0, sy + 0.24, sz); bodyPivot.add(helmet);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.08), enemyBoreMat);
      visor.position.set(0, sy + 0.23, sz + 0.11); bodyPivot.add(visor);
    });
    const hudGlow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.05), glowTealMat);
    hudGlow.position.set(0, 0.52, 2.58); bodyPivot.add(hudGlow);
    const hudRear = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.05), glowTealMat);
    hudRear.position.set(0, 0.86, 1.32); bodyPivot.add(hudRear);

    const canopyFront = makeBeveledBox(0.98, 0.56, 1.62, enemyCanopyMat, 0.04, 2, 1.8);
    canopyFront.position.set(0, 0.58, 2.18); canopyFront.rotation.x = 0.34; bodyPivot.add(canopyFront);
    const canopyRear = makeBeveledBox(1.06, 0.62, 1.44, enemyCanopyMat, 0.04, 2, 1.8);
    canopyRear.position.set(0, 0.94, 0.88); canopyRear.rotation.x = 0.10; bodyPivot.add(canopyRear);
    [1.48, 2.82].forEach((mz, idx) => {
      const frame = makeBeveledBox(1.08 - idx * 0.14, 0.62, 0.08, darkSteelMat, 0.015, 1, 1.2);
      frame.position.set(0, 0.88 - idx * 0.34, mz); frame.rotation.x = 0.24; bodyPivot.add(frame);
    });
    // Twin windshield wipers on front armored glass
    [-0.22, 0.22].forEach(wx => {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.36, 0.025), darkSteelMat);
      wiper.position.set(wx, 0.56, 2.94); wiper.rotation.set(0.34, 0, -0.22); bodyPivot.add(wiper);
    });

    // 3. Dual-Axis TADS/PNVS Nose Sensor Turret + Gimbaled Recoiling M230 30mm Chain Gun
    const tadsBase = makeBeveledBox(0.84, 0.54, 0.74, darkSteelMat, 0.055, 2, 1.6);
    tadsBase.position.set(0, -0.18, 3.88); bodyPivot.add(tadsBase);
    const tadsFLIR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), enemyOpticMat);
    tadsFLIR.position.set(-0.22, -0.18, 4.24); bodyPivot.add(tadsFLIR);
    const tadsDay = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.18, 12), gunMetalMat);
    tadsDay.rotation.x = Math.PI / 2; tadsDay.position.set(0.22, -0.18, 4.22); bodyPivot.add(tadsDay);
    const pnvs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 12), darkSteelMat);
    pnvs.position.set(0, 0.22, 3.86); bodyPivot.add(pnvs);

    chinGunGrp = new THREE.Group();
    chinGunGrp.position.set(0, -0.78, 1.72);
    const gunMount = makeBeveledBox(0.36, 0.32, 0.68, darkSteelMat, 0.03, 2, 1.4);
    chinGunGrp.add(gunMount);
    barrelRecoilGrp = new THREE.Group();
    const chinGun = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 1.92, 10), gunMetalMat);
    chinGun.rotation.x = Math.PI / 2; chinGun.position.set(0, -0.04, 1.05); chinGun.castShadow = true; barrelRecoilGrp.add(chinGun);
    const chinBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.18, 10), darkSteelMat);
    chinBrake.rotation.x = Math.PI / 2; chinBrake.position.set(0, -0.04, 2.04); barrelRecoilGrp.add(chinBrake);
    muzzleFlash = makeEnemyMuzzleFlash(0.85, 0xffd26a);
    muzzleFlash.position.set(0, -0.04, 2.16); barrelRecoilGrp.add(muzzleFlash);
    chinGunGrp.add(barrelRecoilGrp);
    bodyPivot.add(chinGunGrp);

    // 4. Twin Turboshaft Engine Nacelles + Particle Separator Cones + IR Exhaust Louvers + Stub Wings + 19-Tube Hydra + Hellfires
    [-0.94, 0.94].forEach(ex => {
      const s = Math.sign(ex);
      const nac = makeBeveledBox(0.72, 0.76, 3.15, enemyHeliMat, 0.08, 2, 2.2);
      nac.position.set(ex, 0.62, -0.45); bodyPivot.add(nac);
      const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.42, 14), darkSteelMat);
      intake.rotation.x = Math.PI / 2; intake.position.set(ex, 0.64, 1.15); bodyPivot.add(intake);
      const intakeCone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 12), gunMetalMat);
      intakeCone.rotation.x = Math.PI / 2; intakeCone.position.set(ex, 0.64, 1.42); bodyPivot.add(intakeCone);
      const exhaust = makeBeveledBox(0.52, 0.36, 0.72, darkSteelMat, 0.035, 2, 1.6);
      exhaust.position.set(ex + s * 0.08, 0.62, -2.08); bodyPivot.add(exhaust);
      for (let lv = 0; lv < 3; lv++) {
        const louv = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.12), enemyBoreMat);
        louv.position.set(ex + s * 0.34, 0.62, -1.88 - lv * 0.20); bodyPivot.add(louv);
      }
      const hSt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 1.45), enemyStripeMat);
      hSt.position.set(ex + s * 0.37, 0.64, -0.35); bodyPivot.add(hSt);
    });

    [-1, 1].forEach(s => {
      const wing = makeBeveledBox(2.38, 0.20, 1.12, enemyHeliMat, 0.035, 2, 2.0);
      wing.position.set(s * 1.58, -0.04, 0.15); wing.rotation.z = -s * 0.14; bodyPivot.add(wing);
      const tipPod = makeBeveledBox(0.24, 0.28, 1.32, darkSteelMat, 0.03, 2, 1.4);
      tipPod.position.set(s * 2.82, -0.18, 0.15); bodyPivot.add(tipPod);
      // Port (red) / Starboard (green) aviation nav lights
      const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), s > 0 ? enemyTailLightMat : enemyGreenNavMat);
      navLight.position.set(s * 2.94, -0.16, 0.72); bodyPivot.add(navLight);

      const pylon1 = makeBeveledBox(0.14, 0.32, 0.72, darkSteelMat, 0.02, 1, 1.4);
      pylon1.position.set(s * 1.38, -0.24, 0.20); bodyPivot.add(pylon1);
      const rPod = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.62, 16), darkSteelMat);
      rPod.rotation.x = Math.PI / 2; rPod.position.set(s * 1.38, -0.50, 0.22); rPod.castShadow = true; bodyPivot.add(rPod);
      const rFace = new THREE.Mesh(new THREE.CircleGeometry(0.25, 16), hydraFaceMat);
      rFace.position.set(s * 1.38, -0.50, 1.04); bodyPivot.add(rFace);

      const rack = makeBeveledBox(0.60, 0.16, 0.82, darkSteelMat, 0.025, 2, 1.4);
      rack.position.set(s * 2.30, -0.46, 0.15); bodyPivot.add(rack);
      [[-0.18, -0.14], [0.18, -0.14], [-0.18, -0.38], [0.18, -0.38]].forEach(([mx, my]) => {
        const msl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.56, 8), gunMetalMat);
        msl.rotation.x = Math.PI / 2; msl.position.set(s * 2.30 + mx, -0.46 + my, 0.25); bodyPivot.add(msl);
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), enemyCanopyMat);
        nose.position.set(s * 2.30 + mx, -0.46 + my, 1.03); bodyPivot.add(nose);
        const finH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.26), darkSteelMat);
        finH.position.set(s * 2.30 + mx, -0.46 + my, -0.38); bodyPivot.add(finH);
      });
      bodyPivot.add(makeStrut(new THREE.Vector3(s * 0.62, -0.45, 0.85), new THREE.Vector3(s * 1.05, -1.14, 1.08), 0.065, hydraulicMat));
      const lw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.20, 12), enemyTireMat);
      lw.rotation.z = Math.PI / 2; lw.position.set(s * 1.08, -1.16, 1.08); bodyPivot.add(lw);
    });

    // 5. Tail Stabilizer + Strobe Beacon + Detailed Rotor Hub with Pitch Links & Tip Warning Stripes + Longbow Radar
    const hStab = makeBeveledBox(2.55, 0.13, 0.72, enemyHeliMat, 0.025, 2, 2.0);
    hStab.position.set(0, 0.36, -5.65); bodyPivot.add(hStab);
    const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.10, 10), enemyRubberMat);
    tailWheel.rotation.z = Math.PI / 2; tailWheel.position.set(0, -0.18, -5.95); bodyPivot.add(tailWheel);
    navStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    navStrobe.position.set(0, 2.02, -5.85); bodyPivot.add(navStrobe);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 0.88, 14), darkSteelMat);
    mast.position.set(0, 1.48, 0.05); bodyPivot.add(mast);
    const swash = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), hydraulicMat);
    swash.position.set(0, 1.62, 0.05); bodyPivot.add(swash);

    mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.76, 0.05);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.20, 16), darkSteelMat);
    mainRotor.add(hub);
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2;
      const sx = Math.sin(ang), cz = Math.cos(ang);
      // Pitch control link + elastomeric blade root cuff
      mainRotor.add(makeStrut(new THREE.Vector3(sx * 0.34, -0.14, cz * 0.34), new THREE.Vector3(sx * 0.48, 0.0, cz * 0.48), 0.025, hydraulicMat));
      const cuff = makeBeveledBox(0.22, 0.12, 0.56, gunMetalMat, 0.015, 1, 1.4);
      cuff.rotation.y = ang; cuff.position.set(sx * 0.56, 0, cz * 0.56); mainRotor.add(cuff);
      const blade = makeBeveledBox(0.32, 0.05, 5.55, darkSteelMat, 0.012, 1, 2.4);
      blade.rotation.y = ang; blade.position.set(sx * 2.82, 0, cz * 2.82); mainRotor.add(blade);
      const tipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.058, 0.32), enemyWarnYellowMat);
      tipStripe.rotation.y = ang; tipStripe.position.set(sx * 5.25, 0, cz * 5.25); mainRotor.add(tipStripe);
    }
    const blurDisk = new THREE.Mesh(new THREE.CircleGeometry(5.65, 32), enemyRotorBlurMat);
    blurDisk.rotation.x = -Math.PI / 2; blurDisk.userData.isBlurDisk = true;
    mainRotor.add(blurDisk);
    bodyPivot.add(mainRotor);

    const lbStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 12), darkSteelMat);
    lbStem.position.set(0, 2.02, 0.05); bodyPivot.add(lbStem);
    const lbDome = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.38, 22), enemyHeliMat);
    lbDome.position.set(0, 2.28, 0.05); lbDome.castShadow = true; bodyPivot.add(lbDome);
    const lbBand = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.035, 8, 22), darkSteelMat);
    lbBand.rotation.x = Math.PI / 2; lbBand.position.set(0, 2.28, 0.05); bodyPivot.add(lbBand);
    const lbCap = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.66, 0.15, 22), darkSteelMat);
    lbCap.position.set(0, 2.54, 0.05); bodyPivot.add(lbCap);

    tailRotor = new THREE.Group();
    tailRotor.position.set(-0.44, 1.54, -5.85);
    const tHub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 10), hydraulicMat);
    tHub.rotation.z = Math.PI / 2; tailRotor.add(tHub);
    [0, 0.92, Math.PI, Math.PI + 0.92].forEach(ang => {
      const tb = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.15, 1.22), darkSteelMat);
      tb.rotation.x = ang; tb.position.set(0, Math.sin(ang) * 0.58, Math.cos(ang) * 0.58);
      tailRotor.add(tb);
      const tt = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.155, 0.16), enemyWarnYellowMat);
      tt.rotation.x = ang; tt.position.set(0, Math.sin(ang) * 1.12, Math.cos(ang) * 1.12);
      tailRotor.add(tt);
    });
    bodyPivot.add(tailRotor);
  }

  const { hpGroup, fill, fillMat } = healthBar(root, hpY, barW);
  return {
    root, bodyPivot, hpGroup, fill, fillMat, maxHp, radius, aimY, barW,
    turretGrp, wheels, mainRotor, tailRotor,
    barrelRecoilGrp, muzzleFlash, muzzleLight, mgGrp, mgFlash, coaxFlash,
    chinGunGrp, trackShoeMesh, navStrobe
  };
}

export function addEnemyInstance({ kind, x, y, z, rotY = 0, stationary = false, orbitAng = 0, orbitDist = 50, orbitSpd = 0, anchorX = 0, anchorZ = 0, spec }) {
  const m = late.takeUnit ? late.takeUnit(kind) : createEnemyMesh(kind, 0, spec); // 지도는 로딩 때 만들어 둔 유닛을 꺼내 쓴다
  const groundY = kind === 'air' ? y : sampleTerrainHeight(x, z);
  m.root.position.set(x, groundY, z);
  m.root.rotation.y = rotY;
  enemyGroup.add(m.root);
  const crushLevel = kind === 'light' ? 1 : (kind === 'heavy' ? 2 : 99);
  enemies.push({
    id: late.enemySeq++, kind, alive: true, crushLevel, stationary,
    hp: m.maxHp, maxHp: m.maxHp, radius: m.radius, aimY: m.aimY, barW: m.barW,
    root: m.root, bodyPivot: m.bodyPivot, hpGroup: m.hpGroup, fill: m.fill, fillMat: m.fillMat,
    turretGrp: m.turretGrp, wheels: m.wheels, mainRotor: m.mainRotor, tailRotor: m.tailRotor,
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
  });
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
