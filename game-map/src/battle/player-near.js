// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 내 전차의 모형. 차체·포탑·포신처럼 따로 움직이는 무리는 물체(Object3D)로만 남기고, 무리마다의 행렬을 표에 적어 한 메시가 전차를, 한 메시가 단 부포를, 한 메시가 궤도판을 그린다.
import * as T from 'three';
import { podTubeCells, tankRoot, trackShoeInstances, trackShoeMesh } from '../../../game-mode/src/tank/hull.js';
import { evalPolyLoop, treadMat } from '../../../game-mode/src/tank/materials.js';
import { steeringPolicy } from '../../../game-mode/src/tank/steering.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { twin } from './merge.js';
import { frames, framesOf, gather, moduleBones, noses, piecesOf, unpack } from './player-shape.js';
import shapes from './player-shape.json' with { type: 'json' };
import { posePaint, poseSheet, poseTexels, swap } from './pose-paint.js';
import { isUp } from './unit-draw-pose.js';

/** 모형으로 그리는 단계의 수. 궤도판은 가장 먼 단계에서 그리지 않는다. */
const tiers = 3;
/** 한꺼번에 다는 부포의 수(자리가 다섯이다). 부포의 줄은 차체의 무리와 포드의 탄두 다음이다. */
const mounts = 5, moduleRow = frames.length + podTubeCells.length, rows = moduleRow + mounts * moduleBones;
/** 전차를 어느 자세로 두어도 벗어나지 않는 공(전차의 좌표). */
const middle = new T.Vector3(0, 3.5, .5), wide = 14;
const sizes = { position: 3, normal: 3, uv: 2, part: 4, receives: 1, bone: 1 };

/** 조각마다의 목록을 풀어 정점 한 벌과 단계마다의 순서를 준다. */
function melt(pieces, texts) {
  const made = gather(), orders = texts.map(() => []), lists = texts.map(unpack);
  pieces.forEach(({ geometry, bone }, i) => made.add(geometry, lists.map(list => list[i]), bone, orders));
  return { count: made.count, orders, arrays: Object.fromEntries(Object.entries(made.rows).filter(([, list]) => list.length).map(([name, list]) => [name, new (name === 'receives' ? Uint8Array : Float32Array)(list)])) };
}
/** 정점은 함께 쓰고 순서만 다른 도형 셋. */
function shapesOf({ count, orders, arrays }, sphere) {
  const attributes = Object.entries(arrays).map(([name, array]) => [name, new T.BufferAttribute(array, sizes[name])]);
  return orders.map(order => {
    const geometry = new T.BufferGeometry();
    for (const [name, attribute] of attributes) geometry.setAttribute(name, attribute);
    geometry.setIndex(new T.BufferAttribute(new (count > 65535 ? Uint32Array : Uint16Array)(order), 1));
    geometry.boundingSphere = sphere;
    return geometry;
  });
}

/** 궤도의 고리는 앞과 뒤 둘이고 좌우가 같다. 판은 한 고리에 고르게 놓인다. */
const samples = 1024, rings = [...new Set(trackShoeInstances.map(({ pz }) => pz))].map(pz => { const list = trackShoeInstances.filter(plate => plate.pz === pz); return { ...list[0], count: list.filter(({ px }) => px === list[0].px).length }; });
/** 고리 위의 자리마다 [앞뒤, 높이, 기울기의 cos, sin]. 궤도판의 행렬을 장마다 짜지 않고 셰이더가 읽는다. */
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
    const plate = orders[level], shown = unpack(text), count = shown.reduce((sum, { length }) => sum + length / 4 * 3, 0), made = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2), link: new Float32Array(count * 4) };
    let at = 0;
    trackShoeInstances.forEach(({ px, pz, widthX, phase, side }, i) => {
      const ring = rings.findIndex(each => each.pz === pz), slot = Math.round(phase * rings[ring].count);
      for (let n = 0; n < shown[i].length; n += 4) for (let k = 0; k < 3; k++, at++) {
        const corner = plate[shown[i][n] * 3 + k];
        v.fromArray(position, corner * 3); v.x *= widthX; v.toArray(made.position, at * 3);
        v.fromArray(normal, corner * 3); v.x /= widthX; v.normalize().toArray(made.normal, at * 3);
        made.uv[at * 2] = uv[corner * 2]; made.uv[at * 2 + 1] = uv[corner * 2 + 1];
        made.link.set([slot, px, pz, side * (ring + 1)], at * 4);
      }
    });
    const geometry = new T.BufferGeometry();
    for (const [name, array] of Object.entries(made)) geometry.setAttribute(name, new T.BufferAttribute(array, array.length / count));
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
	float count = ${either('count')}, along = ( link.x + fract( - ( link.w > 0.0 ? poseD.x : poseD.y ) * count / ${either('totalLen')} ) ) / count * ${samples.toFixed(1)};
	int here = int( along );
	vec4 place = mix( texelFetch( ringPath, ivec2( here % ${samples}, ring ), 0 ), texelFetch( ringPath, ivec2( ( here + 1 ) % ${samples}, ring ), 0 ), fract( along ) );
	vec2 lean = normalize( place.zw );`);
    text = swap(text, 'objectNormal = turned( objectNormal );', 'objectNormal.yz = vec2( lean.x * objectNormal.y - lean.y * objectNormal.z, lean.y * objectNormal.y + lean.x * objectNormal.z );\n\tobjectNormal = turned( objectNormal );');
    text = swap(text, 'transformed = posed( transformed );', 'transformed = posed( vec3( transformed.x + link.y, lean.x * transformed.y - lean.y * transformed.z + place.y, lean.y * transformed.y + lean.x * transformed.z + place.x + link.z ) );');
    shader.vertexShader = 'uniform highp sampler2D ringPath;\nattribute vec4 link;\n' + text;
  } });
  material.name = 'Player shoes';
  return material;
}

/** `made` 는 무리별로 합친 전차의 메시(merge.js 의 `fuse`), `paint` 는 그 재질의 묶음이다. */
export function playerNear({ made, paint }) {
  const { table, poses } = poseSheet(rows), pieces = piecesOf(made, frames, paint), levels = new Map(), kinds = new Map(), armed = [], sphere = new T.Sphere(middle, wide), around = new T.Sphere(middle, wide);
  const material = posePaint(twin(paint.material), poses, 'battle-player-fused');
  function put(name, geometries, material) {
    const mesh = new T.Mesh(geometries[0], material);
    mesh.name = 'Player ' + name; mesh.receiveShadow = mesh.userData.posed = true; mesh.matrixAutoUpdate = false;
    tankRoot.add(mesh);
    levels.set(mesh, Array.from({ length: tiers }, (_, i) => geometries[i] ?? null));
    return mesh;
  }
  const body = put('body', shapesOf(melt([...pieces.fused, ...noses(paint)], shapes.fused), sphere), material), shoes = put('shoes', shoeShapes(shapes, sphere), shoePaint(poses));
  // 띠와 붉은 렌즈는 재질의 값이 장마다 바뀌므로 원래 메시와 재질을 그대로 쓰고 도형만 바꾼다.
  const kept = ['left', 'right', 'lens'].flatMap(name => pieces[name].map(({ mesh, geometry }) => { levels.set(mesh, shapesOf(melt([{ geometry }], shapes[name]), geometry.boundingSphere)); mesh.geometry = levels.get(mesh)[0]; return mesh; }));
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
      if (!kinds.has(id)) kinds.set(id, melt(fused, shapes.arms[id]));
      for (const { mesh } of fused) { mesh.unseen = !bare; solid.push(mesh); }
      return rest.map(({ mesh }) => mesh);
    },
    /** 장면의 행렬을 맞춘 뒤에 부른다. 표의 값이 하나도 바뀌지 않았으면 올리지 않는다. */
    place() {
      if (!tankRoot.visible) return;
      inspect();
      if (choose()) arm();
      guns.visible = armed.length > 0 && !bare;
      changes = 0;
      inverse.copy(tankRoot.matrixWorld).invert();
      for (let i = 0; i < frames.length; i++) write(i, frames[i], isUp(frames[i], tankRoot));
      for (let i = 0; i < podTubeCells.length; i++) { const { nose } = podTubeCells[i]; write(frames.length + i, nose.parent, isUp(nose, tankRoot)); }
      around.radius = wide;
      for (let i = 0; i < armed.length; i++) {
        const { bones, slot } = armed[i].userData, row = moduleRow + i * moduleBones;
        for (let k = 0; k < bones.length; k++) write(row + k, bones[k], isUp(bones[k], armed[i]));
        // 무장 패드에 내려놓은 부포까지 담는다.
        if (!slot) around.radius = Math.max(around.radius, 5 + Math.hypot(table[row * 16 + 3], table[row * 16 + 7], table[row * 16 + 11]) + wide / 2);
      }
      if (changes) poses.needsUpdate = true;
    },
  };
}
