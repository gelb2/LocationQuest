// 정본: [무장고](../../../../design/BATTLE-CANON.md#무장고)
// 각진 발사관 네 칸과 앞뒤 마개. 네 칸이 도형을 나눠 쓴다.
import * as THREE from '../../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, gunMetalMat } from '../materials.js';
import { missileMat } from '../modules-shared.js';

function chamferedTube(size, chamfer, length) {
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

export function losatCells(pitchGrp) {
  // Shared geometries for the 4 angular square-section launch tubes
  const tubeGeo = chamferedTube(0.26, 0.032, 2.22);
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
}
