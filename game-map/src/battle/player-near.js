// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 내 전차의 모형. 차체·포탑·포신처럼 따로 움직이는 무리는 물체(Object3D)로만 남기고, 무리마다의 행렬을 표에 적어 한 메시가 전차를, 한 메시가 단 부포를, 한 메시가 궤도판을 그린다.
import * as T from 'three';
import { podTubeCells, tankRoot, trackShoeInstances, trackShoeMesh } from '../../../game-mode/src/tank/hull.js';
import { evalPolyLoop, treadMat } from '../../../game-mode/src/tank/materials.js';
import { steeringPolicy } from '../../../game-mode/src/tank/steering.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { twin } from '../render/merge.js';
import { frames, framesOf, gather, moduleBones, noses, piecesOf, unpack } from './player-shape.js';
import shapes from './player-shape.json' with { type: 'json' };
import { posePaint, poseSheet, poseTexels, swap } from '../render/pose-paint.js';
import { isUp } from '../render/unit-draw-pose.js';

/** 모형으로 그리는 단계의 수. 궤도판은 가장 먼 단계에서 그리지 않는다. */
const tiers = 3;
/** 한꺼번에 다는 부포의 수(자리가 다섯이다). 부포의 줄은 차체의 무리와 포드의 탄두 다음이다. */
const mounts = 5, moduleRow = frames.length + podTubeCells.length, rows = moduleRow + mounts * moduleBones;
/** 무리의 정점을 나눠 감싸는 칸의 폭과, 궤도판이 고리 밖으로 나가는 거리, 공에 더하는 여유(m). */
const cell = 3, shoeReach = .25, spare = .05;
const sizes = { position: 3, normal: 3, uv: 2, part: 4, receives: 1, bone: 1 };

/** 조각마다의 목록을 풀어 정점 한 벌과 단계마다의 순서를 준다. */
function melt(pieces, texts) {
  const made = gather(), orders = texts.map(() => []), lists = texts.map(unpack);
  pieces.forEach(({ geometry, bone }, i) => made.add(geometry, lists.map(list => list[i]), bone, orders));
  return { count: made.count, orders, arrays: Object.fromEntries(Object.entries(made.rows).filter(([, list]) => list.length).map(([name, list]) => [name, new (name === 'receives' ? Uint8Array : Float32Array)(list)])) };
}
/** 정점은 함께 쓰고 순서만 다른 도형 셋. */
function shapesOf({ count, orders, arrays }, sphere) {
  const attributes = Object.entries(arrays).map(([name, array]) => {
    if (name === 'normal') {
      const packed = new Int8Array(count * 4);
      for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) packed[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, array[i * 3 + c])) * 127);
      return [name, new T.BufferAttribute(packed, 4, true)];
    }
    if (name === 'uv' || name === 'part') {
      const size = sizes[name], packed = new Uint16Array(count * size);
      for (let i = 0; i < array.length; i++) packed[i] = T.DataUtils.toHalfFloat(array[i]);
      return [name, Object.assign(new T.BufferAttribute(packed, size), { isFloat16BufferAttribute: true })];
    }
    return [name, new T.BufferAttribute(array, sizes[name])];
  });
  return orders.map(order => {
    const geometry = new T.BufferGeometry();
    for (const [name, attribute] of attributes) geometry.setAttribute(name, attribute);
    geometry.setIndex(new T.BufferAttribute(new (count > 65535 ? Uint32Array : Uint16Array)(order), 1));
    geometry.boundingSphere = sphere;
    return geometry;
  });
}

/** 점들을 감싸는 공 [x, y, z, 반지름]. 가운데는 상자의 가운데다. */
function ballOf(points) {
  const low = [0, 1, 2].map(k => points.reduce((least, point) => Math.min(least, point[k]), Infinity)), high = [0, 1, 2].map(k => points.reduce((most, point) => Math.max(most, point[k]), -Infinity)), at = low.map((value, k) => (value + high[k]) / 2);
  return [...at, points.reduce((most, point) => Math.max(most, Math.hypot(point[0] - at[0], point[1] - at[1], point[2] - at[2])), 0)];
}
/** 무리마다의 정점을 칸으로 나눠 감싼 공의 목록 [무리, x, y, z, 반지름]. `whole` 이면 0번 무리는 궤도와 함께 공 하나로 감싼다. 차체는 공 하나가 가장 작다. */
function ballsOf({ count, arrays: { position, bone } }, whole) {
  const cells = new Map();
  for (let i = 0; i < count; i++) {
    const point = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]], key = [bone[i], ...whole && !bone[i] ? [] : point.map(value => Math.floor(value / cell))].join();
    if (!cells.has(key)) cells.set(key, { bone: bone[i], points: [] });
    cells.get(key).points.push(point);
  }
  if (whole) for (const { px, pz, widthX, segs } of trackShoeInstances.filter(({ phase }) => !phase)) for (const { a: [z, y] } of segs) for (const x of [-widthX, widthX]) for (const lift of [-shoeReach, shoeReach]) for (const along of [-shoeReach, shoeReach]) cells.get('0').points.push([px + x / 2, y + lift, pz + z + along]);
  return Float64Array.from([...cells.values()].sort((a, b) => a.bone - b.bone).flatMap(({ bone, points }) => [bone, ...ballOf(points)]));
}

/** 궤도의 고리는 앞과 뒤 둘이고 좌우가 같다. 판은 한 고리에 고르게 놓인다. */
const samples = 1024, rings = [...new Set(trackShoeInstances.map(({ pz }) => pz))].map(pz => { const list = trackShoeInstances.filter(plate => plate.pz === pz); return { ...list[0], count: list.filter(({ px }) => px === list[0].px).length }; });
/** 고리 위의 자리마다 [앞뒤, 높이, 기울기의 cos, sin]. 궤도판의 행렬을 장마다 짜지 않고 셰이더가 읽는다. 자리 사이는 고리의 가장 짧은 변보다 좁아 꺾이는 곳이 많아야 하나다. */
function ringPath() {
  const data = new Float32Array(samples * rings.length * 4), at = {};
  rings.forEach(({ segs, totalLen }, line) => {
    for (let i = 0; i < samples; i++) { evalPolyLoop(segs, totalLen, i / samples, at); data.set([at.z, at.y, Math.cos(at.rx), Math.sin(at.rx)], (line * samples + i) * 4); }
  });
  const path = new T.DataTexture(data, samples, rings.length, T.RGBAFormat, T.FloatType);
  path.needsUpdate = true;
  return path;
}
/** 궤도 여덟 줄을 이은 도형. 고리의 한 칸마다 그 자리에서 보이는 면만 있다(tools/player-shapes). `link` 는 고리의 몇째 칸인지, 띠의 자리, 고리의 번호(왼쪽 +, 오른쪽 -)다. */
function shoeShapes({ shoe, links }, sphere) {
  const { arrays: { position, normal, uv }, orders } = melt([{ geometry: trackShoeMesh.geometry }], shoe), v = new T.Vector3();
  return links.map((text, level) => {
    const plate = orders[level], shown = unpack(text), count = shown.reduce((sum, { length }) => sum + length / 4 * 3, 0);
    const made = { position: new Float32Array(count * 3), normal: new Int8Array(count * 4), uv: new Uint16Array(count * 2), link: new Uint16Array(count * 4) };
    let at = 0;
    trackShoeInstances.forEach(({ px, pz, widthX, phase, side }, i) => {
      const ring = rings.findIndex(each => each.pz === pz), slot = Math.round(phase * rings[ring].count);
      for (let n = 0; n < shown[i].length; n += 4) for (let k = 0; k < 3; k++, at++) {
        const corner = plate[shown[i][n] * 3 + k];
        v.fromArray(position, corner * 3); v.x *= widthX; v.toArray(made.position, at * 3);
        v.fromArray(normal, corner * 3); v.x /= widthX; v.normalize();
        made.normal[at * 4] = Math.round(Math.max(-1, Math.min(1, v.x)) * 127);
        made.normal[at * 4 + 1] = Math.round(Math.max(-1, Math.min(1, v.y)) * 127);
        made.normal[at * 4 + 2] = Math.round(Math.max(-1, Math.min(1, v.z)) * 127);
        made.uv[at * 2] = T.DataUtils.toHalfFloat(uv[corner * 2]);
        made.uv[at * 2 + 1] = T.DataUtils.toHalfFloat(uv[corner * 2 + 1]);
        made.link[at * 4] = T.DataUtils.toHalfFloat(slot);
        made.link[at * 4 + 1] = T.DataUtils.toHalfFloat(px);
        made.link[at * 4 + 2] = T.DataUtils.toHalfFloat(pz);
        made.link[at * 4 + 3] = T.DataUtils.toHalfFloat(side * (ring + 1));
      }
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(made.position, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(made.normal, 4, true));
    geometry.setAttribute('uv', Object.assign(new T.BufferAttribute(made.uv, 2), { isFloat16BufferAttribute: true }));
    geometry.setAttribute('link', Object.assign(new T.BufferAttribute(made.link, 4), { isFloat16BufferAttribute: true }));
    geometry.boundingSphere = sphere;
    return geometry;
  });
}
function shoePaint(poses) {
  const path = ringPath(), either = key => `( ring == 0 ? ${rings[0][key].toFixed(5)} : ${rings[1][key].toFixed(5)} )`;
  const material = posePaint(twin(treadMat), poses, 'battle-player-shoes', { edit(shader) {
    shader.uniforms.ringPath = { value: path };
    let text = swap(shader.vertexShader, 'attribute float bone;', '#define bone 0.0');
    // 판은 제 칸에서 다음 칸까지만 나아가고 되돌아온다. 다음 칸의 판이 그 뒤를 잇는다.
    text = swap(text, 'takePose( bone );', `takePose( 0.0 );
	int ring = int( abs( link.w ) + 0.5 ) - 1;
	float count = ${either('count')}, around = ${either('totalLen')}, along = ( link.x + fract( - ( link.w > 0.0 ? poseD.x : poseD.y ) * count / around ) ) / count * ${samples.toFixed(1)};
	int here = int( along );
	vec4 from = texelFetch( ringPath, ivec2( here % ${samples}, ring ), 0 ), next = texelFetch( ringPath, ivec2( ( here + 1 ) % ${samples}, ring ), 0 );
	// 두 자리 사이에서 고리가 꺾이면 꺾이는 곳까지는 앞 변, 그 뒤로는 다음 변의 기울기로 선다. 기울기를 섞으면 판이 어느 변에도 눕지 않는다.
	float gap = around / ${samples.toFixed(1)}, gone = fract( along ) * gap;
	vec2 fromWay = vec2( from.z, - from.w ), nextWay = vec2( next.z, - next.w ), turn = fromWay - nextWay;
	float corner = dot( next.xy - from.xy - gap * nextWay, turn ) / max( dot( turn, turn ), 1e-9 );
	vec4 place = gone < corner ? vec4( from.xy + gone * fromWay, from.zw ) : vec4( next.xy - ( gap - gone ) * nextWay, next.zw );
	vec2 lean = place.zw;`);
    text = swap(text, 'objectNormal = turned( objectNormal );', 'objectNormal.yz = vec2( lean.x * objectNormal.y - lean.y * objectNormal.z, lean.y * objectNormal.y + lean.x * objectNormal.z );\n\tobjectNormal = turned( objectNormal );');
    text = swap(text, 'transformed = posed( transformed );', 'transformed = posed( vec3( transformed.x + link.y, lean.x * transformed.y - lean.y * transformed.z + place.y, lean.y * transformed.y + lean.x * transformed.z + place.x + link.z ) );');
    shader.vertexShader = 'uniform highp sampler2D ringPath;\nattribute vec4 link;\n' + text;
  } });
  material.name = 'Player shoes';
  return material;
}

/** `made` 는 무리별로 합친 전차의 메시(merge.js 의 `fuse`), `paint` 는 그 재질의 묶음이다. */
export function playerNear({ made, paint }) {
  const { table, poses } = poseSheet(rows), pieces = piecesOf(made, frames, paint), levels = new Map(), kinds = new Map(), armed = [], sphere = new T.Sphere(), around = new T.Sphere();
  const whole = melt([...pieces.fused, ...noses(paint)], shapes.fused), balls = ballsOf(whole, true), chassis = new T.Sphere(new T.Vector3().fromArray(balls, 1), balls[4]);
  const material = posePaint(twin(paint.material), poses, 'battle-player-fused');
  function put(name, geometries, material) {
    const mesh = new T.Mesh(geometries[0], material);
    mesh.name = 'Player ' + name; mesh.receiveShadow = mesh.userData.posed = true; mesh.matrixAutoUpdate = false;
    tankRoot.add(mesh);
    levels.set(mesh, Array.from({ length: tiers }, (_, i) => geometries[i] ?? null));
    return mesh;
  }
  const body = put('body', shapesOf(whole, sphere), material), shoes = put('shoes', shoeShapes(shapes, sphere), shoePaint(poses));
  // 띠와 붉은 렌즈는 재질의 값이 장마다 바뀌므로 원래 메시와 재질을 그대로 쓰고 도형만 바꾼다. 띠는 차체와 같은 공으로 거른다.
  const kept = ['left', 'right', 'lens'].flatMap(name => pieces[name].map(({ mesh, geometry }) => { levels.set(mesh, shapesOf(melt([{ geometry }], shapes[name]), name === 'lens' ? geometry.boundingSphere : chassis)); mesh.geometry = levels.get(mesh)[0]; return mesh; }));
  // 단 부포만 한 도형에 이어 담는다.
  const guns = put('guns', Array.from({ length: tiers }, () => { const geometry = new T.BufferGeometry(); geometry.boundingSphere = around; return geometry; }), material);
  /** 무장은 로딩과 멈춘 무장고에서만 바뀐다. 그때 정점을 새로 잇는다. */
  function arm() {
    const list = armed.map(module => kinds.get(module.userData.id)), total = list.reduce((sum, { count }) => sum + count, 0), all = { count: total, orders: levels.get(guns).map(() => []), arrays: Object.fromEntries(Object.entries(sizes).map(([name, size]) => [name, new (name === 'receives' ? Uint8Array : Float32Array)(total * size)])) };
    let from = 0;
    list.forEach(({ count, orders, arrays }, i) => {
      for (const [name, size] of Object.entries(sizes)) all.arrays[name].set(arrays[name], from * size);
      for (let at = from; at < from + count; at++) all.arrays.bone[at] += moduleRow + i * moduleBones;
      orders.forEach((order, level) => { for (const corner of order) all.orders[level].push(corner + from); });
      from += count;
    });
    const fresh = shapesOf(all, around);
    // 이전 정점은 그래픽 메모리에서도 내린다.
    levels.get(guns).forEach((geometry, level) => { geometry.dispose(); geometry.attributes = fresh[level].attributes; geometry.index = fresh[level].index; });
  }

  // 무리별 메시는 그리는 목록에서 뺀다(shown.js 의 `unseen`). 그림판을 찍을 때와 표면 검수에서만 쓴다.
  const solid = [...pieces.fused.map(({ mesh }) => mesh), ...podTubeCells.map(({ nose }) => nose), trackShoeMesh], [probe] = solid, { material: own } = probe;
  let bare = false;
  for (const mesh of solid) mesh.unseen = true;
  for (const { nose } of podTubeCells) levels.set(nose, Array(tiers).fill(nose.geometry));
  /** 표면 검수(법선, 와이어)는 무리별 메시의 재질을 바꾼다. 그동안은 그 메시를 그린다. */
  function inspect() {
    if (bare === (probe.material !== own)) return;
    bare = !bare;
    for (let i = 0; i < solid.length; i++) solid[i].unseen = !bare;
    body.visible = shoes.visible = !bare;
  }

  const inverse = new T.Matrix4(), relative = new T.Matrix4(), fresh = new Float32Array(poseTexels * 4);
  let changes = 0;
  /** 무리의 행렬을 전차의 좌표로 적는다. 숨은 무리는 0으로 두어 화소가 생기지 않는다. */
  function write(row, object, shown) {
    if (shown) {
      const { elements: m } = relative.multiplyMatrices(inverse, object.matrixWorld);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) fresh[i * 4 + j] = m[j * 4 + i];
    } else fresh.fill(0, 0, 12);
    // 바퀴와 궤도판은 차체의 구른 거리로 돈다.
    fresh[12] = row ? 0 : steeringPolicy.trackDistL; fresh[13] = row ? 0 : steeringPolicy.trackDistR;
    const at = row * poseTexels * 4;
    for (let i = 0; i < fresh.length; i++) if (table[at + i] !== fresh[i]) { table[at + i] = fresh[i]; changes++; }
  }
  /** `list` 의 공을 표의 자세로 옮겨 모두 담도록 `into` 를 넓힌다. 숨은 무리는 건너뛴다. */
  function widen(into, list, first) {
    const { center } = into;
    for (let i = 0; i < list.length; i += 5) {
      const m = (first + list[i]) * poseTexels * 4, a = list[i + 1], b = list[i + 2], c = list[i + 3];
      const size = Math.hypot(table[m], table[m + 4], table[m + 8]), r = list[i + 4] * size;
      if (!size) continue;
      const dx = table[m] * a + table[m + 1] * b + table[m + 2] * c + table[m + 3] - center.x, dy = table[m + 4] * a + table[m + 5] * b + table[m + 6] * c + table[m + 7] - center.y, dz = table[m + 8] * a + table[m + 9] * b + table[m + 10] * c + table[m + 11] - center.z;
      const away = Math.hypot(dx, dy, dz);
      if (away + r <= into.radius) continue;
      const wide = into.radius < 0 || away + into.radius <= r ? r : (away + r + into.radius) / 2, share = into.radius < 0 || wide === r ? 1 : (wide - into.radius) / away;
      center.x += dx * share; center.y += dy * share; center.z += dz * share; into.radius = wide;
    }
  }
  /** 전차와 단 부포를 지금 자세에 맞게 감싼다. 긴 포신이 도는 자리까지 늘 담으면 전차보다 크게 잡혀, 화면 밖과 거리를 재는 자리가 실제와 어긋난다. */
  function enclose() {
    sphere.radius = around.radius = -1;
    widen(sphere, balls, 0);
    for (let i = 0; i < armed.length; i++) widen(around, kinds.get(armed[i].userData.id).balls, moduleRow + i * moduleBones);
    sphere.radius += spare; around.radius = Math.max(0, around.radius + spare);
  }
  /** 지금 단 부포를 `armed` 에 적는다. 달라졌으면 참이다. */
  function choose() {
    let count = 0, other = false;
    for (let i = 0; i < weaponModules.length && count < mounts; i++) {
      const module = weaponModules[i];
      if (!module.visible || !module.userData.bones) continue;
      if (armed[count] !== module) { armed[count] = module; other = true; }
      count++;
    }
    if (armed.length !== count) { armed.length = count; other = true; }
    return other;
  }
  return {
    levels, poses, table,
    /** 이 메시들이 전차를 그린다. */
    meshes: [body, guns, shoes, ...kept],
    /** 부포 한 문이 표에서 쓸 무리를 적고, 처음 보는 종류면 도형을 푼다. `made` 는 무리별로 합친 메시이고, 그 가운데 따로 그릴 것(화염방사기의 불씨)을 준다. */
    learn(module, made) {
      const { userData } = module, { id } = userData, { fused, rest } = piecesOf(made, userData.bones = framesOf(module), paint);
      if (!kinds.has(id)) { const kind = melt(fused, shapes.arms[id]); kinds.set(id, { ...kind, balls: ballsOf(kind) }); }
      for (const { mesh } of fused) { mesh.unseen = !bare; solid.push(mesh); }
      return rest.map(({ mesh }) => mesh);
    },
    /** 장면의 행렬을 맞춘 뒤에 부른다. 표의 값이 하나도 바뀌지 않았으면 올리지 않는다. */
    place() {
      if (!tankRoot.visible) return;
      inspect();
      const other = choose();
      if (other) arm();
      guns.visible = armed.length > 0 && !bare;
      changes = 0;
      inverse.copy(tankRoot.matrixWorld).invert();
      for (let i = 0; i < frames.length; i++) write(i, frames[i], isUp(frames[i], tankRoot));
      for (let i = 0; i < podTubeCells.length; i++) { const { nose } = podTubeCells[i]; write(frames.length + i, nose.parent, isUp(nose, tankRoot)); }
      for (let i = 0; i < armed.length; i++) {
        const { bones } = armed[i].userData, row = moduleRow + i * moduleBones;
        for (let k = 0; k < bones.length; k++) write(row + k, bones[k], isUp(bones[k], armed[i]));
      }
      if (changes || other) enclose();
      if (changes) poses.needsUpdate = true;
    },
  };
}
