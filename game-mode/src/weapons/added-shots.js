// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 잔해로 여는 부포 다섯의 탄: 중력·수명, 날아가는 모양, 앞을 겨누는 방법.
import { targeting } from '../tank/state-port.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOB, CRUISE } from './catalog.js';

export const ADDED_FLIGHT = {
  losat: { grav: 0, life: 1.15 }, mlrs: { grav: -LOB.mlrs.gravity, life: 4 }, autocannon30: { grav: -2.5, life: 1.05 },
  mortar120: { grav: -LOB.mortar120.gravity, life: 8 }, flak20: { grav: 0, life: 2 },
  tomahawk: { grav: 0, life: CRUISE.lifeS }, locaas: { grav: 0, life: CRUISE.lifeS }, locaasDart: { grav: 0, life: CRUISE.lifeS }, harop: { grav: 0, life: CRUISE.lifeS },
};
/** 앞을 겨누는 직사 무기. */
export const LEADS = new Set(['cram', 'kashtan', 'hmg', 'losat', 'autocannon30', 'flak20']);
export const lobSeconds = (lob, metres) => lob.baseS + metres * lob.perMetreS;

/** 원본 문법의 탄 모형을 지오메트리 하나로 합친다. 탄 한 발이 그리기 한 번이다. 색은 꼭짓점에 적는다. */
function oneMesh(model, material) {
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const part = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
    part.deleteAttribute('uv');
    const { r, g, b } = mesh.material.color, count = part.attributes.position.count, color = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.set([r, g, b], i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(color, 3));
    parts.push(part);
  });
  return new THREE.Mesh(mergeGeometries(parts), material);
}
const hull = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .5 });
const glow = color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
function streak(group, radius, tail, length, color, back) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, tail, length, 6).rotateX(Math.PI / 2), glow(color));
  mesh.position.z = back;
  group.add(mesh);
}

/** 순항탄: 몸체 한 메시와 이름이 `wing` 인 날개 한 메시. 날개는 비행 0.35초 뒤에 편다. */
function cruiseShape(group, kind, flare, back) {
  const model = targeting.roundModels?.[kind]?.();
  if (model) {
    const wing = model.getObjectByName('wing'), material = hull();
    wing.removeFromParent();
    const spread = oneMesh(wing, material);
    spread.name = 'wing';
    spread.scale.x = .05;
    group.add(oneMesh(model, material), spread);
  }
  streak(group, flare, .02, flare * 9, 0xffb861, back);
}

export const ADDED_SHAPES = {
  tomahawk(group) { cruiseShape(group, 'tomahawk', .16, -2.2); },
  locaas(group) { cruiseShape(group, 'locaas', .14, -1.6); },
  locaasDart(group) { cruiseShape(group, 'locaasDart', .08, -.75); },
  harop(group) { cruiseShape(group, 'harop', .09, -1.1); },
  losat(group) { if (targeting.roundModels) group.add(oneMesh(targeting.roundModels.losat(), hull())); streak(group, .14, .02, 6.5, 0xfff1a8, -4); },
  mlrs(group) { if (targeting.roundModels) group.add(oneMesh(targeting.roundModels.mlrs(), hull())); streak(group, .11, .02, 2.1, 0xff9f1c, -1.6); },
  autocannon30(group) {
    group.add(new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, 2.4, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a })));
  },
  mortar120(group) {
    group.add(new THREE.Mesh(new THREE.CapsuleGeometry(.2, .55, 3, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a6a4a })));
    streak(group, .12, .02, 1.6, 0xff8c2b, -1.2);
  },
  flak20(group) {
    group.add(new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.8, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8f0ff })));
  },
};
