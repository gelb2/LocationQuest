// 정본: [순항미사일](../../../design/BATTLE-CANON.md#순항미사일)
// 순항미사일 발사대 셋의 조립. `barrelGrps` 는 관 속의 탄이고, 쏘면 숨었다가 재장전 끝에 밀려 나온다.
// 관의 입과 든 각은 weapons/cruise-fire.js 의 `TUBES` 와 같다.
import * as THREE from '../compat/three.js';
import { appliqueMat, armorMat, darkSteelMat, glowAmberMat, glowRedMat, glowTealMat, gunMetalMat, makeBeveledBox } from './materials.js';
import { makeMountBase } from './modules-shared.js';
import { makeHAROPRound, makeLOCAASCarrier, makeTomahawkRound } from './modules-cruise-rounds.js';

const up = new THREE.Vector3(0, 1, 0);

function part(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}
function box(group, w, h, d, material, x, y, z) {
  const mesh = makeBeveledBox(w, h, d, material, Math.min(w, h, d) * .18, 1, 1.8);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}
/** 두 점을 잇는 둥근 막대. */
function strut(group, [ax, ay, az], [bx, by, bz], radius, material) {
  const along = new THREE.Vector3(bx - ax, by - ay, bz - az), length = along.length();
  const mesh = part(group, new THREE.CylinderGeometry(radius, radius, length, 8), material, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  mesh.quaternion.setFromUnitVectors(up, along.normalize());
}
/** 받침, 포탑, 그리고 `degrees` 만큼 든 발사대 자리. */
function mount(width, depth, pivot, degrees) {
  const root = new THREE.Group();
  root.add(makeMountBase());
  const head = new THREE.Group();
  head.position.y = .16;
  root.add(head);
  part(head, new THREE.CylinderGeometry(.58, .62, .18, 16), armorMat, 0, .09, 0);
  box(head, width, .22, depth, appliqueMat, 0, .26, -.08);
  const pitchGrp = new THREE.Group();
  pitchGrp.position.set(...pivot);
  pitchGrp.rotation.x = -THREE.MathUtils.degToRad(degrees);
  head.add(pitchGrp);
  return { root, head, pitchGrp };
}
/** 앞이 열린 각형 관. `z0`~`z1` 이 길이고 뒤는 막는다. */
function container(group, x, width, height, z0, z1) {
  const length = z1 - z0, middle = (z0 + z1) / 2, wall = .045;
  box(group, width, wall, length, armorMat, x, height / 2, middle);
  box(group, width, wall, length, armorMat, x, -height / 2, middle);
  box(group, wall, height, length, armorMat, x - width / 2, 0, middle);
  box(group, wall, height, length, armorMat, x + width / 2, 0, middle);
  box(group, width, height, wall, darkSteelMat, x, 0, z0);
  for (const z of [z0 + .25, z1 - .1]) {
    box(group, width + .06, .05, .12, darkSteelMat, x, height / 2 + .03, z);
    box(group, width + .06, .05, .12, darkSteelMat, x, -height / 2 - .03, z);
  }
}
/** 관 속의 탄 하나. 날개는 접은 채로 있다. */
function loaded(pitchGrp, round, x, z, scale = 1) {
  const group = new THREE.Group(), model = round();
  model.getObjectByName('wing').scale.x = .05;
  model.position.set(x, 0, z);
  model.scale.setScalar(scale);
  group.add(model);
  pitchGrp.add(group);
  return group;
}
const dressed = (root, id, label, head, pitchGrp, barrelGrps, roundsM) => {
  root.userData = { id, label, head, pitchGrp, spinPart: null, slot: null, barrelGrps, roundsM };
  return root;
};

/** 유압 피스톤 둘로 든 대형 둥근 발사관과 배기 디플렉터. */
export function buildTomahawkModule() {
  const { root, head, pitchGrp } = mount(1.02, 1.5, [0, .95, -.5], 52);
  // 관은 살 열두 장이다. 앞이 열려 있어 둥근 노즈콘이 보인다.
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    part(pitchGrp, new THREE.BoxGeometry(.165, .05, 3.3), armorMat, Math.cos(a) * .3, Math.sin(a) * .3, .35).rotation.z = a + Math.PI / 2;
  }
  for (const z of [-1.2, -.1, 1.15, 1.94]) part(pitchGrp, new THREE.TorusGeometry(.325, .035, 6, 16), darkSteelMat, 0, 0, z);
  part(pitchGrp, new THREE.CylinderGeometry(.31, .31, .08, 16).rotateX(Math.PI / 2), darkSteelMat, 0, 0, -1.3);
  box(pitchGrp, .14, .12, .3, darkSteelMat, .36, .16, 1.2);
  part(pitchGrp, new THREE.BoxGeometry(.08, .06, .02), glowRedMat, .36, .16, 1.36);
  for (const x of [-.4, .4]) {
    strut(head, [x, .3, .55], [x, .85, .3], .085, darkSteelMat);
    strut(head, [x, .85, .3], [x * .8, 1.4, .05], .052, gunMetalMat);
    box(head, .14, .8, .24, armorMat, x, .68, -.5);
  }
  box(head, .95, .07, .62, darkSteelMat, 0, .16, -1.3).rotation.x = .7;
  part(head, new THREE.BoxGeometry(.3, .07, .04), glowAmberMat, 0, .3, .68);
  return dressed(root, 'tomahawk', '토마호크 순항미사일', head, pitchGrp, [loaded(pitchGrp, makeTomahawkRound, 0, .6)], .7);
}

/** 각진 대형 사각 컨테이너. */
export function buildLOCAASModule() {
  const { root, head, pitchGrp } = mount(1.12, 1.3, [0, .9, -.2], 50);
  container(pitchGrp, 0, .82, .62, -1.05, 1.2);
  box(pitchGrp, .6, .1, 1.2, appliqueMat, 0, .38, -.1);
  box(pitchGrp, .16, .16, .24, darkSteelMat, .52, .12, .8);
  part(pitchGrp, new THREE.BoxGeometry(.1, .08, .02), glowTealMat, .52, .12, .93);
  for (const x of [-.5, .5]) {
    box(head, .14, .72, .42, armorMat, x, .66, -.2);
    strut(head, [x, .3, .42], [x, .95, .12], .055, gunMetalMat);
  }
  return dressed(root, 'locaas', 'LOCAAS 분열 미사일', head, pitchGrp, [loaded(pitchGrp, makeLOCAASCarrier, 0, .22)], .7);
}

/** 3연장 각형 드론 컨테이너. */
export function buildHAROPModule() {
  const { root, head, pitchGrp } = mount(1.5, 1.05, [0, .85, -.1], 45);
  const barrelGrps = [];
  for (const x of [-.58, 0, .58]) {
    container(pitchGrp, x, .52, .46, -.9, .92);
    // 접은 날개가 칸에 들어가게 0.8 배로 싣는다.
    barrelGrps.push(loaded(pitchGrp, makeHAROPRound, x, .22, .8));
  }
  box(pitchGrp, 1.72, .08, .34, appliqueMat, 0, -.29, -.35);
  for (const x of [-.8, .8]) box(head, .1, .64, .3, armorMat, x, .6, -.15);
  strut(head, [0, .3, .4], [0, .68, .2], .08, gunMetalMat);
  part(head, new THREE.CylinderGeometry(.025, .025, .6, 6), gunMetalMat, -.62, .66, -.55);
  part(head, new THREE.SphereGeometry(.06, 8, 6), glowTealMat, -.62, .98, -.55);
  return dressed(root, 'harop', 'HAROP 자폭 드론', head, pitchGrp, barrelGrps, .6);
}
