// 시험실에서 호위전차 HT-01 과 몰로트 컨테이너를 세우고 네 기의 강하를 돌려 본다. 시안 페이지에서만 쓴다.
import { scene } from '../scene.js';
import { tankRoot } from '../tank/hull.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { buildingGap, buildingsNear } from '../world/buildings.js';
import { buildEscortTankMesh, idleEscortTank } from './mesh.js';
import { escortPosts } from './landing.js';
import { buildMolotDropPod, createMolotDrop } from './molot.js';

const slots = [['agl', '유탄발사기'], ['kashtan', '카쉬탄'], ['cram', 'C-RAM'], ['hmg', '2연장 중기관총']];
const stand = { x: 0, z: 26 };
let tanks, pod, drop, shown = [], ready = [];

const ground = {
  ready: () => true,
  height: (x, z) => sampleTerrainHeight(x, z),
  water: () => 0,
  buildings(x, z, reach) {
    let count = 0;
    for (const b of buildingsNear(x, z, reach)) if (b.state === 'intact' && buildingGap(b, x, z) <= reach) count++;
    return count;
  },
};
function make() {
  if (tanks) return;
  tanks = escortPosts.map(({ slot }) => buildEscortTankMesh(slot));
  pod = buildMolotDropPod();
  drop = createMolotDrop({ tanks, center: tankRoot.position, ground, onReady: index => ready.push(index) });
  for (const object of [pod.root, ...tanks.map(tank => tank.root), ...drop.pods.flatMap(each => [each.root, each.frontDoor])]) { object.visible = false; scene.add(object); }
}
export function clearExhibit() {
  if (!tanks) return;
  drop.clear();
  ready = [];
  for (const root of [pod.root, ...tanks.map(tank => tank.root)]) root.visible = false;
  shown = [];
}
function put(root) {
  clearExhibit();
  root.position.set(stand.x, sampleTerrainHeight(stand.x, stand.z), stand.z);
  root.rotation.set(0, .5, 0);
  root.visible = true;
  shown = [root];
  return root;
}
export const escortExhibits = [
  ...slots.map(([id, name], i) => ({ id: 'ht01-' + id, label: `호위전차 HT-01 (${name})`, show() { make(); return put(tanks[i].root); } })),
  { id: 'molot', label: '몰로트 강하 컨테이너', show() { make(); return put(pod.root); } },
  { id: 'molot-drop', label: '호위전차 네 대 강하', show() { make(); clearExhibit(); drop.deploy(); return tankRoot; }, still: true },
];
/** 검수용 자리. */
export const escortStage = { get tanks() { make(); return tanks; }, get pod() { make(); return pod; }, get drop() { make(); return drop; }, get ready() { return ready; } };

export function stepExhibit(ts, dt) {
  if (!tanks) return;
  drop.update(dt);
  for (const each of drop.pods) for (const { flame } of each.nozzles) flame.material.opacity = each.burn;
  const pulse = 1.48 + Math.sin(ts * .0026) * .18 + Math.sin(ts * .0113) * .04;
  for (const tank of tanks) if (tank.root.visible) idleEscortTank(tank, dt, pulse);
}
