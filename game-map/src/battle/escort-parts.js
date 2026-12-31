// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 호위전차와 강하 컨테이너의 부품을 거리 단계마다 한 도형으로 잇고, 그림판으로 찍을 조각을 세운다. 부른 뒤에는 원래 물체들에 그리는 메쉬가 남지 않는다.
import * as T from 'three';
import { shtoraLensMat } from '../../../game-mode/src/tank/hull.js';
import { escortMoves } from '../../../game-mode/src/escort/mesh.js';
import { coarse } from '../render/coarse.js';
import { join, settled, strip } from './escort-shape.js';
import { made as baked, slimmed } from './escort-slim.js';
import { fuse } from '../render/merge.js';
import { standing } from '../render/standing.js';

/** 거리 단계의 수와, 먼 단계의 렌즈에서 한자리에 모으는 폭(m). */
const stages = 3, lensGrain = .06;
const loopSamples = 512;
/** 궤도의 윗줄에서 판이 흙받이(높이 1.31~1.49m, 앞뒤 3.6m)에 잠기는 자리. 고리가 이 높이 위이고 앞뒤로 이 안이면 판 전체가 흙받이와 띠 속이라 어느 카메라에서도 보이지 않는다. */
const sunk = { above: 1.29, within: 2.85 };
/** 기체의 길이(m). 단계를 고르는 화소와 그림판의 배율이 여기에서 정해진다. */
export const tankLong = 8, podLong = 9.2;

/** 한 덩이를 합쳐 단계의 도형 `tiers` 와 찍을 부품 `parts` 를 준다. 그림자는 shadow-own.js 의 도형이 드리우므로 합치기 전에 끈다. `boneOf` 는 메시가 든 무리의 번호, `texts` 는 단계마다의 구운 목록(escort-slim.js)이다. */
function melt(fused, root, moves, boneOf, texts, options, compact = true) {
  root.traverse(object => { object.castShadow = false; });
  const made = fuse(root, { moves, fused, ...options }), other = made.find(mesh => mesh.material !== fused.material && mesh.material !== fused.gear);
  if (other) throw new Error('호위전차의 재질 하나가 합쳐지지 않았습니다: ' + other.material.type);
  const full = made.map(({ geometry }) => geometry), levels = Array.from({ length: stages }, (_, tier) => slimmed(full, texts?.[tier]));
  const parts = made.map((object, i) => ({ object, bone: boneOf(object), levels: levels.map(shapes => shapes[i]) }));
  return { parts, tiers: levels.map(shapes => join(shapes.map((geometry, i) => ({ geometry, bone: parts[i].bone })), 'fused', compact)) };
}
/** 물체 하나를 모든 단계에서 그대로 찍을 부품. */
const whole = object => ({ object, levels: Array(stages).fill(object.geometry) });
/** `frame` 의 좌표에 부품을 세워 그림판이 찍을 조각을 만든다. 찍는 것은 그림판으로 바뀌는 자리에서 보이던 단계다. */
function shotOf(name, frame, parts, length) {
  const kept = parts.filter(({ levels }) => (levels.at(-1).index ?? levels.at(-1).attributes.position).count);
  return { name, meshes: standing({ frame, parts: kept }, stages - 1), length };
}

/** 궤도판의 두 옆 끝에 1.2~1.6cm 로 깎은 모서리를 편다. 가장 가까운 카메라(9m)에서 한 화소쯤이고, 판 하나의 삼각형이 76개에서 36개로 준다. 옆 끝의 정점을 바로 안쪽 테두리의 자리로 넓히고 넓이가 없어진 면을 뺀다. */
function squared(geometry) {
  const { attributes: { position }, index } = geometry, points = Array.from({ length: position.count }, (_, i) => new T.Vector3().fromBufferAttribute(position, i));
  const end = points.reduce((most, { x }) => Math.max(most, Math.abs(x)), 0), rims = points.filter(({ x }) => Math.abs(x) < end - .005), order = [];
  const wide = points.map(point => {
    const near = rims.filter(({ x }) => x * point.x > 0).reduce((best, rim) => rim.distanceToSquared(point) < best.distanceToSquared(point) ? rim : best);
    return new T.Vector3(Math.sign(point.x) * end, near.y, near.z);
  });
  wide.forEach(({ x, y, z }, i) => position.setXYZ(i, x, y, z));
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map(k => index.getX(i + k)), [a, b, c] = corners.map(corner => wide[corner]);
    if (a.distanceTo(b) > 1e-4 && b.distanceTo(c) > 1e-4 && c.distanceTo(a) > 1e-4) order.push(...corners);
  }
  geometry.setIndex(order);
  return geometry;
}

/** 네 대가 같은 모양이므로 첫째 것을 합쳐 네 번 그린다. 부포는 네 종이 저마다 한 대다. `moduleRow` 는 부포의 무리가 표에서 시작하는 줄, `moduleBones` 는 한 문이 쓰는 줄의 수다. `slims` 는 구운 목록이고, 굽는 도구만 비워 넘긴다. */
export function tankParts({ tanks, fused, moduleRow, moduleBones, slims = baked }) {
  const [first] = tanks, { chassis, turretYaw } = first, turret = escortMoves.indexOf('turretYaw');
  const local = (mesh, anchor) => anchor.worldToLocal(mesh.getWorldPosition(new T.Vector3()));
  first.root.position.set(0, 0, 0); first.root.rotation.set(0, 0, 0);
  first.root.updateWorldMatrix(true, true);
  const wheels = new Map(first.wheels.map(({ mesh, side, radius }) => { const { y, z } = local(mesh, chassis); return [mesh, { y, z, k: side / radius }]; }));
  const bands = [];
  let lens;
  first.root.traverse(object => { if (object.userData.band) bands.push(object); if (object.material === shtoraLensMat) lens = object; });
  const bandShape = join(bands.map(mesh => ({ geometry: settled(mesh, chassis), bone: 0 })), 'paint', true);
  bandShape.setAttribute('side', new T.Float32BufferAttribute(bands.flatMap(mesh => Array(mesh.geometry.attributes.position.count).fill(mesh.userData.band)), 1));
  const lensRaw = join([{ geometry: settled(lens, turretYaw), bone: turret }], 'paint');
  const lensShape = join([{ geometry: lensRaw, bone: turret }], 'paint', true);
  const lensFar = join([{ geometry: coarse(lensRaw, lensGrain), bone: turret }], 'paint', true);
  lensRaw.dispose();
  const halo = { at: local(first.halo, turretYaw), wide: first.halo.getWorldScale(new T.Vector3()).x, map: first.halo.material.map };
  const { color, opacity } = first.slotRing.material, ring = { shape: settled(first.slotRing, turretYaw), hue: color, share: opacity };
  const body = melt(fused, first.root, new Set(escortMoves.map(name => first[name])), mesh => escortMoves.indexOf(mesh.parent.name), slims.body,
    { wheels, leave: new Set([first.shoeMesh, first.halo, first.flash, first.slotRing, first.slotMount, lens, ...bands]) });

  const mounts = tanks.map(({ slotMod }) => slotMod ? [slotMod, slotMod.userData.head, slotMod.userData.spinPart, slotMod.userData.barrelGrp, ...slotMod.userData.barrelGrps ?? []].filter(Boolean) : []);
  if (mounts.some(list => list.length > moduleBones)) throw new Error('부포의 움직이는 무리가 자리보다 많습니다');
  const guns = mounts.map((list, i) => {
    if (!list.length) return;
    const [mod, ...moves] = list, seat = mod.parent;
    mod.removeFromParent();
    const made = melt(fused, mod, new Set(moves), mesh => moduleRow + i * moduleBones + list.indexOf(mesh.parent), slims[mod.userData.id]);
    seat.add(mod);
    return made;
  });

  // 차체에는 포탑이 돌지 않는 것만, 포탑에는 첫째 부포의 받침까지 담는다. 받침은 네 종이 같다. 부포의 도는 부분만 종류마다 따로 찍는다.
  const onChassis = ({ bone }) => bone === 0, isMount = i => ({ object }) => object.parent === mounts[i][0];
  const shots = [
    shotOf('chassis', chassis, [...body.parts.filter(onChassis), ...bands.map(whole)], tankLong),
    shotOf('turret', turretYaw, [...body.parts.filter(part => !onChassis(part)), whole(lens), ...guns[0]?.parts.filter(isMount(0)) ?? []], tankLong),
    ...guns.flatMap((gun, i) => gun ? [shotOf('gun' + i, mounts[i][1], gun.parts.filter(part => !isMount(i)(part)), tankLong)] : []),
  ];

  // 궤도 고리 한 바퀴의 자리와 기울기. 궤도판의 행렬을 프레임마다 짜지 않고 셰이더가 읽는다.
  const { segs, totalLen } = first, loop = new Float32Array(loopSamples * 4);
  for (let i = 0; i < loopSamples; i++) {
    const along = i / loopSamples * totalLen, seg = segs.find(each => along >= each.start && along <= each.start + each.len) ?? segs[0], share = (along - seg.start) / (seg.len || 1);
    loop.set([seg.a[0] + (seg.b[0] - seg.a[0]) * share, seg.a[1] + (seg.b[1] - seg.a[1]) * share, Math.cos(seg.ang), -Math.sin(seg.ang)], i * 4);
  }
  const still = { matrixWorld: new T.Matrix4() }, plate = join([{ geometry: squared(settled({ geometry: first.shoeMesh.geometry, ...still }, still)), bone: 0 }], 'paint', true);
  // 판은 고리의 한 칸 안에서만 움직이고 그 뒤는 다음 칸의 판이 잇는다(escort-draw.js 의 `plates`). 그래서 늘 흙받이 속인 칸에는 판을 두지 않는다.
  const slots = first.shoes.length / 2, hidden = Array.from({ length: slots }, (_, slot) => {
    for (let i = Math.floor(slot / slots * loopSamples); i <= Math.ceil((slot + 1) / slots * loopSamples); i++) { const at = i % loopSamples * 4; if (loop[at + 1] < sunk.above || Math.abs(loop[at]) > sunk.within) return false; }
    return true;
  });
  const shown = first.shoes.map(({ phase, side }) => [Math.round(phase * slots), side]).filter(([slot]) => !hidden[slot]);
  plate.setAttribute('link', new T.InstancedBufferAttribute(new Float32Array(tanks.flatMap(() => shown.flat())), 2));

  tanks.forEach((tank, i) => {
    strip(tank.root, new Set([...escortMoves.map(name => tank[name]), tank.slotMount, ...mounts[i]]));
    tank.updateShoes = () => {};
    tank.wheels.length = 0;
  });
  return { body, guns, mounts, shots, bandShape, lensTiers: [lensShape, lensFar], halo, ring, turret, shoes: { plate, count: shown.length, slots, loop, loopSamples, totalLen } };
}

/** 컨테이너는 몸통과 문이 무리 둘이다. */
export function podParts({ pods, fused, slims = baked }) {
  const [pod] = pods;
  for (const part of [pod.root, pod.frontDoor]) { part.position.set(0, 0, 0); part.rotation.set(0, 0, 0); part.updateWorldMatrix(true, true); }
  const flames = pod.nozzles.map(({ flame }) => flame), flame = { shapes: flames.map(each => settled(each, pod.root)), hue: flames[0].material.color };
  const stencil = join([{ geometry: settled(pod.stencilPlate, pod.frontDoor), bone: 1 }], 'paint', true), stencilPaint = pod.stencilPlate.material;
  const hull = melt(fused, pod.root, new Set(), () => 0, slims.pod, { leave: new Set(flames) }, false), door = melt(fused, pod.frontDoor, new Set(), () => 1, slims.door, { leave: new Set([pod.stencilPlate]) }, false);
  const shots = [shotOf('pod', pod.root, hull.parts, podLong), shotOf('door', pod.frontDoor, [...door.parts, whole(pod.stencilPlate)], podLong)];
  for (const { root, frontDoor } of pods) for (const part of [root, frontDoor]) strip(part, new Set());
  return { hull, door, tiers: hull.tiers.map((geometry, i) => join([{ geometry }, { geometry: door.tiers[i] }], 'fused', true)), stencil, stencilPaint, flame, shots };
}
