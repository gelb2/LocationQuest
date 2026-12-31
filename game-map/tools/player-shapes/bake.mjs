// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 내 전차와 부포 열 종의 단계별 삼각형 목록(game-map/src/battle/player-shape.json)을 굽는다. 전차나 부포의 모양을 고치면 다시 굽는다.
// 사용: node game-map/tools/player-shapes/bake.mjs [본 것을 적은 파일]   파일이 있으면 다시 보지 않고 줄이기만 한다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { mode } from '../../src/battle-unit-stock.fixture.mjs';
import { printOf } from './print.mjs';
import { simplify } from './simplify.mjs';
import { dice, shareOf, watch } from './views.mjs';

/** 단계마다 원래 면에서 벗어나도 되는 거리(m). 그 단계가 시작하는 자리에서 한 화소쯤이다: 가까운 모형은 9m, 중간은 541화소, 먼 것은 158화소. */
const reaches = [.015, .037, .12];
/** 궤도판은 모서리를 깎은 폭(2cm)까지 모은다. */
const shoeReaches = [.018, .05];
const views = 6000;
/** 모든 카메라에서 본 화소(하나가 6mm)를 다 더해 이만큼이 안 되는 면은 뺀다. 차례로 차체와 부포, 가까운 궤도판, 중간 궤도판이다. 가까운 궤도판에서 잃는 화소는 0.1%다. */
const glimpse = [60, 300, 1500];

const { frames, framesOf, fuseArm, fuseHull, noses, pack, piecesOf } = await import('../../src/battle/player-shape.js');
const { fusedMaterial } = await import('../../src/render/merge.js'), { pbr } = await mode('tank/materials.js');
const { tankRoot, barrels, ejectionHatchPivot, gunPitch, muzzleFlashes, radarRig, rightMissilePod, trackShoeInstances, trackShoeMesh, turretYaw } = await mode('tank/hull.js');
const { createWeaponModule, hardpoints, weaponModules } = await mode('tank/modules.js'), { SECONDARY_IDS } = await mode('weapons/catalog.js'), { turnTracks } = await mode('tank/tracks.js'), { steeringPolicy } = await mode('tank/steering.js');
for (const { mesh } of muzzleFlashes) mesh.visible = false;
const paint = fusedMaterial('tank', pbr), body = piecesOf(fuseHull(paint), frames, paint), arms = SECONDARY_IDS.map(id => weaponModules.find(({ userData }) => userData.id === id) ?? createWeaponModule(id)), fused = new Map(arms.map(module => [module, fuseArm(module, paint)]));

const groups = { fused: [...body.fused, ...noses(paint)], left: body.left, right: body.right, lens: body.lens };
const lots = [...Object.entries(groups).map(([name, pieces]) => ({ name, pieces })), ...arms.map(module => ({ name: module.userData.id, module, pieces: piecesOf(fused.get(module), framesOf(module), paint).fused }))];
let total = 0;
for (const lot of lots) for (const piece of lot.pieces) {
  const { attributes: { position, normal, uv, part }, index } = piece.geometry;
  Object.assign(piece, { lot, position: position.array, index: index.array, base: total, count: index.count / 3, shape: { position: position.array, normal: normal.array, uv: uv.array, line: part && Float32Array.from({ length: part.count }, (_, i) => part.getX(i)) } });
  if (part && part.array.some((value, i) => i % 4 === 3 && value)) piece.part = part.array;
  total += piece.count;
}
const pieces = lots.flatMap(({ pieces }) => pieces);

// ── 궤도판 ── 고리 위의 한 칸에 선 판은 한 칸을 나아가면 다음 판의 자리에 선다. 그래서 칸마다 보이는 삼각형을 따로 센다.
const shoe = trackShoeMesh.geometry, { position, normal, uv } = shoe.attributes, corners = Uint32Array.from({ length: position.count }, (_, i) => i);
const shoeShapes = shoeReaches.map(reach => simplify({ position: position.array, normal: normal.array, uv: uv.array }, corners, [...corners.keys()].slice(0, position.count / 3), () => 1, reach));
const plates = trackShoeInstances.map((plate, i) => ({ ...plate, i, pitch: plate.totalLen / trackShoeInstances.filter(({ px, pz }) => px === plate.px && pz === plate.pz).length })), slots = plates.length, detailed = shoeShapes[0].length;
const plateIndex = Uint32Array.from(shoeShapes[0].flatMap(tri => tri.slice(0, 3))), first = plates.map(plate => plates.findIndex(({ px, pz }) => px === plate.px && pz === plate.pz));
const plateBase = total;
total += slots * detailed;

function stand(random) {
  const free = [...arms], swing = () => random() * 2 * Math.PI;
  for (const module of arms) module.removeFromParent();
  for (const { parent, pos } of hardpoints) { const [module] = free.splice(Math.floor(random() * free.length), 1); parent.add(module); module.position.copy(pos); module.rotation.set(0, 0, 0); }
  turretYaw.rotation.y = random() < .33 ? 0 : swing();
  gunPitch.rotation.x = .12 - random() * .5; radarRig.rotation.y = swing();
  rightMissilePod.rotation.x = random() < .7 ? 0 : -random() * .2; ejectionHatchPivot.rotation.x = random() < .5 ? 0 : random() * 1.6;
  for (const { grp } of barrels) grp.position.z = .45 - (random() < .5 ? 0 : random() * .9);
  for (const { userData: { head, spinPart, barrelGrp, barrelGrps = [] } } of arms) {
    head.rotation.y = swing();
    if (spinPart) spinPart.rotation.z = swing();
    for (const barrel of [barrelGrp, ...barrelGrps]) if (barrel) barrel.position.z = random() < .5 ? 0 : -random() * .24;
  }
  steeringPolicy.trackDistL = random() * 40; steeringPolicy.trackDistR = random() * 40;
  turnTracks({ vL: 0, vR: 0 }, 0);
  tankRoot.updateMatrixWorld(true);
  tankRoot.updateMatrixWorld(true);
}
/** 바퀴를 굴린 정점. */
const rolled = random => ({ position, part }) => {
  const out = Float64Array.from(position), turn = random() * 6;
  for (let i = 0; i < part.length; i += 4) if (part[i + 3]) {
    const at = i / 4 * 3, angle = turn * Math.abs(part[i + 3]), c = Math.cos(angle), s = Math.sin(angle), y = position[at + 1] - part[i + 1], z = position[at + 2] - part[i + 2];
    out[at + 1] = c * y - s * z + part[i + 1]; out[at + 2] = s * y + c * z + part[i + 2];
  }
  return out;
};
const file = process.argv[2];
let seen;
if (file && existsSync(file)) seen = Float64Array.from(JSON.parse(readFileSync(file)));
else {
  const roll = rolled(dice(5)), at = new T.Matrix4(), began = performance.now();
  const hold = piece => piece.lot.module && !piece.lot.module.parent ? undefined : piece.mesh.matrixWorld;
  // 판은 지금 선 칸의 자리에 적는다.
  const slotOf = i => { const { side, phase, totalLen, pitch } = plates[i], gone = (side > 0 ? steeringPolicy.trackDistL : steeringPolicy.trackDistR) / totalLen, along = phase - gone; return first[i] + Math.floor((along - Math.floor(along)) * totalLen / pitch + 1e-6) % Math.round(totalLen / pitch); };
  seen = watch({ views, seed: 1, total, pose: stand, note: i => { if (i % 500 === 499) console.log(i + 1, '장', Math.round((performance.now() - began) / 1000), '초'); },
    parts: [
      ...pieces.map(piece => ({ position: piece.position, shaped: piece.part && (() => roll(piece)), index: piece.index, base: piece.base, matrix: () => hold(piece) })),
      ...plates.map((_, i) => ({ position: position.array, index: plateIndex, get base() { return plateBase + slotOf(i) * detailed; }, matrix() { trackShoeMesh.getMatrixAt(i, at); return at.premultiply(trackShoeMesh.matrixWorld); } })),
    ] });
  if (file) writeFileSync(file, JSON.stringify([...seen]));
}

// ── 줄이기 ──
const made = { source: Object.fromEntries([...lots.map(({ name, pieces }) => [name, printOf(pieces.map(({ geometry }) => geometry))]), ['shoe', printOf([shoe])]]), arms: {} }, count = {};
for (const { name, module, pieces } of lots) {
  const lists = reaches.map(reach => pieces.map(({ base, count, index, position, shape }) => {
    const kept = Array.from({ length: count }, (_, t) => t).filter(t => seen[base + t] > glimpse[0]), left = simplify(shape, index, kept, t => shareOf(position, index, t, seen[base + t], module ? views / 2 : views), reach);
    return Uint32Array.from(left.sort((a, b) => a[3] - b[3]).flat());
  }));
  (module ? made.arms : made)[name] = lists.map(pack);
  count[name] = lists.map(list => list.reduce((sum, { length }) => sum + length / 4, 0));
}
/** 칸마다 보이는 판의 삼각형. 먼 판의 삼각형은 같은 자리에 있던 가까운 판의 것이 보이면 남긴다. */
const planes = shoeShapes.map(list => list.map(([a, b, c]) => { const [x, y, z] = [a, b, c].map(v => new T.Vector3().fromArray(position.array, v * 3)); return new T.Plane().setFromCoplanarPoints(x, y, z); }));
const over = planes.map((list, level) => list.map(plane => planes[0].flatMap((near, k) => near.normal.dot(plane.normal) > .9 && Math.abs(near.constant - plane.constant) < 2 * shoeReaches[level] ? [k] : [])));
const shown = shoeShapes.map((list, level) => Array.from({ length: slots }, (_, i) => { const pixels = k => seen[plateBase + i * detailed + k]; return list.flatMap((_, t) => (level ? over[level][t].some(k => pixels(k) > glimpse[2]) : pixels(t) > glimpse[1]) ? [t] : []); }));
made.shoe = shoeShapes.map(list => pack([Uint32Array.from(list.flat())]));
made.links = shown.map(list => pack(list.map(own => Uint32Array.from(own.flatMap(t => [t, 0, 0, 0])))));
count.shoes = shown.map(list => list.reduce((sum, { length }) => sum + length, 0));
console.log('판', shoeShapes.map(({ length }) => length).join(' '));
console.table(count);
const text = JSON.stringify(made, null, 1) + '\n';
writeFileSync(new URL('../../src/battle/player-shape.json', import.meta.url), text);
console.log('player-shape.json', text.length, 'B');
process.exit(0);
