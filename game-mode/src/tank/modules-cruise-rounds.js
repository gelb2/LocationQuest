// 정본: [순항미사일](../../../design/BATTLE-CANON.md#순항미사일)
// 순항탄 네 종류의 모형. 앞이 +z 이고 이름이 `wing` 인 날개 한 장은 비행 중에 편다. 발사대와 날아가는 탄이 함께 쓴다.
import * as THREE from '../compat/three.js';
import { appliqueMat, darkSteelMat, glowTealMat, gunMetalMat } from './materials.js';
import { missileMat, radomeMat } from './modules-shared.js';

const redBand = new THREE.MeshStandardMaterial({ color: 0xb8342a, roughness: .5, metalness: .3 });
const yellowBand = new THREE.MeshStandardMaterial({ color: 0xd9b23a, roughness: .5, metalness: .3 });

function part(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}
const tube = (front, rear, length, segments = 12) => new THREE.CylinderGeometry(front, rear, length, segments).rotateX(Math.PI / 2);
function wing(group, geometry, material, y, z) {
  part(group, geometry, material, 0, y, z).name = 'wing';
}
/** 뒤의 십자 꼬리날개. */
function tail(group, span, chord, z, material) {
  part(group, new THREE.BoxGeometry(span, .02, chord), material, 0, 0, z);
  part(group, new THREE.BoxGeometry(.02, span, chord), material, 0, 0, z);
}

/** 길이 3.0, 반지름 0.18 의 무광 진회색 원통과 둥근 노즈콘, 붉은·노란 띠. */
export function makeTomahawkRound() {
  const round = new THREE.Group();
  part(round, tube(.18, .18, 2.6), missileMat, 0, 0, -.2);
  part(round, new THREE.SphereGeometry(.18, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 2.2), radomeMat, 0, 0, 1.1);
  part(round, tube(.184, .184, .09), redBand, 0, 0, .86);
  part(round, tube(.184, .184, .09), yellowBand, 0, 0, .68);
  part(round, tube(.13, .11, .14), darkSteelMat, 0, 0, -1.56);
  tail(round, .62, .26, -1.34, darkSteelMat);
  wing(round, new THREE.BoxGeometry(1.8, .035, .32), appliqueMat, -.02, -.05);
  return round;
}

/** 각진 스텔스 모체. */
export function makeLOCAASCarrier() {
  const round = new THREE.Group();
  part(round, new THREE.BoxGeometry(.36, .24, 1.5), missileMat);
  part(round, new THREE.ConeGeometry(.22, .55, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1.15, .78, 1), appliqueMat, 0, 0, 1.02);
  part(round, new THREE.BoxGeometry(.2, .06, 1.1), darkSteelMat, 0, .14, -.05);
  part(round, new THREE.BoxGeometry(.18, .05, .05), glowTealMat, 0, .02, .76);
  part(round, new THREE.BoxGeometry(.04, .34, .3), darkSteelMat, -.15, .18, -.62).rotation.z = .5;
  part(round, new THREE.BoxGeometry(.04, .34, .3), darkSteelMat, .15, .18, -.62).rotation.z = -.5;
  wing(round, new THREE.BoxGeometry(1.5, .03, .28), appliqueMat, .04, -.1);
  return round;
}

/** 소형 터보젯 자탄. */
export function makeLOCAASDart() {
  const round = new THREE.Group();
  part(round, tube(.085, .085, .62, 8), gunMetalMat);
  part(round, new THREE.ConeGeometry(.085, .22, 8).rotateX(Math.PI / 2), radomeMat, 0, 0, .42);
  tail(round, .28, .14, -.27, darkSteelMat);
  wing(round, new THREE.BoxGeometry(.62, .02, .14), appliqueMat, 0, .02);
  return round;
}

/** 삼각 델타익의 자폭 기체. */
export function makeHAROPRound() {
  const round = new THREE.Group();
  part(round, tube(.1, .12, 1.15, 8), missileMat);
  part(round, new THREE.SphereGeometry(.1, 8, 6), darkSteelMat, 0, 0, .6);
  part(round, new THREE.BoxGeometry(.05, .03, .05), glowTealMat, 0, -.07, .66);
  part(round, new THREE.BoxGeometry(.03, .26, .2), appliqueMat, 0, .16, -.46);
  const delta = new THREE.Shape();
  delta.moveTo(-.78, -.5);
  delta.lineTo(.78, -.5);
  delta.lineTo(0, .42);
  delta.closePath();
  wing(round, new THREE.ExtrudeGeometry(delta, { depth: .03, bevelEnabled: false }).rotateX(Math.PI / 2), appliqueMat, .02, -.05);
  return round;
}
