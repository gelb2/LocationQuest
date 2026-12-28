// 정본: [유닛의 그림자](../../../../design/BATTLE-CANON.md#유닛의-그림자) · 안내: [그림자 도형](../../../README.md#그림자-도형)
// 내 전차, 호위전차, 부포, 강하 컨테이너의 그림자 도형을 지어 game-map/src/battle/shadow-own.json 에 적는다. 이들의 모형은 코드가 만들므로 게임을 불러 읽는다.
// 쓰기: node game-mode/tools/unit-factory/shades/own.mjs [이름 …]. 이름은 tank, escort, pod, door 와 부포의 무기 id 다.
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Matrix4, Vector3 } from 'three';
import { loadGame } from '../../../../game-map/src/battle-game.fixture.mjs';
import { moduleBones, tankBones } from '../../../../game-map/src/battle/shadow-own-bones.js';
import { shades } from '../../../../game-map/src/shared/draw-rules.js';
import { line, pack, rowsOf, save, suns } from './make.mjs';
import { shrink } from './shrink.mjs';

const store = new URL('../../../../game-map/src/battle/shadow-own.json', import.meta.url);
const { mode } = await loadGame(), hull = await mode('tank/hull.js'), { createWeaponModule } = await mode('tank/modules.js');
const { buildEscortTankMesh, escortMoves } = await mode('escort/mesh.js'), { createMolotDrop } = await mode('escort/molot.js'), { SECONDARY_IDS } = await mode('weapons/catalog.js');

/** 지금 그림자를 드리우는 부품의 세모 [x, y, z, 무리] 셋. 가장 긴 변이 `least` m 보다 짧은 부품은 뺀다. `skip` 은 이 그림자에 들지 않는 물체다. */
export function facesOf(bones, { skip = new Set(), least = 0 } = {}) {
  const names = Object.keys(bones), objects = Object.values(bones), out = [], v = new Vector3(), way = new Matrix4(), one = new Matrix4();
  objects[0].updateWorldMatrix(true, true);
  (function walk(node, bone) {
    if (skip.has(node) || node !== objects[0] && !node.visible || node.userData.isHitProxy || node.userData.isBlurDisk) return;
    const own = objects.indexOf(node), at = own < 0 ? bone : own;
    if (node.isMesh && node.castShadow && node.material.visible) {
      const { index, attributes: { position } } = node.geometry, count = index?.count ?? position.count, back = objects[at].matrixWorld.clone().invert();
      for (let copy = 0; copy < (node.isInstancedMesh ? node.count : 1); copy++) {
        way.multiplyMatrices(back, node.matrixWorld);
        if (node.isInstancedMesh) { node.getMatrixAt(copy, one); way.multiply(one); }
        const faces = [], low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate();
        for (let i = 0; i < count; i += 3) faces.push([0, 1, 2].map(k => { v.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(way); low.min(v); high.max(v); return [v.x, v.y, v.z, at]; }));
        const { x, y, z } = high.sub(low);
        if (Math.max(x, y, z) >= least) out.push(...faces);
      }
    }
    for (const child of node.children) walk(child, at);
  })(objects[0], 0);
  return { names, faces: out };
}
/** 꼭짓점을 `cell` m 칸으로 모아, 사라지는 세모와 겹치는 세모를 뺀다. 부품이 수만 개의 세모로 된 모형을 줄이기 좋은 크기로 먼저 낮춘다. */
function gathered(faces, cell) {
  const seen = new Set();
  return faces.map(face => face.map(([x, y, z, bone]) => [...[x, y, z].map(value => Math.round(value / cell) * cell), bone])).filter(face => {
    const keys = face.map(String), key = [...keys].sort().join('|');
    return new Set(keys).size === 3 && !seen.has(key) && seen.add(key);
  });
}
/** 견주는 자세. 둘째 자세는 포탑과 포신을 돌린다. */
export function viewsOf(bones) {
  const objects = Object.values(bones), turns = [[bones.turret ?? bones.turretYaw, 'y', 1.1], [bones.gun ?? bones.gunPitch, 'x', -.15], [bones.head, 'y', .9], [bones.radar ?? bones.radarRig, 'y', .7]].filter(([object]) => object);
  const look = () => { objects[0].updateWorldMatrix(true, true); const back = objects[0].matrixWorld.clone().invert(); return objects.map(each => rowsOf(back.clone().multiply(each.matrixWorld))); };
  const still = look();
  for (const [object, axis, by] of turns) object.rotation[axis] += by;
  const turned = look();
  for (const [object, axis, by] of turns) object.rotation[axis] -= by;
  look();
  return suns.flatMap(sun => (turns.length ? [still, turned] : [still]).map(pose => [pose, sun]));
}
/** 이름마다 [무리, 가까운 도형과 먼 도형의 세모 수, 빼는 물체]. */
export function own() {
  const escort = buildEscortTankMesh(), { pods: [pod] } = createMolotDrop({ tanks: [escort], center: hull.tankRoot.position, ground: {}, posts: [{ slot: undefined, angle: 0 }] }), bands = [];
  escort.root.traverse(object => { if (object.userData.band) bands.push(object); });
  const list = {
    tank: [tankBones(hull), shades.player, shades.far, new Set()],
    escort: [{ root: escort.root, ...Object.fromEntries(escortMoves.map(name => [name, escort[name]])) }, shades.near - shades.gun, shades.far, new Set([escort.shoeMesh, escort.halo, escort.flash, escort.slotRing, escort.slotMount, ...bands])],
    pod: [{ root: pod.root }, shades.piece - shades.door, shades.far, new Set(pod.nozzles.map(({ flame }) => flame))],
    door: [{ root: pod.frontDoor }, shades.door, shades.gunFar, new Set([pod.stencilPlate])],
  };
  for (const id of SECONDARY_IDS) list[id] = [moduleBones(createWeaponModule(id)), shades.gun, shades.gunFar, new Set()];
  return list;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // 부포는 작아 큰 칸으로 맞추면 다른 칸 나눔에서 어긋난다. 절반 크기의 칸으로 맞춘다.
  const all = own(), asked = process.argv.slice(2);
  for (const id of asked.length ? asked : Object.keys(all)) {
    const began = Date.now(), [bones, most, few, skip] = all[id], { names, faces } = facesOf(bones, { skip }), views = viewsOf(bones);
    const small = most === shades.gun, texel = small ? .06 : .12;
    const start = gathered(facesOf(bones, { skip, least: texel }).faces, small ? .03 : .05), near = shrink(start, most, views, { target: faces, texel }), far = shrink(near.shape, few, views, { target: faces });
    const kept = existsSync(store) ? JSON.parse(readFileSync(store)) : {};
    kept[id] = { bones: names, near: pack(near.shape), far: pack(far.shape) };
    save(store, kept);
    console.log(id, `${faces.length}개 → ${start.length}개 →`, '가까운 그림자', line(kept[id].near, near.share), '먼 그림자', line(kept[id].far, far.share), Math.round((Date.now() - began) / 1000) + '초');
  }
  process.exit(0);
}
