import * as THREE from '../compat/three.js';
import { fitted } from '../../../game-map/src/pictures/fitted.js';
import { sizes } from '../../../game-map/src/world-real/picture-size.js';
import { late } from '../late.js';
import { scene } from '../scene.js';
import { boundTrack } from './track-bound.js';
import { appliqueMat, armorMat, darkSteelMat, glowAmberMat, glowRedMat, gunMetalMat, hydraulicMat, makeBeveledBox, makePlanExtruded, makeSideExtruded, makeStrut, normalizeWorldUVs, trackBandMatL, trackBandMatR, treadMat, trussMat } from './materials.js';


// ============================================================
// 5. HT-03 MK.II — ASYMMETRIC SCULPTED TRACKS & HIGH-DETAIL TURRET
// ============================================================
export const tankRoot = new THREE.Group();
scene.add(tankRoot);

export const chassisPivot = new THREE.Group();
tankRoot.add(chassisPivot);

// --- A. OVERLAPPING STAGGERED QUAD TRACK PODS (Narrow Front Inner Pair + Wide Rear Outer Pair Overlapping Front Tail) ---
// Front 2 pods sit NARROWER and protrude forward under the nose; Rear 2 pods sit WIDER outboard and reach forward
// to flank & partially cover the rear 2.0m section of the front pods with heavy armored overlap fenders!
export const TRACK_PITCH = 0.42;
export const trackShoeInstances = [];
export const wheelMeshes = [];

// Smoothly fillet polygon corners so continuous track bands & 3D shoes wrap around sprockets/idlers cleanly
export function buildFilletedLoop(rawPts, cornerRad = 0.30, cornerSegs = 4) {
  const n = rawPts.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const prev = rawPts[(i - 1 + n) % n];
    const curr = rawPts[i];
    const next = rawPts[(i + 1) % n];
    const v1z = prev[0] - curr[0], v1y = prev[1] - curr[1];
    const v2z = next[0] - curr[0], v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1z, v1y), l2 = Math.hypot(v2z, v2y);
    const r = Math.min(cornerRad, l1 * 0.30, l2 * 0.30);
    const pA = [curr[0] + (v1z / l1) * r, curr[1] + (v1y / l1) * r];
    const pB = [curr[0] + (v2z / l2) * r, curr[1] + (v2y / l2) * r];
    for (let k = 0; k <= cornerSegs; k++) {
      const t = k / cornerSegs, mt = 1 - t;
      const z = mt * mt * pA[0] + 2 * mt * t * curr[0] + t * t * pB[0];
      const y = mt * mt * pA[1] + 2 * mt * t * curr[1] + t * t * pB[1];
      dense.push([z, y]);
    }
  }
  const segs = [];
  let totalLen = 0;
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i], b = dense[(i + 1) % dense.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-4) continue;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    segs.push({ a, b, len, ang, start: totalLen });
    totalLen += len;
  }
  return { dense, segs, totalLen };
}

// Closed continuous steel track band geometry (outer + inner + both sidewalls) with arc-length UVs
export function buildContinuousTrackBandGeo(densePts, widthX, thickness = 0.095, pitch = TRACK_PITCH) {
  const n = densePts.length;
  const sArr = [0];
  for (let i = 0; i < n; i++) {
    const a = densePts[i], b = densePts[(i + 1) % n];
    sArr.push(sArr[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  // Outward normal at each vertex (CCW loop in Z-Y plane -> outward = (ty, -tz))
  const norms = [];
  for (let i = 0; i < n; i++) {
    const prev = densePts[(i - 1 + n) % n];
    const next = densePts[(i + 1) % n];
    const tz = next[0] - prev[0], ty = next[1] - prev[1];
    const tl = Math.hypot(tz, ty) || 1;
    norms.push([ty / tl, -tz / tl]);
  }
  const hw = widthX * 0.5;
  const outOff = thickness * 0.48;
  const inOff = -thickness * 0.52;
  const pos = [], uv = [], idx = [];
  const addQuadStrip = (getA, getB, u0, u1) => {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const k = i % n;
      const p = densePts[k], nm = norms[k];
      const v = sArr[i] / pitch;
      const a = getA(p, nm), b = getB(p, nm);
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      uv.push(u0, v, u1, v);
    }
    for (let i = 0; i < n; i++) {
      const o = base + i * 2;
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  };
  // Outer face, inner face, +X sidewall, -X sidewall (wound outward)
  addQuadStrip((p, nm) => [-hw, p[1] + nm[1] * outOff, p[0] + nm[0] * outOff], (p, nm) => [ hw, p[1] + nm[1] * outOff, p[0] + nm[0] * outOff], 0, 1);
  addQuadStrip((p, nm) => [ hw, p[1] + nm[1] * inOff,  p[0] + nm[0] * inOff ], (p, nm) => [-hw, p[1] + nm[1] * inOff,  p[0] + nm[0] * inOff ], 0, 1);
  addQuadStrip((p, nm) => [ hw, p[1] + nm[1] * outOff, p[0] + nm[0] * outOff], (p, nm) => [ hw, p[1] + nm[1] * inOff,  p[0] + nm[0] * inOff ], 0, 0.2);
  addQuadStrip((p, nm) => [-hw, p[1] + nm[1] * inOff,  p[0] + nm[0] * inOff ], (p, nm) => [-hw, p[1] + nm[1] * outOff, p[0] + nm[0] * outOff], 0, 0.2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted 3D track shoe (unit X-width = 1.0, scaled per belt; local -Y = outward grouser teeth)
export function makeTrackShoeGeo() {
  const sh = new THREE.Shape();
  sh.moveTo(-0.185,  0.025);
  sh.lineTo( 0.185,  0.025);
  sh.lineTo( 0.165, -0.055);
  sh.lineTo( 0.125, -0.125);
  sh.lineTo( 0.065, -0.125);
  sh.lineTo( 0.045, -0.055);
  sh.lineTo(-0.045, -0.055);
  sh.lineTo(-0.065, -0.125);
  sh.lineTo(-0.125, -0.125);
  sh.lineTo(-0.165, -0.055);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: 0.94, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 1
  });
  geo.translate(0, 0, -0.47);
  geo.rotateY(-Math.PI / 2);
  normalizeWorldUVs(geo, 1.4);
  return geo;
}

function buildAsymmetricTrackPod({ px, pz, isFront, sideSign }) {
  const pod = new THREE.Group();
  pod.position.set(px, 0, pz);

  // Front inner pod: compact narrow assault wedge protruding far forward (+z)
  // Rear outer pod: massive tall heavy outrigger track reaching forward to overlap the front pod's rear flank
  const prof = isFront
    ? [[-2.85, 0.36], [3.45, 0.36], [4.05, 1.05], [2.55, 1.68], [-0.35, 2.32], [-2.75, 2.26], [-3.25, 1.38]]
    : [[-4.65, 0.38], [3.85, 0.38], [4.55, 1.48], [3.35, 2.72], [0.25, 2.95], [-3.45, 2.15], [-5.15, 1.15]];

  const outerX = isFront ? 0.96 : 1.18;
  const innerX = isFront ? 0.88 : 1.06;
  const beltOffset = isFront ? 0.48 : 0.64;
  const cleatW = isFront ? 0.78 : 0.94;
  const wheelW = isFront ? 2.18 : 2.72;
  const spineLen = isFront ? 5.1 : 7.6;

  // 1. Twin separated inner/outer side-frame plates (leaves hollow center gap for exposed X-truss!)
  const outerFrame = makeSideExtruded(prof, isFront ? 0.30 : 0.40, armorMat, 0.05);
  outerFrame.position.x = sideSign * outerX;
  pod.add(outerFrame);

  const innerFrame = makeSideExtruded(prof, isFront ? 0.26 : 0.34, darkSteelMat, 0.04);
  innerFrame.position.x = -sideSign * innerX;
  pod.add(innerFrame);

  // Central structural spine between the twin belts
  const spine = new THREE.Mesh(new THREE.BoxGeometry(isFront ? 0.42 : 0.56, isFront ? 1.05 : 1.35, spineLen), darkSteelMat);
  spine.position.set(0, isFront ? 1.18 : 1.38, 0); spine.castShadow = true; pod.add(spine);

  // 2. Exposed Industrial X-Truss Bracing on inner & outer faces
  const trussX = -sideSign * (innerX + 0.16);
  const zNodes = isFront ? [-2.3, -0.75, 0.85, 2.4] : [-3.8, -1.5, 0.8, 3.1];
  for (let i = 0; i < zNodes.length - 1; i++) {
    const z0 = zNodes[i], z1 = zNodes[i + 1];
    const yBot = 0.52;
    const yTop0 = isFront ? (2.02 - i * 0.22) : (1.85 + (i === 1 ? 0.65 : i === 2 ? 0.55 : 0.05));
    const yTop1 = isFront ? (2.02 - (i + 1) * 0.22) : (1.85 + (i === 0 ? 0.65 : i === 1 ? 0.55 : 0.15));
    pod.add(makeStrut(new THREE.Vector3(trussX, yBot, z0), new THREE.Vector3(trussX, yTop1, z1), 0.075, trussMat));
    pod.add(makeStrut(new THREE.Vector3(trussX, yTop0, z0), new THREE.Vector3(trussX, yBot, z1), 0.075, trussMat));
  }

  // 3. Oversized Heavy Reduction-Gear Drum & Armored Bolted Housing on exterior face
  const gearZ = isFront ? -1.35 : 2.15;
  const gearR = isFront ? 0.72 : 1.04;
  const gearDrum = new THREE.Mesh(new THREE.CylinderGeometry(gearR, gearR + 0.1, 0.52, 16), appliqueMat);
  gearDrum.rotation.z = Math.PI / 2;
  gearDrum.position.set(sideSign * (outerX + 0.32), isFront ? 1.48 : 1.78, gearZ);
  gearDrum.castShadow = true; pod.add(gearDrum);

  const gearCap = new THREE.Mesh(new THREE.CylinderGeometry(gearR * 0.56, gearR * 0.64, 0.28, 12), darkSteelMat);
  gearCap.rotation.z = Math.PI / 2;
  gearCap.position.set(sideSign * (outerX + 0.60), isFront ? 1.48 : 1.78, gearZ);
  pod.add(gearCap); wheelMeshes.push({ mesh: gearCap, side: sideSign, radius: gearR * 0.6 });

  // Heavy sloped armored skirt shield + Rear-Pod Forward Overlap Cowling covering front-track tail
  const skirtProf = isFront
    ? [[-2.7, 1.32], [1.4, 1.32], [0.5, 2.42], [-2.6, 2.36]]
    : [[-2.4, 1.45], [4.15, 1.45], [3.45, 2.86], [0.2, 3.08], [-2.8, 2.42]];
  const skirt = makeSideExtruded(skirtProf, 0.26, appliqueMat, 0.05);
  skirt.position.x = sideSign * (outerX + 0.28);
  pod.add(skirt);

  if (!isFront) {
    // Sloped beveled overlap fender hood on rear outer pod shielding the front-inner pod's rear flank
    const hood = makeBeveledBox(2.55, 0.28, 3.45, armorMat, 0.06, 2, 3.2);
    hood.position.set(-sideSign * 0.12, 2.98, 2.05);
    hood.rotation.x = 0.14;
    pod.add(hood);
  }

  // 4. Visible Hydraulic Suspension Pistons & Bogie Road Wheels
  const hydZ = isFront ? 1.65 : -2.25;
  pod.add(makeStrut(new THREE.Vector3(sideSign * (outerX + 0.18), 0.72, hydZ), new THREE.Vector3(sideSign * (outerX - 0.18), isFront ? 2.15 : 2.55, hydZ - (isFront ? 0.55 : -0.75)), 0.11, hydraulicMat));

  const wzStart = isFront ? -2.4 : -4.0;
  const wzEnd = isFront ? 2.6 : 3.2;
  for (let wz = wzStart; wz <= wzEnd; wz += 1.0) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, wheelW, 10), darkSteelMat);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(0, 0.52, wz);
    pod.add(wheel); wheelMeshes.push({ mesh: wheel, side: sideSign, radius: 0.42 });
  }
  // Nose idler wheel
  const noseZ = isFront ? 3.45 : -4.45;
  const idler = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, wheelW - 0.04, 12), darkSteelMat);
  idler.rotation.z = Math.PI / 2; idler.position.set(0, isFront ? 0.94 : 1.05, noseZ);
  pod.add(idler); wheelMeshes.push({ mesh: idler, side: sideSign, radius: 0.46 });

  // 5. Continuous Filleted Steel Track Bands + Instanced 3D Track Shoes (zero gaps, 1 draw call for all shoes!)
  const loopPts = prof.map(([z, y]) => [z * 1.03, y > 0.5 ? y + 0.08 : 0.15]);
  const { dense, segs, totalLen } = buildFilletedLoop(loopPts, isFront ? 0.28 : 0.36, 4);
  const bandGeo = buildContinuousTrackBandGeo(dense, cleatW * 0.96, 0.095, TRACK_PITCH);
  const bandMat = sideSign > 0 ? trackBandMatL : trackBandMatR;
  const shoeCount = Math.max(24, Math.round(totalLen / TRACK_PITCH));

  [-beltOffset, beltOffset].forEach(bx => {
    const bandMesh = new THREE.Mesh(bandGeo, bandMat);
    bandMesh.position.x = bx;
    bandMesh.castShadow = true;
    bandMesh.receiveShadow = true;
    pod.add(bandMesh);

    for (let i = 0; i < shoeCount; i++) {
      trackShoeInstances.push({
        px: px + bx, pz, widthX: cleatW,
        phase: i / shoeCount, segs, totalLen, side: sideSign
      });
    }
  });

  return pod;
}

// Overlapping staggered stance:
// Front 2 pods narrower & pushed forward (x = ±2.55, z = +4.15 -> world z [+0.90 .. +8.20])
// Rear 2 pods wider outboard & overlapping the front pods' rear 2m flank (x = ±5.05, z = -1.65 -> world z [-6.80 .. +2.90])
chassisPivot.add(buildAsymmetricTrackPod({ px: -2.55, pz:  4.15, isFront: true,  sideSign: -1 }));
chassisPivot.add(buildAsymmetricTrackPod({ px:  2.55, pz:  4.15, isFront: true,  sideSign:  1 }));
chassisPivot.add(buildAsymmetricTrackPod({ px: -5.05, pz: -1.65, isFront: false, sideSign: -1 }));
chassisPivot.add(buildAsymmetricTrackPod({ px:  5.05, pz: -1.65, isFront: false, sideSign:  1 }));

// Single InstancedMesh rendering all sculpted 3D track shoes across all 4 pods (8 belts) in 1 draw call
export const trackShoeMesh = new THREE.InstancedMesh(makeTrackShoeGeo(), treadMat, trackShoeInstances.length);
trackShoeMesh.castShadow = true;
trackShoeMesh.receiveShadow = true;
// 띠마다 첫 판만 읽어도 고리와 자리를 모두 안다.
boundTrack(trackShoeMesh, trackShoeInstances.filter(({ phase }) => !phase).map(({ px, pz, widthX, segs }) => ({ x: px, z: pz, width: widthX, path: segs.map(({ a }) => a) })));
chassisPivot.add(trackShoeMesh);
export const shoeDummy = new THREE.Object3D();

// Exposed Undercarriage Swing-Arms & Heavy Truss Suspension Cradle connecting inner-front & outer-rear pods
const frontAxle = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.68, 1.35), darkSteelMat);
frontAxle.position.set(0, 1.82, 4.15); frontAxle.castShadow = true; chassisPivot.add(frontAxle);
[-3.75, 0.65].forEach(zPos => {
  const beam = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.78, 1.32), darkSteelMat);
  beam.position.set(0, 1.98, zPos); beam.castShadow = true; chassisPivot.add(beam);
  [-1, 1].forEach(s => {
    chassisPivot.add(makeStrut(new THREE.Vector3(s * 4.45, 2.02, zPos), new THREE.Vector3(s * 1.8, 2.95, zPos * 0.65), 0.18, trussMat));
  });
});

// --- B. SCULPTED MULTI-FACETED HULL CHASSIS ---
// Lower armored tub sits cleanly above the narrow front inner track pods (y >= 2.44)
const hullProfile = [[-6.8, 2.44], [6.2, 2.44], [7.65, 3.02], [6.4, 3.72], [-5.9, 3.74], [-7.15, 3.08]];
const mainHull = makeSideExtruded(hullProfile, 6.8, armorMat, 0.12, 3.4);
chassisPivot.add(mainHull);

// Front recessed chin bumper + heavy tow shackles + twin glowing red optics
const frontRam = makeBeveledBox(3.8, 0.78, 1.35, darkSteelMat, 0.08, 2, 2.8);
frontRam.position.set(0, 2.68, 7.15); chassisPivot.add(frontRam);
[-1.45, 1.45].forEach(lx => {
  const housing = makeBeveledBox(0.92, 0.42, 0.52, darkSteelMat, 0.05, 2, 2.0);
  housing.position.set(lx, 3.08, 7.52); chassisPivot.add(housing);
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.1), glowRedMat);
  lens.position.set(lx, 3.08, 7.78); chassisPivot.add(lens);
  // Tow hook
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 14), trussMat);
  hook.position.set(lx * 0.75, 2.46, 7.82); chassisPivot.add(hook);
});

// Asymmetric Hull Outrigger Sponsons bridging hull flanks onto wide outer rear track pods
const leftSponson = makeBeveledBox(2.15, 0.92, 6.4, appliqueMat, 0.09, 2, 3.2);
leftSponson.position.set(-4.35, 3.38, -1.65); chassisPivot.add(leftSponson);
// Cylindrical external auxiliary fuel tanks with strap bands on left rear hull
[-1.8, -3.7].forEach(fz => {
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.55, 14), darkSteelMat);
  drum.rotation.x = Math.PI / 2; drum.position.set(-4.85, 3.92, fz); drum.castShadow = true;
  chassisPivot.add(drum);
  [-0.45, 0.45].forEach(bz => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 14), trussMat);
    band.rotation.x = Math.PI / 2; band.position.set(-4.85, 3.92, fz + bz);
    chassisPivot.add(band);
  });
});

const rightSponson = makeBeveledBox(2.15, 0.92, 6.2, appliqueMat, 0.09, 2, 3.2);
rightSponson.position.set(4.35, 3.38, -1.45); chassisPivot.add(rightSponson);
// Angled armored cooling louvers on right sponson
for (let i = 0; i < 6; i++) {
  const fin = makeBeveledBox(0.48, 0.12, 0.45, darkSteelMat, 0.025, 1, 2.0);
  fin.position.set(5.45, 3.42, -3.1 + i * 0.68); fin.rotation.z = 0.35;
  chassisPivot.add(fin);
}

// Rear raised engine deck with twin angled exhaust stacks + amber heat vents
const engineDeck = makeBeveledBox(6.2, 0.85, 3.6, appliqueMat, 0.10, 3, 3.2);
engineDeck.position.set(0, 3.92, -5.0); chassisPivot.add(engineDeck);
[-2.15, -1.05, 1.05, 2.15].forEach((ex, i) => {
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 1.65 + (i % 2) * 0.3, 12), darkSteelMat);
  stack.position.set(ex, 4.68, -6.55); stack.rotation.x = -0.28; stack.castShadow = true;
  chassisPivot.add(stack);
});
[-1.6, 1.6].forEach(gx => {
  const vent = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 1.25), glowAmberMat);
  vent.position.set(gx, 4.36, -4.85); chassisPivot.add(vent);
});

// --- C. HIGH-DETAIL ASYMMETRIC SCULPTED TURRET (Yaw Pivot) ---
export const turretYaw = new THREE.Group();
turretYaw.position.set(0, 3.72, 0.55);
chassisPivot.add(turretYaw);

// Armored turret collar ring with smooth cast flange
const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(3.75, 4.08, 0.62, 28), darkSteelMat);
turretRing.position.y = 0.24; turretYaw.add(turretRing);

// Sculpted multi-angle main turret hull (chamfered cast armor, stepped roof, deep overhang)
const turretSideProf = [[-4.2, 0.52], [3.65, 0.52], [4.15, 1.38], [2.85, 2.48], [-1.9, 2.62], [-4.55, 2.38], [-4.85, 1.28]];
const turretMain = makeSideExtruded(turretSideProf, 5.4, armorMat, 0.13, 3.4);
turretYaw.add(turretMain);

// Stepped beveled upper roof armor deck plate + longitudinal weld ribs & grab rails
const roofPlate = makeBeveledBox(4.6, 0.34, 5.2, appliqueMat, 0.09, 3, 3.2);
roofPlate.position.set(0, 2.66, -0.35); turretYaw.add(roofPlate);
[-2.05, 2.05].forEach(rx => {
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.6, 10), trussMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.set(rx, 2.86, -0.55);
  turretYaw.add(rail);
});

// Heavy Layered Sloped Side Cheeks + Beveled Cast-Armor Appliqué Slabs (3 stepped plates per side!)
[-1, 1].forEach(side => {
  const cheek = makeBeveledBox(1.05, 1.72, 4.9, armorMat, 0.11, 3, 3.2);
  cheek.position.set(side * 3.18, 1.52, 0.35);
  cheek.rotation.y = -side * 0.16;
  cheek.rotation.z = side * 0.22;
  turretYaw.add(cheek);

  // 3 distinct staggered beveled reactive/applique armor blocks bolted onto each cheek
  for (let k = 0; k < 3; k++) {
    const slab = makeBeveledBox(0.36, 1.15 - k * 0.08, 1.28, appliqueMat, 0.055, 2, 2.6);
    slab.position.set(side * (3.72 - k * 0.12), 1.56, 1.85 - k * 1.52);
    slab.rotation.y = -side * 0.18;
    slab.rotation.z = side * 0.22;
    turretYaw.add(slab);
  }
});

// Massive Hammerhead Overhanging Rear Counterweight Bustle (sculpted chamfered-trapezoid planform!)
const bustlePlan = [
  [-3.85, -1.60], [3.85, -1.60], [4.48, -1.05], [4.48, 1.20],
  [3.95, 1.58], [-3.95, 1.58], [-4.48, 1.20], [-4.48, -1.05]
];
const bustleCore = makePlanExtruded(bustlePlan, 1.88, armorMat, 0.12, 3.4);
bustleCore.position.set(0, 1.92, -4.45);
turretYaw.add(bustleCore);

// Upper stepped chamfered bustle cap & rear cooling fins
const bustleCapPlan = [
  [-3.45, -1.20], [3.45, -1.20], [3.85, -0.78], [3.85, 0.92],
  [3.40, 1.22], [-3.40, 1.22], [-3.85, 0.92], [-3.85, -0.78]
];
const bustleCap = makePlanExtruded(bustleCapPlan, 0.36, appliqueMat, 0.08, 3.2);
bustleCap.position.set(0, 2.92, -4.45);
turretYaw.add(bustleCap);
for (let rx = -2.6; rx <= 2.6; rx += 0.65) {
  // Leave center rear bustle wall clear for armored shell-casing ejection hatch
  if (Math.abs(rx) < 1.25) continue;
  const fin = makeBeveledBox(0.18, 1.15, 0.35, darkSteelMat, 0.03, 2, 2.0);
  fin.position.set(rx, 1.92, -6.08); turretYaw.add(fin);
}

// REAR BUSTLE ARMORED SHELL-CASING EJECTION PORT & HINGED HATCH DOOR
const ejectionPort = new THREE.Group();
ejectionPort.position.set(0, 2.08, -6.03);
// Outer heavy beveled armored port bezel (top, bottom, left, right rails)
const portTop = makeBeveledBox(2.42, 0.16, 0.26, darkSteelMat, 0.03, 2, 2.2);
portTop.position.set(0, 0.48, -0.06); ejectionPort.add(portTop);
const portBot = makeBeveledBox(2.42, 0.16, 0.32, darkSteelMat, 0.03, 2, 2.2);
portBot.position.set(0, -0.48, -0.09); ejectionPort.add(portBot);
[-1.13, 1.13].forEach(sx => {
  const sideRail = makeBeveledBox(0.16, 1.08, 0.26, darkSteelMat, 0.03, 2, 2.2);
  sideRail.position.set(sx, 0, -0.06); ejectionPort.add(sideRail);
});
// Dark recessed interior chute cavity + faint amber warning strip inside
const chuteCavity = new THREE.Mesh(
  new THREE.BoxGeometry(2.10, 0.80, 0.12),
  new THREE.MeshBasicMaterial({ color: 0x090a0c })
);
chuteCavity.position.set(0, 0, -0.03); ejectionPort.add(chuteCavity);
const chuteGlow = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.04), glowAmberMat);
chuteGlow.position.set(0, 0.34, -0.08); ejectionPort.add(chuteGlow);
// Upper hinge knuckles
[-0.78, 0.0, 0.78].forEach(hx => {
  const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 12), hydraulicMat);
  knuckle.rotation.z = Math.PI / 2;
  knuckle.position.set(hx, 0.44, -0.18);
  ejectionPort.add(knuckle);
});
// Top-hinged beveled armored hatch door pivot (rotates +X outward/upward when ejecting)
export const ejectionHatchPivot = new THREE.Group();
ejectionHatchPivot.position.set(0, 0.44, -0.18);
const hatchDoor = makeBeveledBox(2.14, 0.84, 0.14, appliqueMat, 0.03, 2, 2.6);
hatchDoor.position.set(0, -0.42, -0.04);
ejectionHatchPivot.add(hatchDoor);
// External reinforcement ribs & handle bar on the hatch door
const hatchRib = makeBeveledBox(1.76, 0.14, 0.08, darkSteelMat, 0.02, 2, 2.0);
hatchRib.position.set(0, -0.42, -0.13); ejectionHatchPivot.add(hatchRib);
const hatchLip = makeBeveledBox(2.16, 0.09, 0.10, armorMat, 0.02, 2, 2.2);
hatchLip.position.set(0, -0.78, -0.11); ejectionHatchPivot.add(hatchLip);
ejectionPort.add(ejectionHatchPivot);
turretYaw.add(ejectionPort);
let hatchOpenTimer = 0, hatchWasOpen = false, hatchAngle = 0;
Object.defineProperty(late, 'hatchOpenTimer', { get: () => hatchOpenTimer, set: v => { hatchOpenTimer = v; }, enumerable: true });
Object.defineProperty(late, 'hatchWasOpen', { get: () => hatchWasOpen, set: v => { hatchWasOpen = v; }, enumerable: true });
Object.defineProperty(late, 'hatchAngle', { get: () => hatchAngle, set: v => { hatchAngle = v; }, enumerable: true });

// --- ASYMMETRIC TURRET MODULES (Left vs Right completely distinct!) ---
// LEFT BUSTLE WING: Sculpted chamfered armored ammunition/stowage pod + louver ribs + red marker
const leftWingPod = makeBeveledBox(1.25, 1.48, 2.75, appliqueMat, 0.10, 3, 3.0);
leftWingPod.position.set(-4.85, 1.96, -4.35); turretYaw.add(leftWingPod);
for (let li = 0; li < 4; li++) {
  const lRib = makeBeveledBox(0.10, 0.12, 2.15, darkSteelMat, 0.02, 1, 2.0);
  lRib.position.set(-5.48, 1.56 + li * 0.26, -4.35); turretYaw.add(lRib);
}
const leftLightBezel = makeBeveledBox(0.46, 0.32, 0.14, darkSteelMat, 0.03, 2, 2.0);
leftLightBezel.position.set(-4.85, 2.32, -5.72); turretYaw.add(leftLightBezel);
const leftLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), glowRedMat);
leftLight.position.set(-4.85, 2.32, -5.78); turretYaw.add(leftLight);

// RIGHT BUSTLE WING: Sculpted 4-Cell Armored Missile Launcher Pod (trunnion arm, sloped casing, stepped tubes)
export const rightMissilePod = new THREE.Group();
rightMissilePod.position.set(5.05, 2.04, -4.25);
// Heavy cylindrical elevation trunnion axle + hydraulic actuator linking pod to turret bustle
const podTrunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.65, 16), darkSteelMat);
podTrunnion.rotation.z = Math.PI / 2;
podTrunnion.position.set(-0.78, -0.04, 0.05);
rightMissilePod.add(podTrunnion);
const podActuator = makeStrut(new THREE.Vector3(-0.76, -0.58, 0.72), new THREE.Vector3(-0.62, -0.22, -0.35), 0.09, hydraulicMat);
rightMissilePod.add(podActuator);
// Sloped chamfered armored launcher casing (angled nose brow + tapered rear exhaust cowling)
const podSideProf = [[-1.38, -0.68], [1.22, -0.74], [1.54, -0.18], [1.38, 0.72], [-1.18, 0.78], [-1.52, 0.26]];
const rightPodBody = makeSideExtruded(podSideProf, 1.32, darkSteelMat, 0.09, 2.6);
rightMissilePod.add(rightPodBody);
// Upper armored brow rail + side reinforcement strap bands
const podTopRail = makeBeveledBox(1.16, 0.18, 2.28, appliqueMat, 0.04, 2, 2.6);
podTopRail.position.set(0, 0.84, 0.02); rightMissilePod.add(podTopRail);
[-0.65, 0.55].forEach(bz => {
  const strap = makeBeveledBox(1.48, 1.52, 0.20, armorMat, 0.04, 2, 2.4);
  strap.position.set(0, 0.02, bz); rightMissilePod.add(strap);
});
// 4 stepped launch tubes with flared muzzle collars, dark inner bores & subtle warhead nose cones
const podNoseMat = new THREE.MeshStandardMaterial({ color: 0x7c4832, roughness: 0.42, metalness: 0.55, envMapIntensity: 1.0 });
const podBoreMat = new THREE.MeshBasicMaterial({ color: 0x0a0b0d });
export const podTubeCells = [];
[[-0.31, 0.29], [0.31, 0.29], [-0.31, -0.29], [0.31, -0.29]].forEach(([ox, oy]) => {
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.62, 16), gunMetalMat);
  tube.rotation.x = Math.PI / 2; tube.position.set(ox, oy, 1.44); tube.castShadow = true;
  rightMissilePod.add(tube);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.12, 16), appliqueMat);
  collar.rotation.x = Math.PI / 2; collar.position.set(ox, oy, 1.66);
  rightMissilePod.add(collar);
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 14), podBoreMat);
  bore.rotation.x = Math.PI / 2; bore.position.set(ox, oy, 1.72);
  rightMissilePod.add(bore);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 8), podNoseMat);
  nose.scale.set(1, 1, 1.35); nose.position.set(ox, oy, 1.68);
  rightMissilePod.add(nose);
  // Rear exhaust nozzle ring
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.24, 14), gunMetalMat);
  exhaust.rotation.x = Math.PI / 2; exhaust.position.set(ox, oy, -1.52);
  rightMissilePod.add(exhaust);
  podTubeCells.push({ ox, oy, nose });
});
turretYaw.add(rightMissilePod);

// RIGHT TURRET FLANK (ASYMMETRIC): Sealed Armored EO/IR Casemate + Shtora-Style Circular IR Dazzler
function makeShtoraLensTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  g.addColorStop(0.0,  '#ff6238');
  g.addColorStop(0.24, '#e31810');
  g.addColorStop(0.58, '#8f070a');
  g.addColorStop(0.86, '#380205');
  g.addColorStop(1.0,  '#120102');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  // Concentric Fresnel IR emitter ridges
  for (let r = 18; r <= 114; r += 12) {
    ctx.strokeStyle = r % 24 === 0 ? 'rgba(255, 160, 110, 0.42)' : 'rgba(20, 0, 0, 0.52)';
    ctx.lineWidth = r % 24 === 0 ? 2.2 : 3.0;
    ctx.beginPath(); ctx.arc(128, 128, r, 0, Math.PI * 2); ctx.stroke();
  }
  // Subtle vertical optical diffuser flutes
  ctx.strokeStyle = 'rgba(255, 90, 50, 0.12)'; ctx.lineWidth = 2;
  for (let x = 16; x < 256; x += 14) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(fitted(c, sizes.lens));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
export function makeRedHaloTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0,  'rgba(255, 70, 36, 0.95)');
  g.addColorStop(0.32, 'rgba(220, 22, 16, 0.45)');
  g.addColorStop(0.70, 'rgba(140, 8, 8, 0.12)');
  g.addColorStop(1.0,  'rgba(90, 0, 0, 0.0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(fitted(c, sizes.halo));
}

const obsBay = new THREE.Group();
obsBay.position.set(3.62, 2.08, 1.15);
obsBay.rotation.y = -0.14;
// Main beveled armored casemate housing + overhanging beveled brow hood
const obsCore = makeBeveledBox(1.18, 1.08, 2.25, appliqueMat, 0.08, 3, 2.8);
obsBay.add(obsCore);
const obsRoofHood = makeBeveledBox(1.42, 0.22, 2.56, armorMat, 0.05, 2, 2.8);
obsRoofHood.position.set(0.06, 0.62, 0.06); obsBay.add(obsRoofHood);
const obsLowerChin = makeBeveledBox(1.06, 0.28, 2.05, darkSteelMat, 0.06, 2, 2.6);
obsLowerChin.position.set(-0.04, -0.62, -0.04); obsBay.add(obsLowerChin);

// Side wall: completely sealed riveted armored shutter plate + clamp ribs + guard rails (no cyan glass)
const sideShutter = makeBeveledBox(0.16, 0.64, 1.84, armorMat, 0.035, 2, 2.4);
sideShutter.position.set(0.58, 0.06, -0.04); obsBay.add(sideShutter);
[-0.62, 0.0, 0.62].forEach(mz => {
  const rib = makeBeveledBox(0.10, 0.72, 0.12, darkSteelMat, 0.02, 2, 1.8);
  rib.position.set(0.65, 0.06, mz - 0.04); obsBay.add(rib);
});
[-0.30, 0.36].forEach(ry => {
  const gRail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.72, 8), trussMat);
  gRail.rotation.x = Math.PI / 2; gRail.position.set(0.72, ry, -0.04); obsBay.add(gRail);
});

// Front wall: sealed steel mounting plate (shifted slightly outboard to clear cheek ERA slab)
const frontPlate = makeBeveledBox(0.96, 0.88, 0.14, darkSteelMat, 0.04, 2, 2.2);
frontPlate.position.set(0.12, 0.02, 1.12); obsBay.add(frontPlate);

// Single Heavy Shtora-Style Circular Crimson IR Dazzler Emitter on front face
const shtoraGroup = new THREE.Group();
shtoraGroup.position.set(0.14, 0.02, 1.24);
const shtoraBox = makeBeveledBox(0.84, 0.84, 0.22, appliqueMat, 0.055, 2, 2.2);
shtoraGroup.add(shtoraBox);
const shtoraVisor = makeBeveledBox(0.90, 0.09, 0.44, armorMat, 0.025, 2, 2.2);
shtoraVisor.position.set(0, 0.44, 0.14); shtoraVisor.rotation.x = 0.08; shtoraGroup.add(shtoraVisor);
[[-0.32, 0.32], [0.32, 0.32], [-0.32, -0.32], [0.32, -0.32]].forEach(([bx, by]) => {
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6), darkSteelMat);
  bolt.rotation.x = Math.PI / 2; bolt.position.set(bx, by, 0.12); shtoraGroup.add(bolt);
});
// Recessed cylindrical armored shroud + stepped muzzle bezel
const shtoraShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.26, 24), darkSteelMat);
shtoraShroud.rotation.x = Math.PI / 2; shtoraShroud.position.z = 0.14; shtoraShroud.castShadow = true;
shtoraGroup.add(shtoraShroud);
const shtoraBezel = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 10, 24), gunMetalMat);
shtoraBezel.position.z = 0.26; shtoraGroup.add(shtoraBezel);
// Convex deep-crimson Fresnel IR emitter lens
const shtoraLensTex = makeShtoraLensTex();
export const shtoraLensMat = new THREE.MeshStandardMaterial({
  map: shtoraLensTex, emissive: 0xff1e10, emissiveMap: shtoraLensTex,
  emissiveIntensity: 1.55, roughness: 0.10, metalness: 0.15, envMapIntensity: 1.6
});
const shtoraLens = new THREE.Mesh(new THREE.SphereGeometry(0.305, 22, 14), shtoraLensMat);
shtoraLens.scale.set(1.0, 1.0, 0.26); shtoraLens.position.z = 0.21; shtoraGroup.add(shtoraLens);
// Protective wire guard ring + crosshair bars
const guardRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.013, 6, 20), darkSteelMat);
guardRing.position.z = 0.295; shtoraGroup.add(guardRing);
[0, Math.PI / 2].forEach(ang => {
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.64, 6), darkSteelMat);
  wire.rotation.z = ang; wire.position.z = 0.295; shtoraGroup.add(wire);
});
// Subtle crimson corona glow sprite + local red reflection light
export const shtoraHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeRedHaloTex(), transparent: true, opacity: 0.50,
  blending: THREE.AdditiveBlending, depthWrite: false
}));
shtoraHalo.scale.set(1.55, 1.55, 1.0); shtoraHalo.position.z = 0.36; shtoraGroup.add(shtoraHalo);
export const shtoraLight = new THREE.PointLight(0xff2010, 2.2, 7.5, 2.0);
shtoraLight.position.set(0, 0, 0.58); shtoraGroup.add(shtoraLight);
obsBay.add(shtoraGroup);
turretYaw.add(obsBay);

// RIGHT TURRET ROOF (OFFSET): Armored Commander Cupola with Hatch Lid
const cupola = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.54, 20), armorMat);
cupola.position.set(0.95, 3.02, -1.45); cupola.castShadow = true; turretYaw.add(cupola);
const cupolaLid = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.98, 0.14, 20), darkSteelMat);
cupolaLid.position.set(0.95, 3.34, -1.45); cupolaLid.castShadow = true; turretYaw.add(cupolaLid);
// Periscope vision blocks around cupola
for (let a = 0; a < 6; a++) {
  const ang = (a / 6) * Math.PI * 2;
  const vp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.12), glowAmberMat);
  vp.position.set(0.95 + Math.sin(ang) * 1.05, 3.12, -1.45 + Math.cos(ang) * 1.05);
  vp.rotation.y = ang; turretYaw.add(vp);
}

// REAR-RIGHT BUSTLE (ASYMMETRIC OFFSET): Dedicated Rotary Pedestal + Beveled Flat-Panel Radar Array
const radarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.76, 0.48, 16), armorMat);
radarBase.position.set(2.45, 3.34, -4.35); radarBase.castShadow = true; turretYaw.add(radarBase);
const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.44, 14), darkSteelMat);
radarMast.position.set(2.45, 3.74, -4.35); radarMast.castShadow = true; turretYaw.add(radarMast);

export const radarRig = new THREE.Group();
radarRig.position.set(2.45, 4.02, -4.35);
const radarBar = makeBeveledBox(2.15, 0.78, 0.42, darkSteelMat, 0.07, 2, 2.4);
radarRig.add(radarBar);
const radarFace = makeBeveledBox(1.78, 0.54, 0.08, appliqueMat, 0.02, 2, 2.4);
radarFace.position.z = 0.22; radarRig.add(radarFace);
const radarBackFin = makeBeveledBox(1.25, 0.44, 0.24, armorMat, 0.05, 2, 2.4);
radarBackFin.position.z = -0.26; radarRig.add(radarBackFin);
const radarBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 10), glowRedMat);
radarBeacon.position.set(0.82, 0.46, 0); radarRig.add(radarBeacon);
turretYaw.add(radarRig);

// LEFT TURRET ROOF (OFFSET): Loader Hatch + Beveled Optical Rangefinder + 3-Tube Smoke Dischargers + Whip Antennas
const loaderHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.26, 16), darkSteelMat);
loaderHatch.position.set(-1.35, 2.92, -0.85); turretYaw.add(loaderHatch);

const opticsBox = makeBeveledBox(0.82, 0.62, 1.15, darkSteelMat, 0.07, 2, 2.2);
opticsBox.position.set(-1.75, 3.05, 1.15); turretYaw.add(opticsBox);
const opticsVisor = makeBeveledBox(0.88, 0.12, 0.35, appliqueMat, 0.025, 2, 2.0);
opticsVisor.position.set(-1.75, 3.34, 1.66); turretYaw.add(opticsVisor);
const opticsLens = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.26, 0.08), glowRedMat);
opticsLens.position.set(-1.75, 3.08, 1.74); turretYaw.add(opticsLens);

// Triple angled smoke-grenade launchers on front-left cheek
for (let s = 0; s < 3; s++) {
  const smk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.65, 10), gunMetalMat);
  smk.position.set(-3.35 - s * 0.12, 2.38, 2.15 - s * 0.28);
  smk.rotation.set(0.55, -0.3, 0.45);
  turretYaw.add(smk);
}

// Twin tall asymmetric whip antennas on rear-left bustle
[[-3.4, -5.2, 4.6], [-2.85, -5.45, 3.3]].forEach(([ax, az, ah]) => {
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, ah, 8), darkSteelMat);
  ant.position.set(ax, 2.8 + ah / 2, az); turretYaw.add(ant);
});

// --- D. TRIPLE HEAVY ARTILLERY BARRELS (Cast Mantlet Drum + Sloped Shrouds + Recoil Cylinders) ---
export const gunPitch = new THREE.Group();
gunPitch.position.set(0, 1.56, 3.35);
turretYaw.add(gunPitch);

// Curved cast-steel trunnion drum + beveled mantlet armor bridge
const mantletDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 5.25, 18), darkSteelMat);
mantletDrum.rotation.z = Math.PI / 2; mantletDrum.castShadow = true; gunPitch.add(mantletDrum);
const mantlet = makeBeveledBox(5.15, 1.48, 1.55, darkSteelMat, 0.12, 3, 3.0);
mantlet.position.z = 0.22; gunPitch.add(mantlet);

export const barrels = [];
export const muzzleFlashes = [];
const shroudProf = [[-1.08, -0.56], [0.95, -0.52], [1.22, -0.22], [1.22, 0.28], [0.85, 0.58], [-1.08, 0.58]];
[-1.48, 0, 1.48].forEach((bx) => {
  const bGroup = new THREE.Group();
  bGroup.position.set(bx, 0, 0.45);

  // Individual sculpted sloped gun-mantlet shroud
  const shroud = makeSideExtruded(shroudProf, 1.02, armorMat, 0.07, 2.6);
  shroud.position.z = 1.08; bGroup.add(shroud);

  // Exposed top & bottom hydraulic recoil recuperator cylinders
  [-0.48, 0.48].forEach(ry => {
    const recCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.95, 8), hydraulicMat);
    recCyl.rotation.x = Math.PI / 2; recCyl.position.set(0, ry, 1.85);
    bGroup.add(recCyl);
  });

  // Stepped heavy barrel base + main tube + bore evacuator + slotted muzzle collar
  const baseSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.50, 2.4, 14), gunMetalMat);
  baseSleeve.rotation.x = Math.PI / 2; baseSleeve.position.z = 2.6; baseSleeve.castShadow = true;
  bGroup.add(baseSleeve);

  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.37, 4.55, 14), gunMetalMat);
  tube.rotation.x = Math.PI / 2; tube.position.z = 5.65; tube.castShadow = true;
  bGroup.add(tube);

  const evac = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.18, 14), darkSteelMat);
  evac.rotation.x = Math.PI / 2; evac.position.z = 4.65; bGroup.add(evac);

  // Clean cylindrical muzzle collar (no boxy muzzle brake)
  const muzzleLip = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14), darkSteelMat);
  muzzleLip.rotation.x = Math.PI / 2; muzzleLip.position.z = 7.82; muzzleLip.castShadow = true;
  bGroup.add(muzzleLip);

  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.15, 12), new THREE.MeshBasicMaterial({ color: 0x070708 }));
  bore.rotation.x = Math.PI / 2; bore.position.z = 7.94; bGroup.add(bore);

  // Bore-exit incandescent plasma core (replaces static cone flash; volumetric fireball built in fireMainBarrel)
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  flash.scale.set(1.0, 1.0, 2.2);
  flash.position.z = 8.35;
  bGroup.add(flash);
  const flLight = new THREE.PointLight(0xff9c3b, 0, 68, 1.35);
  flLight.position.z = 10.6; bGroup.add(flLight);

  gunPitch.add(bGroup);
  barrels.push({ grp: bGroup, recoil: 0, smokeTimer: 0 });
  muzzleFlashes.push({ mesh: flash, light: flLight, life: 0, age: 0, maxAge: 0.44 });
});
