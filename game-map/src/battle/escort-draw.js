// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차) · [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 호위전차 네 대와 강하 컨테이너 네 기를 묶어 그린다. 포탑·포신·부포처럼 따로 움직이는 무리는 물체(Object3D)로만 남기고,
// 무리마다의 행렬을 표(poses)에 적어 버텍스 셰이더가 정점을 옮긴다. 한 대마다 끝, 화면 밖, 건물에 가림, 거리 단계의 차례로 골라 보이는 것만 그린다.
import * as T from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { castLayer } from '../shared/unit-layers.js';
import { dropVertices } from '../webgl-resources.js';
import { rules } from '../world-real/lod.js';
import { pbr, trackBandMatL, treadMat } from '../../../game-mode/src/tank/materials.js';
import { shtoraLensMat } from '../../../game-mode/src/tank/hull.js';
import { escortMoves, forgetEscortMold } from '../../../game-mode/src/escort/mesh.js';
import { escortLights } from './escort-lights.js';
import { fading, pose, soot, swap } from './escort-paint.js';
import { podLong, podParts, tankLong, tankParts } from './escort-parts.js';
import { lensSight } from './lens-sight.js';
import { fusedMaterial, twin } from './merge.js';
import { openStage } from './stage.js';
import { coverOf } from './unit-cards.js';
import { unitLists } from './unit-draw-list.js';
import { sightOf } from './unit-draw-sight.js';

const texels = 4, moduleBones = 4, linkPitch = .34, trackSide = 1.62, shoeScale = .78;
/** 화면 밖을 볼 때 상자에 더하는 폭(m). 궤도판과 쏠 때 물러나는 포신이 상자 밖으로 이만큼 나간다. */
const spare = .3;
/** 가림을 물을 때 더 넓게 보는 속도(m/초). 떨어져 나온 문과 달리는 전차가 이보다 느리다. */
const pace = 15;
const both = (...edits) => shader => { for (const edit of edits) edit(shader); };

/** 궤도판. 고리 위의 자리를 셰이더가 표에서 읽는다. */
const plates = ({ loopSamples, totalLen }, loopPath) => shader => {
  shader.uniforms.loopPath = { value: loopPath };
  let text = swap(shader.vertexShader, 'takePose( place.x + bone );', `takePose( place.x + bone );
	float u = fract( link.x - ( link.y > 0.0 ? poseD.x : poseD.y ) / ${totalLen.toFixed(5)} ) * ${loopSamples.toFixed(1)};
	int here = int( u ) % ${loopSamples};
	vec4 onLoop = mix( texelFetch( loopPath, ivec2( here, 0 ), 0 ), texelFetch( loopPath, ivec2( ( here + 1 ) % ${loopSamples}, 0 ), 0 ), fract( u ) );
	vec2 lean = normalize( onLoop.zw );`);
  text = swap(text, 'objectNormal = turned( objectNormal );', 'objectNormal.yz = vec2( lean.x * objectNormal.y - lean.y * objectNormal.z, lean.y * objectNormal.y + lean.x * objectNormal.z );\n\tobjectNormal = turned( objectNormal );');
  text = swap(text, 'transformed = posed( transformed );', `transformed *= ${shoeScale};
	transformed.yz = vec2( lean.x * transformed.y - lean.y * transformed.z, lean.y * transformed.y + lean.x * transformed.z ) + onLoop.yx;
	transformed.x += link.y * ${trackSide};
	transformed = posed( transformed );`);
  shader.vertexShader = 'uniform highp sampler2D loopPath;\nattribute vec2 link;\n' + text;
};
/** 궤도 띠. 기체마다 다르게 흐른다. */
function flowing(shader) {
  shader.vertexShader = 'attribute float side;\n' + swap(shader.vertexShader, '#include <uv_vertex>',
    `#include <uv_vertex>\n\tvMapUv = vNormalMapUv = uv + vec2( 0.0, ( side > 0.0 ? poseD.x : poseD.y ) / ${linkPitch.toFixed(3)} );`);
}

/** 표의 줄마다 그 무리의 정점을 담는 상자의 [가운데 x, y, z, 반 길이 x, y, z]. 정점이 없는 줄은 반 길이가 -1 이다. `list` 는 [첫 줄, 도형]이고 정점의 무리 번호를 첫 줄에 더한 것이 줄이다. */
function spansOf(rows, list) {
  const boxes = Array.from({ length: rows }, () => new T.Box3()), spans = new Float32Array(rows * 6).fill(-1), at = new T.Vector3();
  for (const [first, { attributes: { position, bone } }] of list) for (let i = 0; i < position.count; i++) boxes[first + bone.getX(i)].expandByPoint(at.fromBufferAttribute(position, i));
  boxes.forEach((box, row) => { if (!box.isEmpty()) { box.getCenter(at).toArray(spans, row * 6); box.getSize(at).multiplyScalar(.5).toArray(spans, row * 6 + 3); } });
  return spans;
}

/** `tanks` 는 buildEscortTankMesh, `pods` 는 createMolotDrop 의 것이다. 부른 뒤에는 이 물체들에 그리는 메쉬가 남지 않는다. */
export function escortDraw({ tanks, pods, lifetime }) {
  const bones = escortMoves.length, moduleRow = tanks.length * bones, podRow = moduleRow + tanks.length * moduleBones, rows = podRow + pods.length * 2;
  const table = new Float32Array(rows * texels * 4), poses = new T.DataTexture(table, texels, rows, T.RGBAFormat, T.FloatType);
  const own = each => { lifetime.defer(() => each.dispose()); return each; };
  own(poses);
  const group = new T.Group(), meshes = group.children, anchor = group.position;
  group.name = 'Battle escorts';
  const fused = fusedMaterial('escort', pbr, undefined, lifetime);
  // 여기서 이은 도형만 올린다. 이전 도형은 화면에 오르지 않는다.
  fused.lifetime = undefined;
  const tank = tankParts({ tanks, fused, moduleRow, moduleBones }), pod = podParts({ pods, fused }), { mounts, turret, shoes } = tank;
  forgetEscortMold();

  // ── 재질 ── 평소와, 단계를 바꾸는 동안의 둘이다. 점묘는 화소를 버리므로 바꾸는 동안에만 쓴다.
  const paints = [own(pose(twin(fused.material), poses, 'fused', soot)), own(pose(twin(fused.material), poses, 'fused-fade', both(soot, fading)))];
  const shade = own(pose(new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false }), poses, 'shadow'));
  // 그림자 층은 장면이 정한 재질 하나로 그린다. 자세를 따르려면 이 재질을 써야 한다.
  shade.allowOverride = false;
  const loopPath = own(new T.DataTexture(shoes.loop, shoes.loopSamples, 1, T.RGBAFormat, T.FloatType));
  loopPath.needsUpdate = true;
  const eyes = own(pose(twin(shtoraLensMat), poses, 'lens', soot));

  // ── 목록 ── 그릴 기체의 줄 번호를 모은 것. 같은 단계의 기체는 한 번에 그린다.
  const lists = unitLists(group, anchor, own), all = [];
  function listOf(name, geometry, paint, capacity, layer, list = lists.make(capacity)) {
    lists.put(list, dropVertices(geometry), 0, geometry.index.count, paint, 'Escort ' + name, layer === undefined, layer);
    if (layer !== undefined) list.meshes.at(-1).userData.shadowOnly = true;
    all.push(list);
    return list;
  }
  const staged = (name, tiers, capacity) => tiers.map((geometry, tier) => paints.map((paint, fade) => listOf(name + ' ' + tier + (fade ? ' fade' : ''), geometry, paint, capacity)));
  const body = staged('body', tank.body.tiers, tanks.length), bodyCast = listOf('body shadow', tank.body.cast, shade, tanks.length, castLayer);
  // 부포는 네 종이 저마다 한 대다. 정점의 무리 번호가 곧 표의 줄이라 첫 줄은 0이다.
  const guns = tank.guns.map((gun, i) => gun && staged('guns ' + i, gun.tiers, 1)), gunsCast = listOf('guns shadow', tank.gunsCast, shade, 1, castLayer);
  const bands = listOf('bands', tank.bandShape, own(pose(twin(trackBandMatL), poses, 'band', both(flowing, soot))), tanks.length);
  const lenses = tank.lensTiers.map((geometry, i) => listOf('lens ' + i, geometry, eyes, tanks.length));
  const treads = listOf('shoes', shoes.plate, own(pose(twin(treadMat), poses, 'shoes', both(plates(shoes, loopPath), soot))), 0, undefined,
    { ...lists.make(0), place: new T.InstancedBufferAttribute(new Float32Array(tanks.length * 2), 2, false, shoes.count).setUsage(T.DynamicDrawUsage) });
  const crate = staged('containers', pod.tiers, pods.length), crateCast = listOf('containers shadow', pod.cast, shade, pods.length, castLayer);
  const stencil = listOf('stencil', pod.stencil, own(pose(twin(pod.stencilPaint), poses, 'stencil', soot)), pods.length);
  const lamps = escortLights({ poses, own, halo: tank.halo, ring: tank.ring, flame: pod.flame, rows: tanks.map((_, i) => i * bones + turret), podRows: pods.map((_, i) => podRow + i * 2) });
  const glow = listOf('lights', own(lamps.shape), lamps.paint, 1), [lamp] = glow.meshes;
  lamp.receiveShadow = false; lamp.renderOrder = 1;

  // ── 고르기 ──
  const spans = spansOf(rows, [...tanks.map((_, i) => [i * bones, tank.body.tiers[0]]), ...tanks.map((_, i) => [i * bones, tank.bandShape]), ...tank.guns.flatMap(gun => gun ? [[0, gun.tiers[0]]] : []), ...pods.map((_, i) => [podRow + i * 2, pod.tiers[0]])]);
  const stages = tanks.map(() => openStage(rules.escort, tankLong)), podStages = pods.map(() => openStage(rules.container, podLong));
  const sight = sightOf(), bounds = new Float64Array(6), ball = new Float64Array(4), eye = new T.Vector3(), way = new T.Vector3();
  const shots = [...tank.shots, ...pod.shots], clear = lensSight(tank.shots[1].meshes, tank.halo.at, tank.halo.wide);
  /** 이번 장에 기체마다 0 그리지 않음, 1 그림, 2 건물에 가림. */
  const shown = new Uint8Array(tanks.length);
  let warming = false, pictured;

  function write(row, object, e0, e1, e2, e3) {
    const m = object.matrixWorld.elements, at = row * texels * 4;
    table[at] = m[0]; table[at + 1] = m[4]; table[at + 2] = m[8]; table[at + 3] = m[12] - anchor.x;
    table[at + 4] = m[1]; table[at + 5] = m[5]; table[at + 6] = m[9]; table[at + 7] = m[13] - anchor.y;
    table[at + 8] = m[2]; table[at + 9] = m[6]; table[at + 10] = m[10]; table[at + 11] = m[14] - anchor.z;
    table[at + 12] = e0; table[at + 13] = e1; table[at + 14] = e2; table[at + 15] = e3;
  }
  /** `from` 부터 `count` 줄의 무리를 모두 담는 상자를 `bounds` 에 넓힌다. 표에 적은 행렬로 옮기고, 빈 줄은 건너뛴다. */
  function widen(from, count) {
    for (let row = from; row < from + count; row++) {
      const at = row * texels * 4, b = row * 6;
      if (spans[b + 3] < 0 || !table[at] && !table[at + 1] && !table[at + 2]) continue;
      for (let i = 0; i < 3; i++) {
        const m = at + i * 4, middle = table[m] * spans[b] + table[m + 1] * spans[b + 1] + table[m + 2] * spans[b + 2] + table[m + 3] + (i === 0 ? anchor.x : i === 1 ? anchor.y : anchor.z);
        const half = Math.abs(table[m]) * spans[b + 3] + Math.abs(table[m + 1]) * spans[b + 4] + Math.abs(table[m + 2]) * spans[b + 5];
        bounds[i] = Math.min(bounds[i], middle - half); bounds[3 + i] = Math.max(bounds[3 + i], middle + half);
      }
    }
  }
  function inSight() {
    let wide = 0;
    for (let i = 0; i < 3; i++) { const half = (bounds[3 + i] - bounds[i]) / 2; ball[i] = bounds[i] + half; wide += half * half; }
    ball[3] = Math.sqrt(wide) + spare;
    return sight.holds(ball, 0);
  }
  /** 0 화면 밖, 1 보임, 2 건물에 가림. */
  const look = (camera, speed) => !inSight() ? 0 : coveredByBuildings(camera, bounds[0], bounds[1], bounds[2], bounds[3], bounds[4], bounds[5], speed) ? 2 : 1;
  /** 기체를 지금 단계의 목록에 넣는다. 바꾸는 동안에는 앞 단계에도 넣는다. */
  function fill(tiers, { level, prior, blend }, row) {
    if (blend < 0) { if (level < tiers.length) lists.enter(tiers[level][0], row, 0, bounds); return; }
    if (prior < tiers.length) lists.enter(tiers[prior][1], row, -1, bounds);
    if (level < tiers.length) lists.enter(tiers[level][1], row, 1, bounds);
  }
  /** 모든 기체를 한 번에 그리는 목록. 경계만 넓힌다. */
  function share(list) { list.count = 0; lists.enter(list, 0, 0, bounds); }
  /** 모형이 조금이라도 보이는지. `last` 는 그것을 그리는 가장 먼 단계다. */
  const shows = ({ level, prior, blend }, last) => level <= last || blend >= 0 && prior <= last;

  function placeTank(i, cards, camera) {
    const state = stages[i], { chassis, turretYaw, soot: dark = 0 } = tanks[i], row = i * bones, lit = (row + turret) * texels * 4 + 12, { picture, gone } = rules.escort;
    bounds.fill(Infinity, 0, 3); bounds.fill(-Infinity, 3);
    widen(row, bones); widen(moduleRow + i * moduleBones, moduleBones);
    if (state.level >= gone && state.blend < 0) return;
    lists.enter(bodyCast, row, 0, bounds);
    share(gunsCast);
    shown[i] = look(camera, pace);
    if (shown[i] !== 1) return;
    fill(body, state, row);
    if (guns[i]) fill(guns[i], state, 0);
    if (shows(state, picture - 1)) { lists.enter(bands, row, 0, bounds); lists.enter(lenses[shows(state, 0) ? 0 : 1], row, 0, bounds); }
    if (shows(state, 0)) lists.enter(treads, row, 0, bounds);
    share(glow);
    table[lit] = table[lit + 1] = 0;
    const cover = pictured ? coverOf(state, picture) : 0, bright = 1 - .87 * dark;
    if (!cover) return;
    let drawn = cards.put(pictured.chassis, chassis.matrixWorld, cover, 0, bright);
    if (turretYaw.visible) {
      drawn = cards.put(pictured.turret, turretYaw.matrixWorld, cover, 0, bright) || drawn;
      if (guns[i]) cards.put(pictured.guns[i], mounts[i][1].matrixWorld, cover, 0, bright);
    }
    if (!drawn || cover < .5 && !(cover < 0 && cover > -.5)) return;
    // 렌즈의 붉은 빛무리는 깜박이므로 찍지 않는다. 그림판이 눈 쪽으로 당겨 서므로, 포탑에 가리지 않는 방향이면 빛무리도 그 앞으로 당긴다.
    const m = turretYaw.matrixWorld.elements, x = eye.x - m[12], y = eye.y - m[13], z = eye.z - m[14], pull = tankLong / 2 / Math.hypot(x, y, z);
    way.set(m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z);
    table[lit] = clear(way) ? pull : -1; table[lit + 1] = pull;
  }
  function placePod(i, cards, camera) {
    const state = podStages[i], { root, frontDoor, burn, vy } = pods[i], row = podRow + i * 2, { picture, gone } = rules.container;
    bounds.fill(Infinity, 0, 3); bounds.fill(-Infinity, 3);
    widen(row, 2);
    if (state.level >= gone && state.blend < 0) return false;
    lists.enter(crateCast, row, 0, bounds);
    if (look(camera, pace + Math.abs(vy)) !== 1) return false;
    fill(crate, state, row);
    if (shows(state, picture - 1)) lists.enter(stencil, row, 0, bounds);
    if (burn > 0) share(glow);
    const cover = pictured ? coverOf(state, picture) : 0;
    if (cover) {
      if (root.visible) cards.put(pictured.pod, root.matrixWorld, cover, 0, 1);
      if (frontDoor.visible) cards.put(pictured.door, frontDoor.matrixWorld, cover, 0, 1);
    }
    return burn > 0;
  }
  return {
    group, meshes, stages, podStages, shown,
    /** 그림판으로 찍을 조각들. 로딩에서 한 번 찍고 그 번호를 `take` 로 받는다. */
    shots: shots.map(({ frame, meshes: made, length }) => ({ frame, meshes: made, length })),
    take(ids) {
      const at = name => ids[shots.findIndex(shot => shot.name === name)];
      pictured = { chassis: at('chassis'), turret: at('turret'), guns: guns.map((gun, i) => gun && at('gun' + i)), pod: at('pod'), door: at('door') };
      for (const { meshes: made } of shots) for (const { geometry } of made) geometry.dispose();
    },
    /** 기체의 자세를 표에 옮기고 거리 단계를 고른다. `scale` 은 1m 앞의 1m 가 차지하는 화소, `time` 은 전투의 시계다. */
    sync(origin, from, scale, time) {
      if (warming) return;
      anchor.copy(origin);
      table.fill(0);
      for (let i = 0; i < tanks.length; i++) {
        const { root, turretYaw, tracks: { left, right }, soot: dark = 0 } = tanks[i], state = stages[i], list = mounts[i];
        if (!root.visible) { state.renew(); continue; }
        root.updateWorldMatrix(false, true);
        state.see(scale, from.distanceTo(root.position), time, pictured !== undefined);
        const blend = Math.max(0, state.blend), up = turretYaw.visible;
        for (let k = 0; k < bones; k++) if (up || k < turret) write(i * bones + k, tanks[i][escortMoves[k]], k === turret ? -1 : left, k === turret ? -1 : right, dark, blend);
        if (up) for (let k = 0; k < list.length; k++) write(moduleRow + i * moduleBones + k, list[k], 0, 0, dark, blend);
      }
      for (let i = 0; i < pods.length; i++) {
        const { root, frontDoor, burn } = pods[i], state = podStages[i], row = podRow + i * 2;
        if (!root.visible && !frontDoor.visible) { state.renew(); continue; }
        state.see(scale, from.distanceTo(root.position), time, pictured !== undefined);
        const blend = Math.max(0, state.blend);
        if (root.visible) { root.updateWorldMatrix(false, true); write(row, root, burn, 0, 0, blend); }
        if (frontDoor.visible) { frontDoor.updateWorldMatrix(false, true); write(row + 1, frontDoor, 0, 0, 0, blend); }
      }
      const pulse = eyes.emissiveIntensity = shtoraLensMat.emissiveIntensity;
      lamps.beam.value = .38 + (pulse - 1.26) * .36;
    },
    /** 그릴 목록을 짜고 그림판을 유닛과 같은 드로우콜에 놓는다(unit-cards.js 의 `more`). */
    arrange(cards, camera) {
      if (warming) return;
      for (let i = 0; i < all.length; i++) lists.empty(all[i]);
      shown.fill(0);
      eye.setFromMatrixPosition(camera.matrixWorld);
      sight.take(camera);
      let burning = false;
      for (let i = 0; i < tanks.length; i++) if (tanks[i].root.visible) placeTank(i, cards, camera);
      for (let i = 0; i < pods.length; i++) if (pods[i].root.visible || pods[i].frontDoor.visible) burning = placePod(i, cards, camera) || burning;
      for (let i = 0; i < all.length; i++) lists.settle(all[i]);
      treads.meshes[0].geometry.instanceCount = treads.count * shoes.count;
      lamp.geometry.setDrawRange(0, burning ? Infinity : lamps.tankCorners);
      poses.needsUpdate = true;
    },
    /** 로딩 화면의 첫 그림에 함께 그려 셰이더와 버퍼를 올린다. 행렬이 모두 0 이라 화소는 생기지 않는다. */
    rehearse(origin) {
      warming = true;
      anchor.copy(origin);
      table.fill(0);
      poses.needsUpdate = true;
      for (const { meshes: drawn, ball: round } of all) {
        round.center.set(0, 0, 0); round.radius = 60;
        for (const mesh of drawn) { mesh.visible = true; mesh.geometry.instanceCount = 1; }
      }
    },
    opened() {
      warming = false;
      for (const mesh of meshes) mesh.visible = false;
    },
  };
}
