// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 잔해로 여는 부포 다섯의 모양과 날아가는 탄의 모양. 재질은 원본 부포의 것만 쓴다.
import * as THREE from '../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, glowAmberMat, glowRedMat, glowTealMat, gunMetalMat, makeBeveledBox } from './materials.js';
import { makeMountBase, missileMat, radomeMat } from './modules-shared.js';

// ---------------- losat ----------------
function makeYokeCheekGeoLOSAT() {
  const s = new THREE.Shape();
  s.moveTo(-0.44, 0.08);
  s.lineTo(0.34, 0.08);
  s.lineTo(0.34, 0.24);
  s.lineTo(0.12, 0.94);
  s.lineTo(-0.30, 0.94);
  s.lineTo(-0.44, 0.30);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
    steps: 1
  });
  geo.translate(0, 0, -0.05);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function makeChamferedTubeGeoLOSAT(size, chamfer, length) {
  const h = size * 0.5;
  const c = chamfer;
  const s = new THREE.Shape();
  s.moveTo(-h + c, -h);
  s.lineTo(h - c, -h);
  s.lineTo(h, -h + c);
  s.lineTo(h, h - c);
  s.lineTo(h - c, h);
  s.lineTo(-h + c, h);
  s.lineTo(-h, h - c);
  s.lineTo(-h, -h + c);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: length,
    bevelEnabled: false,
    steps: 1
  });
  geo.translate(0, 0, -length * 0.5);
  return geo;
}

function makeFinGeoLOSAT() {
  const s = new THREE.Shape();
  s.moveTo(-0.75, 0.06);
  s.lineTo(-0.44, 0.06);
  s.lineTo(-0.61, 0.21);
  s.lineTo(-0.77, 0.21);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: false,
    steps: 1
  });
  geo.translate(0, 0, -0.008);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function buildLOSATModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());

  const head = new THREE.Group();
  head.position.y = 0.16;
  root.add(head);

  // Low armored turret plinth seated on the mount ring
  const baseBody = makeBeveledBox(1.10, 0.28, 0.96, armorMat, 0.05, 2, 2.0);
  baseBody.position.set(0, 0.14, -0.03);
  baseBody.castShadow = true;
  head.add(baseBody);

  const frontGlacis = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.18, 0.14), appliqueMat);
  frontGlacis.position.set(0, 0.13, 0.45);
  frontGlacis.castShadow = true;
  head.add(frontGlacis);

  const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.10), darkSteelMat);
  rearTrim.position.set(0, 0.12, -0.51);
  head.add(rearTrim);

  // Twin armored elevation yoke cheeks
  const cheekGeo = makeYokeCheekGeoLOSAT();
  [-0.44, 0.44].forEach(cx => {
    const cheek = new THREE.Mesh(cheekGeo, armorMat);
    cheek.position.set(cx, 0, 0);
    cheek.castShadow = true;
    head.add(cheek);
  });

  // Trunnion bearings and rotary elevation drive hubs
  const leftTrunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.28, 12), darkSteelMat);
  leftTrunnion.rotation.z = Math.PI / 2;
  leftTrunnion.position.set(-0.44, 0.84, -0.10);
  head.add(leftTrunnion);

  const leftDriveCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 12), gunMetalMat);
  leftDriveCap.rotation.z = Math.PI / 2;
  leftDriveCap.position.set(-0.56, 0.84, -0.10);
  head.add(leftDriveCap);

  const rightTrunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.34, 12), darkSteelMat);
  rightTrunnion.rotation.z = Math.PI / 2;
  rightTrunnion.position.set(0.47, 0.84, -0.10);
  head.add(rightTrunnion);

  const rightCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.07, 12), gunMetalMat);
  rightCollar.rotation.z = Math.PI / 2;
  rightCollar.position.set(0.52, 0.84, -0.10);
  head.add(rightCollar);

  // Left-flank armored fire-control power box and datalink mast
  const fcsBox = makeBeveledBox(0.26, 0.40, 0.56, appliqueMat, 0.035, 2, 1.8);
  fcsBox.position.set(-0.63, 0.36, -0.08);
  fcsBox.castShadow = true;
  head.add(fcsBox);

  const cableConduit = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.36, 8), darkSteelMat);
  cableConduit.position.set(-0.56, 0.68, -0.10);
  head.add(cableConduit);

  const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.10, 8), darkSteelMat);
  antBase.position.set(-0.66, 0.60, -0.24);
  head.add(antBase);

  const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.38, 8), gunMetalMat);
  antMast.position.set(-0.66, 0.83, -0.24);
  head.add(antMast);

  // Elevating 4-cell angular direct-fire launcher pack + coaxial optical designator
  const pitchGrp = new THREE.Group();
  pitchGrp.position.set(0, 0.84, -0.10);
  pitchGrp.rotation.x = -0.05;
  head.add(pitchGrp);

  // Central cruciform structural spine locking all 4 rectangular cells
  const spineH = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 2.20), darkSteelMat);
  spineH.position.set(0, 0, 0.28);
  pitchGrp.add(spineH);

  const spineV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.58, 2.20), darkSteelMat);
  spineV.position.set(0, 0, 0.28);
  pitchGrp.add(spineV);

  // Heavy beveled armored cradle clamp bands
  [-0.18, 0.74].forEach(cz => {
    const cradle = makeBeveledBox(0.72, 0.72, 0.20, appliqueMat, 0.04, 2, 1.8);
    cradle.position.set(0, 0, cz);
    cradle.castShadow = true;
    pitchGrp.add(cradle);
  });

  // Side trunnion tie-rails, top armor shield, and bottom stiffening plate
  [-0.35, 0.35].forEach(rx => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 1.12), darkSteelMat);
    rail.position.set(rx, 0, 0.28);
    pitchGrp.add(rail);
  });

  const topShield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.065, 1.16), armorMat);
  topShield.position.set(0, 0.355, 0.28);
  topShield.castShadow = true;
  pitchGrp.add(topShield);

  const topRib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.86), armorMat);
  topRib.position.set(0, 0.395, 0.28);
  pitchGrp.add(topRib);

  const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 1.12), darkSteelMat);
  bottomPlate.position.set(0, -0.34, 0.28);
  pitchGrp.add(bottomPlate);

  // Shared geometries for the 4 angular square-section launch tubes
  const tubeGeo = makeChamferedTubeGeoLOSAT(0.26, 0.032, 2.22);
  const midCollarGeo = new THREE.BoxGeometry(0.275, 0.275, 0.07);
  const boreBackGeo = new THREE.BoxGeometry(0.22, 0.22, 0.04);
  const bezelHGeo = new THREE.BoxGeometry(0.285, 0.042, 0.18);
  const bezelVGeo = new THREE.BoxGeometry(0.042, 0.20, 0.18);
  const rearFlangeGeo = new THREE.BoxGeometry(0.285, 0.285, 0.08);
  const rearRingGeo = new THREE.CylinderGeometry(0.095, 0.11, 0.12, 10);
  const rearPlugGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.03, 8);
  const capPlugGeo = new THREE.BoxGeometry(0.196, 0.196, 0.08);
  const capOuterGeo = new THREE.BoxGeometry(0.22, 0.22, 0.045);
  const capRibGeo = new THREE.BoxGeometry(0.19, 0.026, 0.022);
  const capBossGeo = new THREE.CylinderGeometry(0.036, 0.046, 0.036, 8);
  const cellOffsets = [
    [-0.165, 0.165],
    [0.165, 0.165],
    [-0.165, -0.165],
    [0.165, -0.165]
  ];

  cellOffsets.forEach(([ox, oy]) => {
    const tube = new THREE.Mesh(tubeGeo, missileMat);
    tube.position.set(ox, oy, 0.28);
    tube.castShadow = true;
    pitchGrp.add(tube);

    const midCollar = new THREE.Mesh(midCollarGeo, darkSteelMat);
    midCollar.position.set(ox, oy, 1.14);
    pitchGrp.add(midCollar);

    // Recessed dark muzzle cavity framed by 4 solid bezel walls
    const boreBack = new THREE.Mesh(boreBackGeo, darkSteelMat);
    boreBack.position.set(ox, oy, 1.38);
    pitchGrp.add(boreBack);

    const bezelTop = new THREE.Mesh(bezelHGeo, darkSteelMat);
    bezelTop.position.set(ox, oy + 0.121, 1.45);
    pitchGrp.add(bezelTop);

    const bezelBot = new THREE.Mesh(bezelHGeo, darkSteelMat);
    bezelBot.position.set(ox, oy - 0.121, 1.45);
    pitchGrp.add(bezelBot);

    const bezelLeft = new THREE.Mesh(bezelVGeo, darkSteelMat);
    bezelLeft.position.set(ox - 0.121, oy, 1.45);
    pitchGrp.add(bezelLeft);

    const bezelRight = new THREE.Mesh(bezelVGeo, darkSteelMat);
    bezelRight.position.set(ox + 0.121, oy, 1.45);
    pitchGrp.add(bezelRight);

    // Rear steel end-cap flange and booster-ring exhaust collar
    const rearFlange = new THREE.Mesh(rearFlangeGeo, darkSteelMat);
    rearFlange.position.set(ox, oy, -0.84);
    pitchGrp.add(rearFlange);

    const rearRing = new THREE.Mesh(rearRingGeo, gunMetalMat);
    rearRing.rotation.x = Math.PI / 2;
    rearRing.position.set(ox, oy, -0.92);
    pitchGrp.add(rearRing);

    const rearPlug = new THREE.Mesh(rearPlugGeo, darkSteelMat);
    rearPlug.rotation.x = Math.PI / 2;
    rearPlug.position.set(ox, oy, -0.975);
    pitchGrp.add(rearPlug);

    // Loaded cell front frangible cover group (hidden upon firing to expose dark bore)
    const capGrp = new THREE.Group();
    capGrp.position.set(ox, oy, 1.49);

    const capPlug = new THREE.Mesh(capPlugGeo, appliqueMat);
    capGrp.add(capPlug);

    const capOuter = new THREE.Mesh(capOuterGeo, armorMat);
    capOuter.position.z = 0.055;
    capGrp.add(capOuter);

    [-Math.PI / 4, Math.PI / 4].forEach(rotZ => {
      const rib = new THREE.Mesh(capRibGeo, gunMetalMat);
      rib.rotation.z = rotZ;
      rib.position.z = 0.082;
      capGrp.add(rib);
    });

    const capBoss = new THREE.Mesh(capBossGeo, gunMetalMat);
    capBoss.rotation.x = Math.PI / 2;
    capBoss.position.z = 0.086;
    capGrp.add(capBoss);

    pitchGrp.add(capGrp);
  });

  // Right-flank electro-optical FLIR and laser target designator pod
  const optMount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.22), darkSteelMat);
  optMount.position.set(0.58, 0, 0);
  pitchGrp.add(optMount);

  const optPod = makeBeveledBox(0.34, 0.38, 0.56, darkSteelMat, 0.04, 2, 1.8);
  optPod.position.set(0.73, 0.02, 0.18);
  optPod.castShadow = true;
  pitchGrp.add(optPod);

  const optVisor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.18), appliqueMat);
  optVisor.position.set(0.73, 0.195, 0.49);
  pitchGrp.add(optVisor);

  [0.585, 0.875].forEach(vx => {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.26, 0.14), appliqueMat);
    cheek.position.set(vx, 0.065, 0.49);
    pitchGrp.add(cheek);
  });

  const optRearCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.08), gunMetalMat);
  optRearCap.position.set(0.73, 0.02, -0.12);
  pitchGrp.add(optRearCap);

  const flirFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.04), gunMetalMat);
  flirFrame.position.set(0.73, 0.09, 0.465);
  pitchGrp.add(flirFrame);

  const flirLens = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.03), glowAmberMat);
  flirLens.position.set(0.73, 0.09, 0.48);
  pitchGrp.add(flirLens);

  const laserBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.10, 10), gunMetalMat);
  laserBarrel.rotation.x = Math.PI / 2;
  laserBarrel.position.set(0.67, -0.06, 0.47);
  pitchGrp.add(laserBarrel);

  const laserLens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 8), glowTealMat);
  laserLens.rotation.x = Math.PI / 2;
  laserLens.position.set(0.67, -0.06, 0.515);
  pitchGrp.add(laserLens);

  const trackBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.09, 10), gunMetalMat);
  trackBarrel.rotation.x = Math.PI / 2;
  trackBarrel.position.set(0.79, -0.06, 0.47);
  pitchGrp.add(trackBarrel);

  const trackLens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 8), darkSteelMat);
  trackLens.rotation.x = Math.PI / 2;
  trackLens.position.set(0.79, -0.06, 0.51);
  pitchGrp.add(trackLens);

  root.userData = {
    id: 'losat',
    label: 'LOSAT 대전차 미사일',
    head,
    pitchGrp,
    spinPart: null,
    slot: null
  };
  return root;
}

export function makeLOSATRound() {
  const grp = new THREE.Group();

  // Sharp tungsten kinetic penetrator tip (+z forward)
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.048, 0.24, 12), gunMetalMat);
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.73;
  grp.add(tip);

  // Tapered penetrator nosecone fairing
  const ogive = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.09, 0.24, 12), darkSteelMat);
  ogive.rotation.x = Math.PI / 2;
  ogive.position.z = 0.50;
  grp.add(ogive);

  // Forward attitude-control thruster band
  const fwdBand = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.10, 12), appliqueMat);
  fwdBand.rotation.x = Math.PI / 2;
  fwdBand.position.z = 0.34;
  grp.add(fwdBand);

  // Main hypervelocity rocket motor fuselage
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.98, 14), missileMat);
  body.rotation.x = Math.PI / 2;
  body.position.z = -0.18;
  body.castShadow = true;
  grp.add(body);

  const midBand = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.06, 12), darkSteelMat);
  midBand.rotation.x = Math.PI / 2;
  midBand.position.z = -0.18;
  grp.add(midBand);

  // Tapered boat-tail and exhaust nozzle
  const boatTail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.076, 0.12, 12), darkSteelMat);
  boatTail.rotation.x = Math.PI / 2;
  boatTail.position.z = -0.72;
  grp.add(boatTail);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.082, 0.09, 12), gunMetalMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = -0.805;
  grp.add(nozzle);

  const exhaustGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.02, 10), glowAmberMat);
  exhaustGlow.rotation.x = Math.PI / 2;
  exhaustGlow.position.z = -0.845;
  grp.add(exhaustGlow);

  // 4 cruciform swept tail stabilizer fins
  const finGeo = makeFinGeoLOSAT();
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, darkSteelMat);
    fin.rotation.z = (i * Math.PI) / 2;
    grp.add(fin);
  }

  return grp;
}

// ---------------- mlrs ----------------
function makeExtrudeMLRS(pts, depth, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function makeHollowRingGeoMLRS(rOut, rIn, depth, segs) {
  const outer = new THREE.Shape();
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * rOut;
    const y = Math.sin(a) * rOut;
    if (i === 0) outer.moveTo(x, y);
    else outer.lineTo(x, y);
  }
  outer.closePath();

  const inner = new THREE.Shape();
  for (let i = 0; i < segs; i++) {
    const a = -(i / segs) * Math.PI * 2;
    const x = Math.cos(a) * rIn;
    const y = Math.sin(a) * rIn;
    if (i === 0) inner.moveTo(x, y);
    else inner.lineTo(x, y);
  }
  inner.closePath();
  outer.holes.push(inner);

  const geo = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function makePerforatedFrameMLRS(hw, hh, ch, depth, holes, rHole, holeSegs, tileMeters, mat) {
  const outer = new THREE.Shape();
  outer.moveTo(-hw + ch, -hh);
  outer.lineTo(hw - ch, -hh);
  outer.lineTo(hw, -hh + ch);
  outer.lineTo(hw, hh - ch);
  outer.lineTo(hw - ch, hh);
  outer.lineTo(-hw + ch, hh);
  outer.lineTo(-hw, hh - ch);
  outer.lineTo(-hw, -hh + ch);
  outer.closePath();

  holes.forEach(([ox, oy]) => {
    const hole = new THREE.Shape();
    for (let i = 0; i < holeSegs; i++) {
      const a = -(i / holeSegs) * Math.PI * 2;
      const x = ox + Math.cos(a) * rHole;
      const y = oy + Math.sin(a) * rHole;
      if (i === 0) hole.moveTo(x, y);
      else hole.lineTo(x, y);
    }
    hole.closePath();
    outer.holes.push(hole);
  });

  const geo = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / tileMeters, uv.getY(i) / tileMeters);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeBoreConeGeoMLRS(rFront, length, segs) {
  const pos = [];
  const uvs = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = Math.cos(a0) * rFront;
    const y0 = Math.sin(a0) * rFront;
    const x1 = Math.cos(a1) * rFront;
    const y1 = Math.sin(a1) * rFront;
    pos.push(x0, y0, 0, x1, y1, 0, 0, 0, -length);
    uvs.push(i / segs, 1, (i + 1) / segs, 1, (i + 0.5) / segs, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function buildMLRSModule() {
  const root = new THREE.Group();
  root.add(makeMountBase());

  const head = new THREE.Group();
  head.position.y = 0.16;
  root.add(head);

  // Armored traversing pedestal base
  const baseHull = makeBeveledBox(1.18, 0.34, 1.04, armorMat, 0.06, 2, 2.0);
  baseHull.position.set(0, 0.16, 0.02);
  head.add(baseHull);

  // Sloped forward hydraulic deck
  const frontDeck = makeExtrudeMLRS(
    [[0.36, 0.02], [0.76, 0.04], [0.72, 0.24], [0.58, 0.28], [0.36, 0.28]],
    0.86,
    appliqueMat
  );
  frontDeck.rotation.y = -Math.PI / 2;
  head.add(frontDeck);

  // Low rear armored bustle protecting the turret ring from backblast
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.18), appliqueMat);
  bustle.position.set(0, 0.16, -0.52);
  bustle.castShadow = true;
  head.add(bustle);

  // Twin side trunnion stanchion cheeks, stiffener ribs & bearing hubs
  const trunnionY = 0.90;
  const trunnionZ = -0.22;
  const cheekPts = [
    [-0.46, 0.14], [0.38, 0.14], [0.32, 0.36],
    [-0.02, 1.00], [-0.40, 1.00], [-0.48, 0.44]
  ];
  [-0.61, 0.61].forEach(sx => {
    const sgn = Math.sign(sx);
    const cheek = makeExtrudeMLRS(cheekPts, 0.22, armorMat);
    cheek.rotation.y = -Math.PI / 2;
    cheek.position.x = sx;
    head.add(cheek);

    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.62), darkSteelMat);
    rib.position.set(sgn * 0.70, 0.68, 0.15);
    rib.rotation.x = Math.atan2(0.64, 0.34);
    head.add(rib);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.14, 14), darkSteelMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(sgn * 0.72, trunnionY, trunnionZ);
    hub.castShadow = true;
    head.add(hub);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.24, 10), darkSteelMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(sgn * 0.52, trunnionY, trunnionZ);
    head.add(axle);
  });

  // Right-side electro-optical targeting pod with glowing lenses
  const eoBracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.20, 0.24), darkSteelMat);
  eoBracket.position.set(0.75, 0.62, -0.06);
  head.add(eoBracket);

  const eoPod = makeBeveledBox(0.26, 0.28, 0.42, darkSteelMat, 0.035, 2, 1.8);
  eoPod.position.set(0.90, 0.65, 0.02);
  head.add(eoPod);

  const eoLensMain = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.04), glowAmberMat);
  eoLensMain.position.set(0.90, 0.69, 0.23);
  head.add(eoLensMain);

  const eoLensLrf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.04), glowTealMat);
  eoLensLrf.position.set(0.90, 0.58, 0.23);
  head.add(eoLensLrf);

  // Left-side ballistic/meteorological sensor mast
  const metMast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.34, 8), darkSteelMat);
  metMast.position.set(-0.65, 1.13, -0.34);
  head.add(metMast);

  const metDome = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.13, 12), radomeMat);
  metDome.position.set(-0.65, 1.34, -0.34);
  metDome.castShadow = true;
  head.add(metDome);

  const metBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.05), glowRedMat);
  metBeacon.position.set(-0.65, 1.42, -0.34);
  head.add(metBeacon);

  // Elevating 6-tube armored rocket launcher pack (~33.2 deg elevation)
  const elev = 0.58;
  const pitchGrp = new THREE.Group();
  pitchGrp.position.set(0, trunnionY, trunnionZ);
  pitchGrp.rotation.x = -elev;
  head.add(pitchGrp);

  const cellOffsets = [
    [-0.31, 0.145], [0, 0.145], [0.31, 0.145],
    [-0.31, -0.145], [0, -0.145], [0.31, -0.145]
  ];

  // Central trunnion cradle & perforated front armored bulkhead
  const midFrame = makeBeveledBox(1.06, 0.66, 0.54, armorMat, 0.05, 2, 2.0);
  midFrame.position.set(0, 0, 0.03);
  pitchGrp.add(midFrame);

  const frontFrame = makePerforatedFrameMLRS(0.52, 0.32, 0.045, 0.22, cellOffsets, 0.098, 8, 1.8, appliqueMat);
  frontFrame.position.set(0, 0, 1.26);
  pitchGrp.add(frontFrame);

  // Rear chamfered armored clamp collar
  const hw = 0.51, hh = 0.31, ch = 0.06;
  const rearFrame = makeExtrudeMLRS(
    [
      [-hw + ch, -hh], [hw - ch, -hh], [hw, -hh + ch], [hw, hh - ch],
      [hw - ch, hh], [-hw + ch, hh], [-hw, hh - ch], [-hw, -hh + ch]
    ],
    0.18,
    appliqueMat
  );
  rearFrame.position.set(0, 0, -0.44);
  pitchGrp.add(rearFrame);

  // Longitudinal side armor strakes, top tie-bars & underside actuator rails
  [-0.49, 0.49].forEach(rx => {
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 1.76), darkSteelMat);
    strake.position.set(rx, 0, 0.41);
    strake.castShadow = true;
    pitchGrp.add(strake);
  });
  [-0.16, 0.16].forEach(tx => {
    const tieBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.74), darkSteelMat);
    tieBar.position.set(tx, 0.29, 0.41);
    pitchGrp.add(tieBar);
  });
  [-0.28, 0.28].forEach(ux => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 1.08), darkSteelMat);
    rail.position.set(ux, -0.29, 0.68);
    pitchGrp.add(rail);

    const upperLug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.14), darkSteelMat);
    upperLug.position.set(ux, -0.33, 0.58);
    pitchGrp.add(upperLug);
  });

  // Twin hydraulic elevation actuators linking forward deck to pod underside
  const cE = Math.cos(elev);
  const sE = Math.sin(elev);
  const p1y = trunnionY + (-0.33) * cE + 0.58 * sE;
  const p1z = trunnionZ - (-0.33) * sE + 0.58 * cE;
  const upVec = new THREE.Vector3(0, 1, 0);

  [-0.28, 0.28].forEach(hx => {
    const lowerLug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.14), darkSteelMat);
    lowerLug.position.set(hx, 0.29, 0.54);
    head.add(lowerLug);

    const p0 = new THREE.Vector3(hx, 0.29, 0.54);
    const p1 = new THREE.Vector3(hx, p1y, p1z);
    const diff = new THREE.Vector3().subVectors(p1, p0);
    const len = diff.length();
    const dir = diff.clone().normalize();

    const cylBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.055, len * 0.58, 10), darkSteelMat);
    cylBarrel.position.copy(p0).addScaledVector(dir, len * 0.29);
    cylBarrel.quaternion.setFromUnitVectors(upVec, dir);
    cylBarrel.castShadow = true;
    head.add(cylBarrel);

    const cylRod = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, len, 8), gunMetalMat);
    cylRod.position.copy(p0).addScaledVector(dir, len * 0.5);
    cylRod.quaternion.setFromUnitVectors(upVec, dir);
    head.add(cylRod);
  });

  // 6 launch tubes (3x2 grid) with deep hollowed muzzles, inward-tapered dark bore cones, rear nozzles & removable front caps
  const tubeGeo = makeHollowRingGeoMLRS(0.105, 0.087, 1.74, 10);
  const collarGeo = makeHollowRingGeoMLRS(0.118, 0.086, 0.21, 10);
  const boreConeGeo = makeBoreConeGeoMLRS(0.0865, 1.00, 10);

  cellOffsets.forEach(([ox, oy]) => {
    const tube = new THREE.Mesh(tubeGeo, missileMat);
    tube.position.set(ox, oy, 0.29);
    tube.castShadow = true;
    pitchGrp.add(tube);

    const frontCollar = new THREE.Mesh(collarGeo, darkSteelMat);
    frontCollar.position.set(ox, oy, 1.455);
    frontCollar.castShadow = true;
    frontCollar.receiveShadow = true;
    pitchGrp.add(frontCollar);

    const boreCone = new THREE.Mesh(boreConeGeo, darkSteelMat);
    boreCone.position.set(ox, oy, 1.53);
    boreCone.receiveShadow = true;
    pitchGrp.add(boreCone);

    const rearNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.116, 0.16, 10), gunMetalMat);
    rearNozzle.rotation.x = Math.PI / 2;
    rearNozzle.position.set(ox, oy, -0.58);
    pitchGrp.add(rearNozzle);

    const capGrp = new THREE.Group();
    capGrp.position.set(ox, oy, 1.56);

    const capDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.102, 0.044, 10), appliqueMat);
    capDisc.rotation.x = Math.PI / 2;
    capDisc.position.z = 0.014;
    capGrp.add(capDisc);

    const capBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.054, 0.028, 8), darkSteelMat);
    capBoss.rotation.x = Math.PI / 2;
    capBoss.position.z = 0.042;
    capGrp.add(capBoss);

    pitchGrp.add(capGrp);
  });

  root.userData = {
    id: 'mlrs',
    label: '6연장 곡사 로켓포',
    head,
    pitchGrp,
    spinPart: null,
    slot: null
  };
  return root;
}

export function makeMLRSRocket() {
  const g = new THREE.Group();

  // Main cylindrical motor body (radius 0.08, +z forward)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 12), missileMat);
  body.rotation.x = Math.PI / 2;
  body.position.z = -0.06;
  body.castShadow = true;
  g.add(body);

  // Airburst warhead collar band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.09, 12), appliqueMat);
  band.rotation.x = Math.PI / 2;
  band.position.z = 0.26;
  g.add(band);

  // Two-stage tapered warhead nosecone & proximity fuze tip
  const noseBase = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.08, 0.16, 12), darkSteelMat);
  noseBase.rotation.x = Math.PI / 2;
  noseBase.position.z = 0.38;
  g.add(noseBase);

  const noseTip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.056, 0.12, 12), darkSteelMat);
  noseTip.rotation.x = Math.PI / 2;
  noseTip.position.z = 0.52;
  g.add(noseTip);

  const fuzeTip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 0.03, 8), glowAmberMat);
  fuzeTip.rotation.x = Math.PI / 2;
  fuzeTip.position.z = 0.59;
  g.add(fuzeTip);

  // Tapered boat-tail shroud, exhaust nozzle & motor glow core
  const tailShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.064, 0.10, 12), darkSteelMat);
  tailShroud.rotation.x = Math.PI / 2;
  tailShroud.position.z = -0.47;
  g.add(tailShroud);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.09, 10), gunMetalMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = -0.555;
  g.add(nozzle);

  const exhaustCore = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 8), glowAmberMat);
  exhaustCore.rotation.x = Math.PI / 2;
  exhaustCore.position.z = -0.595;
  g.add(exhaustCore);

  // 4 swept stabilizing tail fins embedded into the aft fuselage
  const finShape = new THREE.Shape();
  finShape.moveTo(0.050, -0.51);
  finShape.lineTo(0.160, -0.53);
  finShape.lineTo(0.160, -0.37);
  finShape.lineTo(0.055, -0.25);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.016, bevelEnabled: false });
  finGeo.translate(0, 0, -0.008);
  finGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, darkSteelMat);
    fin.rotation.z = i * (Math.PI / 2) + Math.PI / 4;
    fin.castShadow = true;
    g.add(fin);
  }

  return g;
}

// ---------------- autocannon30 ----------------
function makeMuzzleBrakeAutocannon30() {
  const grp = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.08, 10), gunMetalMat);
  collar.rotation.x = Math.PI / 2;
  collar.castShadow = true;
  grp.add(collar);
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.075), darkSteelMat);
  rearWall.position.z = 0.06;
  rearWall.castShadow = true;
  grp.add(rearWall);
  // Wide flat top and bottom plates framing three open side exhaust ports
  [-0.092, 0.092].forEach(py => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.046, 0.41), darkSteelMat);
    plate.position.set(0, py, 0.245);
    plate.castShadow = true;
    grp.add(plate);
  });
  [0.195, 0.31].forEach(bz => {
    const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.148, 0.042), darkSteelMat);
    baffle.position.z = bz;
    baffle.castShadow = true;
    grp.add(baffle);
  });
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.065), darkSteelMat);
  frontWall.position.z = 0.425;
  frontWall.castShadow = true;
  grp.add(frontWall);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.035, 10), gunMetalMat);
  crown.rotation.x = Math.PI / 2;
  crown.position.z = 0.46;
  grp.add(crown);
  return grp;
}

export function buildAutocannon30Module() {
  const root = new THREE.Group();
  root.add(makeMountBase());

  const head = new THREE.Group();
  head.position.y = 0.16;
  root.add(head);

  // Turret ring collar, low turntable chassis, and rear armored bustle
  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.57, 0.08, 14), darkSteelMat);
  turretRing.position.y = 0.02;
  turretRing.castShadow = true;
  head.add(turretRing);

  const baseHull = makeBeveledBox(1.16, 0.26, 1.26, armorMat, 0.045, 2, 2.0);
  baseHull.position.set(0, 0.14, -0.16);
  head.add(baseHull);

  const rearBustle = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.52, 0.36), armorMat);
  rearBustle.position.set(0, 0.44, -0.70);
  rearBustle.castShadow = true;
  head.add(rearBustle);

  const rearVent = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.24), darkSteelMat);
  rearVent.position.set(-0.34, 0.73, -0.70);
  rearVent.castShadow = true;
  head.add(rearVent);
  const stubAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.40, 8), darkSteelMat);
  stubAnt.position.set(-0.38, 0.94, -0.72);
  head.add(stubAnt);

  // Twin trunnion cheek towers, large flanking 30mm ammo hoppers, and armored feed chutes
  [-1, 1].forEach(side => {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.70, 0.54), armorMat);
    cheek.position.set(side * 0.52, 0.54, 0.0);
    cheek.castShadow = true;
    head.add(cheek);

    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.18, 12), darkSteelMat);
    boss.rotation.z = Math.PI / 2;
    boss.position.set(side * 0.53, 0.78, 0.02);
    boss.castShadow = true;
    head.add(boss);

    const ammoBox = makeBeveledBox(0.48, 0.68, 1.04, appliqueMat, 0.045, 2, 2.0);
    ammoBox.position.set(side * 0.82, 0.50, -0.10);
    head.add(ammoBox);

    const ammoBracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.82), darkSteelMat);
    ammoBracket.position.set(side * 0.62, 0.18, -0.10);
    ammoBracket.castShadow = true;
    head.add(ammoBracket);

    const ammoLid = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.06, 0.84), darkSteelMat);
    ammoLid.position.set(side * 0.82, 0.86, -0.10);
    ammoLid.castShadow = true;
    head.add(ammoLid);

    [-0.34, 0.16].forEach(rz => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.56, 0.09), darkSteelMat);
      rib.position.set(side * 1.065, 0.50, rz);
      head.add(rib);
    });

    // Armored belt feed chute linking the ammo hopper into the trunnion feed axis
    const chuteCollar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.36), darkSteelMat);
    chuteCollar.position.set(side * 0.72, 0.86, 0.02);
    chuteCollar.castShadow = true;
    head.add(chuteCollar);

    const chuteBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.30), appliqueMat);
    chuteBody.position.set(side * 0.58, 0.85, 0.02);
    chuteBody.rotation.z = side * 0.24;
    chuteBody.castShadow = true;
    head.add(chuteBody);

    [0.50, 0.58, 0.66].forEach(fx => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.20, 0.33), gunMetalMat);
      band.position.set(side * fx, 0.85 + (fx - 0.58) * 0.24, 0.02);
      band.rotation.z = side * 0.24;
      head.add(band);
    });
  });

  // Top-right electro-optical targeting pod mounted above the right ammo deck
  const optPed = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.20, 10), darkSteelMat);
  optPed.position.set(0.74, 0.92, -0.36);
  optPed.castShadow = true;
  head.add(optPed);

  const opt = makeBeveledBox(0.34, 0.30, 0.44, darkSteelMat, 0.04, 2, 1.8);
  opt.position.set(0.74, 1.10, -0.36);
  head.add(opt);

  const optBrow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.10), darkSteelMat);
  optBrow.position.set(0.74, 1.23, -0.12);
  head.add(optBrow);

  const optLens = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.05), glowAmberMat);
  optLens.position.set(0.70, 1.10, -0.135);
  head.add(optLens);

  const optLaser = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), glowTealMat);
  optLaser.position.set(0.84, 1.11, -0.135);
  head.add(optLaser);

  // Elevating twin 30mm cradle mounted on the trunnion axis
  const pitchGrp = new THREE.Group();
  pitchGrp.position.set(0, 0.78, 0.02);
  head.add(pitchGrp);

  const trunnionAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.08, 12), darkSteelMat);
  trunnionAxle.rotation.z = Math.PI / 2;
  trunnionAxle.castShadow = true;
  pitchGrp.add(trunnionAxle);

  const cradle = makeBeveledBox(0.84, 0.38, 0.78, armorMat, 0.045, 2, 2.0);
  cradle.position.set(0, 0, -0.01);
  pitchGrp.add(cradle);

  const shroudClamp = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.15, 0.12), appliqueMat);
  shroudClamp.position.set(0, 0.02, 1.04);
  shroudClamp.castShadow = true;
  pitchGrp.add(shroudClamp);

  const recupBrace = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.10), darkSteelMat);
  recupBrace.position.set(0, -0.16, 0.96);
  pitchGrp.add(recupBrace);

  // Twin heavy 30mm shrouds, recoil buffers, and independently recoiling barrel groups
  const barrelGrps = [];
  [-0.25, 0.25].forEach(bx => {
    const receiverTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.84), darkSteelMat);
    receiverTop.position.set(bx, 0.14, 0.0);
    receiverTop.castShadow = true;
    pitchGrp.add(receiverTop);

    const breechCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.10, 10), darkSteelMat);
    breechCap.rotation.x = Math.PI / 2;
    breechCap.position.set(bx, 0.02, -0.41);
    breechCap.castShadow = true;
    pitchGrp.add(breechCap);

    const ejectChute = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.24), darkSteelMat);
    ejectChute.position.set(bx, -0.19, -0.06);
    pitchGrp.add(ejectChute);

    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.19, 0.88, 14), darkSteelMat);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(bx, 0.02, 0.78);
    shroud.castShadow = true;
    pitchGrp.add(shroud);

    const collarRear = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.07, 12), darkSteelMat);
    collarRear.rotation.x = Math.PI / 2;
    collarRear.position.set(bx, 0.02, 0.62);
    collarRear.castShadow = true;
    pitchGrp.add(collarRear);

    const collarFront = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.07, 12), appliqueMat);
    collarFront.rotation.x = Math.PI / 2;
    collarFront.position.set(bx, 0.02, 1.04);
    collarFront.castShadow = true;
    pitchGrp.add(collarFront);

    const recup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.72, 8), gunMetalMat);
    recup.rotation.x = Math.PI / 2;
    recup.position.set(bx, -0.16, 0.70);
    recup.castShadow = true;
    pitchGrp.add(recup);

    const bg = new THREE.Group();
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 1.50, 12), gunMetalMat);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(bx, 0.02, 1.54);
    bbl.castShadow = true;
    bg.add(bbl);

    const recoilCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.152, 0.10, 12), darkSteelMat);
    recoilCollar.rotation.x = Math.PI / 2;
    recoilCollar.position.set(bx, 0.02, 1.36);
    recoilCollar.castShadow = true;
    bg.add(recoilCollar);

    const brake = makeMuzzleBrakeAutocannon30();
    brake.position.set(bx, 0.02, 2.26);
    bg.add(brake);

    pitchGrp.add(bg);
    barrelGrps.push(bg);
  });

  root.userData = {
    id: 'autocannon30',
    label: '30mm 쌍열 기관포',
    head,
    pitchGrp,
    spinPart: null,
    slot: null,
    barrelGrps,
    recoils: [0, 0]
  };
  return root;
}

// ---------------- mortar120 ----------------
export function buildMortar120Module() {
  const root = new THREE.Group();
  root.add(makeMountBase());
  const head = new THREE.Group();
  head.position.y = 0.16;
  root.add(head);

  // Armored turret ring and low gun-well deck (clears high-angle breech recoil)
  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.60, 0.14, 16), darkSteelMat);
  turretRing.position.y = 0.07;
  turretRing.castShadow = true;
  head.add(turretRing);

  const wellFloor = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 1.46), darkSteelMat);
  wellFloor.position.set(0, 0.08, -0.14);
  head.add(wellFloor);

  // Split armored turret cheeks forming a deep central roof elevation slot
  [-1, 1].forEach(side => {
    const cheek = makeBeveledBox(0.48, 0.80, 1.12, armorMat, 0.055, 2, 2.0);
    cheek.position.set(side * 0.56, 0.50, 0.02);
    cheek.castShadow = true;
    head.add(cheek);

    const sideArmor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.94), appliqueMat);
    sideArmor.position.set(side * 0.80, 0.48, 0.02);
    sideArmor.rotation.z = side * 0.14;
    sideArmor.castShadow = true;
    head.add(sideArmor);

    const slotRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 1.02), darkSteelMat);
    slotRail.position.set(side * 0.35, 0.92, 0.02);
    head.add(slotRail);

    const trunnion = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 14), darkSteelMat);
    trunnion.rotation.z = Math.PI / 2;
    trunnion.position.set(side * 0.30, 0.78, 0.16);
    head.add(trunnion);
  });

  // Sloped lower front glacis bridging the cheeks beneath the mantlet
  const frontGlacis = makeBeveledBox(0.76, 0.34, 0.34, armorMat, 0.04, 2, 2.0);
  frontGlacis.position.set(0, 0.29, 0.44);
  frontGlacis.rotation.x = -0.32;
  frontGlacis.castShadow = true;
  head.add(frontGlacis);

  // Rear autoloader ammo bustle with roof hatches and counterweight bar
  const bustle = makeBeveledBox(1.52, 0.80, 0.66, armorMat, 0.055, 2, 2.0);
  bustle.position.set(0, 0.52, -0.78);
  bustle.castShadow = true;
  head.add(bustle);

  [-0.36, 0.36].forEach(hx => {
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.44), appliqueMat);
    hatch.position.set(hx, 0.94, -0.80);
    head.add(hatch);
  });

  const bustleBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 0.14), appliqueMat);
  bustleBar.position.set(0, 0.62, -1.14);
  bustleBar.castShadow = true;
  head.add(bustleBar);

  // Rear-right large-caliber shell casing ejection chute
  const ejectHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.30), darkSteelMat);
  ejectHousing.position.set(0.80, 0.54, -0.80);
  ejectHousing.castShadow = true;
  head.add(ejectHousing);

  const ejectChute = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 12), gunMetalMat);
  ejectChute.rotation.z = -Math.PI / 2;
  ejectChute.position.set(0.94, 0.52, -0.80);
  head.add(ejectChute);

  const ejectPort = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 12), darkSteelMat);
  ejectPort.rotation.z = -Math.PI / 2;
  ejectPort.position.set(1.045, 0.52, -0.80);
  head.add(ejectPort);

  const ejectHood = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.26), appliqueMat);
  ejectHood.position.set(0.95, 0.64, -0.80);
  ejectHood.rotation.z = -0.30;
  head.add(ejectHood);

  // Rear-left hydraulic power drum and mounting straps
  const hydUnit = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 14), darkSteelMat);
  hydUnit.rotation.x = Math.PI / 2;
  hydUnit.position.set(-0.82, 0.54, -0.80);
  hydUnit.castShadow = true;
  head.add(hydUnit);

  [-0.90, -0.70].forEach(sz => {
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.05, 14), appliqueMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(-0.82, 0.54, sz);
    head.add(strap);
  });

  // Left roof armored optical fire-control sight with glowing lenses
  const sightBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.10, 14), darkSteelMat);
  sightBase.position.set(-0.56, 0.93, 0.14);
  head.add(sightBase);

  const sightHead = makeBeveledBox(0.28, 0.24, 0.32, darkSteelMat, 0.03, 2, 1.6);
  sightHead.position.set(-0.56, 1.08, 0.14);
  sightHead.castShadow = true;
  head.add(sightHead);

  const sightLensMain = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.05), glowTealMat);
  sightLensMain.position.set(-0.595, 1.09, 0.295);
  head.add(sightLensMain);

  const sightLensAux = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.05), glowAmberMat);
  sightLensAux.position.set(-0.475, 1.04, 0.295);
  head.add(sightLensAux);

  // Right roof ballistic tracking radar unit
  const radarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 0.10, 14), darkSteelMat);
  radarBase.position.set(0.58, 0.93, -0.18);
  head.add(radarBase);

  const radarGrp = new THREE.Group();
  radarGrp.position.set(0.58, 1.06, -0.18);
  radarGrp.rotation.x = -0.25;
  const radarBack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.20, 0.06), darkSteelMat);
  radarBack.position.z = -0.02;
  radarGrp.add(radarBack);
  const radarPanel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.04), radomeMat);
  radarPanel.position.z = 0.02;
  radarGrp.add(radarPanel);
  head.add(radarGrp);

  // High-angle elevating cradle, front armored mantlet shield, and fixed recoil cylinders
  const pitchGrp = new THREE.Group();
  pitchGrp.position.set(0, 0.78, 0.16);
  pitchGrp.rotation.x = -54 * Math.PI / 180;
  head.add(pitchGrp);

  [-1, 1].forEach(side => {
    const cradleSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.56), darkSteelMat);
    cradleSide.position.set(side * 0.27, -0.02, 0.06);
    pitchGrp.add(cradleSide);

    const recCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.46, 10), appliqueMat);
    recCyl.rotation.x = Math.PI / 2;
    recCyl.position.set(side * 0.23, -0.22, 0.35);
    pitchGrp.add(recCyl);

    const recCap = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.04, 10), darkSteelMat);
    recCap.rotation.x = Math.PI / 2;
    recCap.position.set(side * 0.23, -0.22, 0.59);
    pitchGrp.add(recCap);
  });

  const cradleBottom = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), darkSteelMat);
  cradleBottom.position.set(0, -0.24, 0.06);
  pitchGrp.add(cradleBottom);

  const mantletFrame = makeBeveledBox(0.60, 0.54, 0.14, armorMat, 0.035, 2, 1.8);
  mantletFrame.position.set(0, 0, 0.20);
  mantletFrame.castShadow = true;
  pitchGrp.add(mantletFrame);

  const mantletBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.14, 14), darkSteelMat);
  mantletBoot.rotation.x = Math.PI / 2;
  mantletBoot.position.set(0, 0, 0.28);
  pitchGrp.add(mantletBoot);

  // Recoiling 120mm short heavy mortar barrel, rear breech block, and recoil rods
  const barrelGrp = new THREE.Group();
  pitchGrp.add(barrelGrp);

  const breechBlock = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.34), darkSteelMat);
  breechBlock.position.set(0, 0, -0.19);
  breechBlock.castShadow = true;
  barrelGrp.add(breechBlock);

  const breechLock = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.30, 0.08), gunMetalMat);
  breechLock.position.set(0, 0, -0.38);
  barrelGrp.add(breechLock);

  const breechHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 10), appliqueMat);
  breechHandle.rotation.z = Math.PI / 2;
  breechHandle.position.set(0, 0.24, -0.24);
  barrelGrp.add(breechHandle);

  const barrelMain = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.235, 1.58, 14), gunMetalMat);
  barrelMain.rotation.x = Math.PI / 2;
  barrelMain.position.set(0, 0, 0.73);
  barrelMain.castShadow = true;
  barrelGrp.add(barrelMain);

  const barrelJacket = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.262, 0.62, 14), darkSteelMat);
  barrelJacket.rotation.x = Math.PI / 2;
  barrelJacket.position.set(0, 0, 0.60);
  barrelJacket.castShadow = true;
  barrelGrp.add(barrelJacket);

  const recoilYoke = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.12, 14), appliqueMat);
  recoilYoke.rotation.x = Math.PI / 2;
  recoilYoke.position.set(0, 0, 0.94);
  barrelGrp.add(recoilYoke);

  [-1, 1].forEach(side => {
    const yokeLug = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.12), darkSteelMat);
    yokeLug.position.set(side * 0.23, -0.22, 0.94);
    barrelGrp.add(yokeLug);

    const recRod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.52, 8), gunMetalMat);
    recRod.rotation.x = Math.PI / 2;
    recRod.position.set(side * 0.23, -0.22, 0.70);
    barrelGrp.add(recRod);
  });

  const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.16, 14), darkSteelMat);
  muzzleCollar.rotation.x = Math.PI / 2;
  muzzleCollar.position.set(0, 0, 1.44);
  muzzleCollar.castShadow = true;
  barrelGrp.add(muzzleCollar);

  const muzzleLip = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.042, 8, 14), gunMetalMat);
  muzzleLip.position.set(0, 0, 1.54);
  barrelGrp.add(muzzleLip);

  const muzzleBore = new THREE.Mesh(new THREE.CylinderGeometry(0.160, 0.160, 0.04, 14), darkSteelMat);
  muzzleBore.rotation.x = Math.PI / 2;
  muzzleBore.position.set(0, 0, 1.525);
  barrelGrp.add(muzzleBore);

  root.userData = {
    id: 'mortar120',
    label: '120mm 자동 박격포',
    head,
    pitchGrp,
    spinPart: null,
    slot: null,
    barrelGrp,
    recoil: 0
  };
  return root;
}

// ---------------- flak20 ----------------
export function buildFlak20Module() {
  const root = new THREE.Group();
  root.add(makeMountBase());

  const head = new THREE.Group();
  head.position.y = 0.16;
  root.add(head);

  // Armored lower carriage base and rear counterweight bustle
  const base = makeBeveledBox(1.04, 0.34, 1.00, armorMat, 0.05, 2, 2.0);
  base.position.set(0, 0.17, -0.02);
  head.add(base);

  const bustle = makeBeveledBox(0.76, 0.28, 0.30, appliqueMat, 0.04, 2, 1.8);
  bustle.position.set(0, 0.19, -0.58);
  head.add(bustle);

  // Left and right trunnion pedestal cheeks with bearing hubs
  [-0.43, 0.43].forEach(sx => {
    const cheek = makeBeveledBox(0.16, 0.54, 0.38, armorMat, 0.025, 2, 1.8);
    cheek.position.set(sx, 0.55, 0.04);
    head.add(cheek);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.20, 14), darkSteelMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(sx, 0.78, 0.04);
    hub.castShadow = true;
    head.add(hub);
  });

  // Elevating quad gun cradle (~20 deg elevation)
  const pitchGrp = new THREE.Group();
  pitchGrp.position.set(0, 0.78, 0.04);
  pitchGrp.rotation.x = -0.35;
  head.add(pitchGrp);

  const cradle = makeBeveledBox(0.68, 0.52, 0.76, armorMat, 0.05, 2, 2.0);
  cradle.position.set(0, 0.02, -0.02);
  pitchGrp.add(cradle);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.10), darkSteelMat);
  mantlet.position.set(0, 0.02, 0.37);
  mantlet.castShadow = true;
  pitchGrp.add(mantlet);

  const breechBlock = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.14), darkSteelMat);
  breechBlock.position.set(0, 0.02, -0.43);
  breechBlock.castShadow = true;
  pitchGrp.add(breechBlock);

  // Dual large side-mounted circular disc drum magazines with feed chutes
  [-1, 1].forEach(s => {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 12), darkSteelMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(s * 0.50, 0, 0);
    pitchGrp.add(axle);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.22, 18), appliqueMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(s * 0.67, 0.02, 0);
    drum.castShadow = true;
    pitchGrp.add(drum);

    const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.24, 16), appliqueMat);
    drumCap.rotation.z = Math.PI / 2;
    drumCap.position.set(s * 0.67, 0.02, 0);
    pitchGrp.add(drumCap);

    const drumHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.27, 14), darkSteelMat);
    drumHub.rotation.z = Math.PI / 2;
    drumHub.position.set(s * 0.67, 0.02, 0);
    pitchGrp.add(drumHub);

    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.18), darkSteelMat);
    chute.position.set(s * 0.46, 0.20, 0.12);
    chute.castShadow = true;
    pitchGrp.add(chute);
  });

  // 2x2 quad 20mm autocannon barrels with individual recoil groups and flash hiders
  const barrelGrps = [];
  const barrelOffsets = [
    [-0.14, 0.14],
    [0.14, 0.14],
    [-0.14, -0.10],
    [0.14, -0.10]
  ];
  barrelOffsets.forEach(([bx, by]) => {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.64, 12), darkSteelMat);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(bx, by, 0.68);
    shroud.castShadow = true;
    pitchGrp.add(shroud);

    const breechCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.10, 10), gunMetalMat);
    breechCap.rotation.x = Math.PI / 2;
    breechCap.position.set(bx, by, -0.51);
    pitchGrp.add(breechCap);

    const bg = new THREE.Group();
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, 1.56, 10), gunMetalMat);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(bx, by, 1.54);
    bbl.castShadow = true;
    bg.add(bbl);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.036, 0.06, 10), darkSteelMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(bx, by, 2.28);
    bg.add(collar);

    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.030, 0.24, 10), darkSteelMat);
    flashHider.rotation.x = Math.PI / 2;
    flashHider.position.set(bx, by, 2.42);
    flashHider.castShadow = true;
    bg.add(flashHider);

    pitchGrp.add(bg);
    barrelGrps.push(bg);
  });

  // Rigid 2x2 shroud tie-frame near front of cooling jackets
  [-0.10, 0.14].forEach(by => {
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.07), appliqueMat);
    hBar.position.set(0, by, 0.90);
    pitchGrp.add(hBar);
  });
  [-0.14, 0.14].forEach(bx => {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.07), appliqueMat);
    vBar.position.set(bx, 0.02, 0.90);
    pitchGrp.add(vBar);
  });

  // Electro-optical AA tracking sight on top-right of cradle and sensor mast on top-left
  const optNeck = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 0.28), darkSteelMat);
  optNeck.position.set(0.20, 0.29, -0.04);
  pitchGrp.add(optNeck);

  const opt = makeBeveledBox(0.26, 0.22, 0.36, darkSteelMat, 0.035, 2, 1.8);
  opt.position.set(0.20, 0.42, -0.02);
  pitchGrp.add(opt);

  const optLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.05), glowTealMat);
  optLens.position.set(0.20, 0.42, 0.165);
  pitchGrp.add(optLens);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.020, 0.28, 8), darkSteelMat);
  mast.position.set(-0.24, 0.40, -0.26);
  pitchGrp.add(mast);

  root.userData = {
    id: 'flak20',
    label: '20mm 4연장 대공포',
    head,
    pitchGrp,
    spinPart: null,
    slot: null,
    barrelGrps,
    recoils: [0, 0, 0, 0]
  };
  return root;
}
