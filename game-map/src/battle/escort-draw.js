// 정본: [호위전차](../../../game-mode/README.md#호위전차)
// 호위전차 네 대와 강하 컨테이너 네 기를 묶어 그린다. 포탑·포신·부포처럼 따로 움직이는 무리는 물체(Object3D)로만 남기고,
// 무리마다의 행렬을 표(poses)에 적어 버텍스 셰이더가 정점을 옮긴다. 보이는 것이 없으면 아무것도 그리지 않는다.
import * as T from 'three';
import { MeshBasicMaterial } from './three.js';
import { castLayer, unitLayer } from '../shared/unit-layers.js';
import { fuse, fusedMaterial, thinCast, twin } from './merge.js';
import { dropVertices } from '../webgl-resources.js';
import { unitLevel } from '../world-real/lod.js';
import { pbr, trackBandMatL, treadMat } from '../../../game-mode/src/tank/materials.js';
import { shtoraLensMat } from '../../../game-mode/src/tank/hull.js';
import { escortMoves, forgetEscortMold } from '../../../game-mode/src/escort/mesh.js';

const texels = 4, moduleBones = 4, linkPitch = .34, loopSamples = 512, trackSide = 1.62, shoeScale = .78;

// 행렬표를 읽는 셰이더 머리. 한 줄은 3×4 행렬과 값 네 개(구른 거리 왼쪽·오른쪽, 그을음, 노즐 밝기)다.
const poseHead = `
uniform highp sampler2D poses;
attribute float bone;
attribute float boneBase;
varying float vSoot;
vec4 poseA, poseB, poseC, poseD;
void takePose( float at ) {
  int line = int( at + 0.5 );
  poseA = texelFetch( poses, ivec2( 0, line ), 0 ); poseB = texelFetch( poses, ivec2( 1, line ), 0 );
  poseC = texelFetch( poses, ivec2( 2, line ), 0 ); poseD = texelFetch( poses, ivec2( 3, line ), 0 );
  vSoot = poseD.z;
}
vec3 posed( vec3 p ) { return vec3( dot( poseA, vec4( p, 1.0 ) ), dot( poseB, vec4( p, 1.0 ) ), dot( poseC, vec4( p, 1.0 ) ) ); }
vec3 turned( vec3 n ) { return vec3( dot( poseA.xyz, n ), dot( poseB.xyz, n ), dot( poseC.xyz, n ) ); }
`;
function swap(text, from, to) {
  if (!text.includes(from)) throw new Error('호위전차 셰이더에서 바꿀 부분을 찾지 못했습니다: ' + from);
  return text.replace(from, () => to);
}
/** 재질의 셰이더가 행렬표를 따르게 한다. `edit` 는 그 재질에만 드는 고침이다. */
function pose(material, poses, key, edit) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.poses = { value: poses };
    // 바퀴는 차체의 구른 거리로 돈다.
    let text = shader.vertexShader.replace('#define ROLLED vec3( 0.0 )', '#define ROLLED poseD.xyz');
    text = swap(text, 'void main() {', 'void main() {\n\ttakePose( boneBase + bone );');
    text = text.replace(/#include <beginnormal_vertex>(\s*roll\( objectNormal, false \);)?/, '$&\n\tobjectNormal = turned( objectNormal );')
      .replace(/#include <begin_vertex>(\s*roll\( transformed, true \);)?/, '$&\n\ttransformed = posed( transformed );');
    shader.vertexShader = poseHead + text;
    edit?.(shader);
  };
  material.customProgramCacheKey = () => 'battle-escort-' + key;
  return material;
}
/** 그을음 1 이면 격파된 기체다. 검게 타고 불이 꺼진다. */
function soot(shader) {
  shader.fragmentShader = 'varying float vSoot;\n' + swap(shader.fragmentShader, '#include <tonemapping_fragment>', 'gl_FragColor.rgb *= mix( 1.0, 0.13, vSoot );\n#include <tonemapping_fragment>');
}

const shapes = {
  fused: { position: 3, normal: 3, uv: 2, part: 4, receives: 1 },
  paint: { position: 3, normal: 3, uv: 2 },
  cast: { position: 3 },
};
/** 도형들을 하나로 잇고 정점마다 무리 번호를 적는다. `bone` 이 수면 그 도형 전체의 번호, 없으면 도형에 적힌 번호를 그대로 쓴다. */
function join(list, kind) {
  let vertices = 0, indices = 0;
  for (const { geometry } of list) { vertices += geometry.attributes.position.count; indices += geometry.index.count; }
  const made = new T.InstancedBufferGeometry(), bones = new Float32Array(vertices), order = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
  const sizes = Object.entries(shapes[kind]), arrays = sizes.map(([name, size]) => new (name === 'receives' ? Uint8Array : Float32Array)(vertices * size));
  let at = 0, to = 0;
  for (const { geometry, bone } of list) {
    const { attributes, index } = geometry, { count } = attributes.position;
    sizes.forEach(([name, size], i) => { if (attributes[name]) arrays[i].set(attributes[name].array, at * size); });
    if (bone === undefined) bones.set(attributes.bone.array, at); else bones.fill(bone, at, at + count);
    for (let i = 0; i < index.count; i++) order[to++] = index.getX(i) + at;
    at += count;
  }
  sizes.forEach(([name, size], i) => made.setAttribute(name, new T.BufferAttribute(arrays[i], size)));
  made.setAttribute('bone', new T.BufferAttribute(bones, 1));
  made.setIndex(new T.BufferAttribute(order, 1));
  return made;
}
/** 메쉬 하나를 무리의 좌표로 옮긴 도형. */
function settled(mesh, anchor) {
  const geometry = mesh.geometry.clone();
  geometry.applyMatrix4(new T.Matrix4().copy(anchor.matrixWorld).invert().multiply(mesh.matrixWorld));
  if (!geometry.index) geometry.setIndex([...Array(geometry.attributes.position.count).keys()]);
  return geometry;
}
/** 그리는 물체를 떼고 `keep` 의 무리만 남긴다. */
function strip(root, keep) {
  const drawn = [];
  root.traverse(object => { if (object.isMesh || object.isSprite) drawn.push(object); });
  for (const object of drawn) object.removeFromParent();
  (function prune(node) {
    for (const child of [...node.children]) { prune(child); if (!keep.has(child) && !child.children.length) child.removeFromParent(); }
  })(root);
}
const byAway = (a, b) => a.away - b.away;

/** `tanks` 는 buildEscortTankMesh, `pods` 는 createMolotDrop 의 것이다. 부른 뒤에는 이 물체들에 그리는 메쉬가 남지 않는다. */
export function escortDraw({ tanks, pods, lifetime }) {
  const bones = escortMoves.length, moduleRow = tanks.length * bones, podRow = moduleRow + tanks.length * moduleBones, rows = podRow + pods.length * 2;
  const table = new Float32Array(rows * texels * 4), poses = new T.DataTexture(table, texels, rows, T.RGBAFormat, T.FloatType);
  const own = each => { lifetime.defer(() => each.dispose()); return each; };
  own(poses);
  const group = new T.Group(), meshes = [];
  group.name = 'Battle escorts';
  const tankBound = new T.Sphere(), podBound = new T.Sphere(), allBound = new T.Sphere();
  const fused = fusedMaterial('escort', pbr, undefined, lifetime);
  // 여기서 이은 도형만 올린다. 이전 도형은 화면에 오르지 않는다.
  fused.lifetime = undefined;
  const material = own(pose(twin(fused.material), poses, 'fused', soot));
  const shade = own(pose(new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false }), poses, 'shadow'));
  // 그림자 층은 장면이 정한 재질 하나로 그린다. 자세를 따르려면 이 재질을 써야 한다.
  shade.allowOverride = false;

  /** `bases` 는 인스턴스마다 표에서 읽기 시작할 줄이다. */
  function put(name, geometry, paint, bases, bound, layer = unitLayer) {
    geometry.setAttribute('boneBase', new T.InstancedBufferAttribute(new Float32Array(bases), 1));
    geometry.instanceCount = bases.length;
    geometry.boundingSphere = bound;
    const mesh = new T.Mesh(dropVertices(own(geometry)), paint);
    mesh.name = 'Escort ' + name; mesh.visible = false;
    mesh.receiveShadow = layer === unitLayer; mesh.userData.shadowOnly = layer !== unitLayer;
    mesh.layers.set(layer);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  /** 한 덩이를 합쳐 [그릴 도형, 그림자 도형]을 준다. */
  function melt(root, moves, boneOf, options) {
    const made = fuse(root, { moves, fused, ...options }), other = made.find(mesh => mesh.material !== fused.material && mesh.material !== fused.gear), cast = [];
    if (other) throw new Error('호위전차의 재질 하나가 합쳐지지 않았습니다: ' + other.material.type);
    root.traverse(object => { if (object.userData.shadowOnly) cast.push(object); });
    const list = meshes => meshes.map(mesh => ({ geometry: mesh.geometry, bone: boneOf(mesh) }));
    for (const mesh of cast) thinCast(mesh.geometry);
    return [join(list(made), 'fused'), join(list(cast), 'cast')];
  }
  const slots = tanks.map((_, i) => i * bones), podSlots = pods.map((_, i) => podRow + i * 2);

  // ── 차체 ── 네 대가 같은 모양이므로 첫째 것을 합쳐 네 번 그린다.
  const [first] = tanks, { chassis, turretYaw } = first, turret = escortMoves.indexOf('turretYaw');
  const local = (mesh, anchor) => anchor.worldToLocal(mesh.getWorldPosition(new T.Vector3()));
  first.root.position.set(0, 0, 0); first.root.rotation.set(0, 0, 0);
  first.root.updateWorldMatrix(true, true);
  const wheels = new Map(first.wheels.map(({ mesh, side, radius }) => { const { y, z } = local(mesh, chassis); return [mesh, { y, z, k: side / radius }]; }));
  const bands = [];
  let lens;
  first.root.traverse(object => { if (object.userData.band) bands.push(object); if (object.material === shtoraLensMat) lens = object; });
  const bandShape = join(bands.map(mesh => ({ geometry: settled(mesh, chassis), bone: 0 })), 'paint');
  bandShape.setAttribute('side', new T.Float32BufferAttribute(bands.flatMap(mesh => Array(mesh.geometry.attributes.position.count).fill(mesh.userData.band)), 1));
  const lensShape = join([{ geometry: settled(lens, turretYaw), bone: turret }], 'paint');
  const haloAt = local(first.halo, turretYaw), haloSize = first.halo.getWorldScale(new T.Vector3()).x, ringPart = settled(first.slotRing, turretYaw);
  const [bodyShape, bodyShade] = melt(first.root, new Set(escortMoves.map(name => first[name])), mesh => escortMoves.indexOf(mesh.parent.name),
    { wheels, leave: new Set([first.shoeMesh, first.halo, first.flash, first.slotRing, first.slotMount, lens, ...bands]) });
  const body = put('body', bodyShape, material, slots, tankBound), bodyCast = put('body shadow', bodyShade, shade, slots, tankBound, castLayer);

  // ── 부포 ── 네 종이 저마다 한 대이므로 한 도형에 담아 한 번 그린다. 정점의 무리 번호가 곧 표의 줄이다.
  const mounts = tanks.map(({ slotMod }) => slotMod ? [slotMod, slotMod.userData.head, slotMod.userData.spinPart, slotMod.userData.barrelGrp, ...slotMod.userData.barrelGrps ?? []].filter(Boolean) : []);
  if (mounts.some(list => list.length > moduleBones)) throw new Error('부포의 움직이는 무리가 자리보다 많습니다');
  const armed = [], armedCast = [];
  mounts.forEach((list, i) => {
    if (!list.length) return;
    const [mod, ...moves] = list, seat = mod.parent;
    mod.removeFromParent();
    const [shape, cast] = melt(mod, new Set(moves), mesh => moduleRow + i * moduleBones + list.indexOf(mesh.parent));
    seat.add(mod);
    armed.push({ geometry: shape }); armedCast.push({ geometry: cast });
  });
  const guns = put('guns', join(armed, 'fused'), material, [0], tankBound), gunsCast = put('guns shadow', join(armedCast, 'cast'), shade, [0], tankBound, castLayer);

  // ── 궤도 ── 띠는 기체마다 다르게 흐르고, 궤도판은 가까운 기체만 그린다.
  const band = put('bands', bandShape, own(pose(twin(trackBandMatL), poses, 'band', shader => {
    shader.vertexShader = 'attribute float side;\n' + swap(shader.vertexShader, '#include <uv_vertex>',
      `#include <uv_vertex>\n\tvMapUv = vNormalMapUv = uv + vec2( 0.0, ( side > 0.0 ? poseD.x : poseD.y ) / ${linkPitch.toFixed(3)} );`);
    soot(shader);
  })), slots, tankBound);
  // 궤도 고리 한 바퀴의 자리와 기울기. 궤도판의 행렬을 프레임마다 짜지 않고 셰이더가 읽는다.
  const { segs, totalLen } = first, loop = new Float32Array(loopSamples * 4);
  for (let i = 0; i < loopSamples; i++) {
    const along = i / loopSamples * totalLen, seg = segs.find(each => along >= each.start && along <= each.start + each.len) ?? segs[0], share = (along - seg.start) / (seg.len || 1);
    loop.set([seg.a[0] + (seg.b[0] - seg.a[0]) * share, seg.a[1] + (seg.b[1] - seg.a[1]) * share, Math.cos(seg.ang), -Math.sin(seg.ang)], i * 4);
  }
  const loopPath = own(new T.DataTexture(loop, loopSamples, 1, T.RGBAFormat, T.FloatType));
  loopPath.needsUpdate = true;
  const { geometry: shoeShape } = first.shoeMesh, shoeCount = first.shoes.length;
  const shoeGeometry = join([{ geometry: settled({ geometry: shoeShape, matrixWorld: new T.Matrix4() }, { matrixWorld: new T.Matrix4() }), bone: 0 }], 'paint');
  shoeGeometry.setAttribute('link', new T.InstancedBufferAttribute(new Float32Array(tanks.flatMap(() => first.shoes.flatMap(({ phase, side }) => [phase, side]))), 2));
  const shoes = put('shoes', shoeGeometry, own(pose(twin(treadMat), poses, 'shoes', shader => {
    shader.uniforms.loopPath = { value: loopPath };
    let text = swap(shader.vertexShader, 'takePose( boneBase + bone );', `takePose( boneBase + bone );
	float u = fract( link.x - ( link.y > 0.0 ? poseD.x : poseD.y ) / ${totalLen.toFixed(5)} ) * ${loopSamples.toFixed(1)};
	int here = int( u ) % ${loopSamples};
	vec4 place = mix( texelFetch( loopPath, ivec2( here, 0 ), 0 ), texelFetch( loopPath, ivec2( ( here + 1 ) % ${loopSamples}, 0 ), 0 ), fract( u ) );
	vec2 lean = normalize( place.zw );`);
    text = swap(text, 'objectNormal = turned( objectNormal );', 'objectNormal.yz = vec2( lean.x * objectNormal.y - lean.y * objectNormal.z, lean.y * objectNormal.y + lean.x * objectNormal.z );\n\tobjectNormal = turned( objectNormal );');
    text = swap(text, 'transformed = posed( transformed );', `transformed *= ${shoeScale};
	transformed.yz = vec2( lean.x * transformed.y - lean.y * transformed.z, lean.y * transformed.y + lean.x * transformed.z ) + place.yx;
	transformed.x += link.y * ${trackSide};
	transformed = posed( transformed );`);
    shader.vertexShader = 'uniform highp sampler2D loopPath;\nattribute vec2 link;\n' + text;
    soot(shader);
  })), slots.flatMap(row => Array(shoeCount).fill(row)), tankBound);
  const eyes = put('lens', lensShape, own(pose(twin(shtoraLensMat), poses, 'lens', soot)), slots, tankBound);

  // ── 컨테이너 ── 몸통과 문이 무리 둘이다.
  const [pod] = pods;
  for (const part of [pod.root, pod.frontDoor]) { part.position.set(0, 0, 0); part.rotation.set(0, 0, 0); part.updateWorldMatrix(true, true); }
  const nozzleFlames = pod.nozzles.map(({ flame }) => flame), flameParts = nozzleFlames.map(flame => settled(flame, pod.root)), stencilPart = settled(pod.stencilPlate, pod.frontDoor);
  const [hull, hullCast] = melt(pod.root, new Set(), () => 0, { leave: new Set(nozzleFlames) }), [door, doorCast] = melt(pod.frontDoor, new Set(), () => 1, { leave: new Set([pod.stencilPlate]) });
  const crate = put('containers', join([{ geometry: hull }, { geometry: door }], 'fused'), material, podSlots, podBound);
  const crateCast = put('containers shadow', join([{ geometry: hullCast }, { geometry: doorCast }], 'cast'), shade, podSlots, podBound, castLayer);
  const stencil = put('stencil', join([{ geometry: stencilPart, bone: 1 }], 'paint'), own(pose(twin(pod.stencilPlate.material), poses, 'stencil', soot)), podSlots, podBound);

  // ── 빛 ── 부포 자리 고리, 붉은 후광, 노즐 불꽃을 한 번에 그린다. 색에 불투명도를 미리 곱하고, 더하는 것은 뒤를 가리지 않는다.
  const data = { position: [], corner: [], tint: [], mode: [], bone: [] }, order = [];
  /** mode: 0 고리, 1 늘 화면을 보는 후광, 2 노즐 불꽃. */
  function light(mode, bone, { r, g, b }, position, index, corner) {
    const from = data.bone.length, count = position.length / 3;
    for (let i = 0; i < position.length; i++) data.position.push(position[i]);
    for (let i = 0; i < count; i++) { data.corner.push(corner ? corner[i * 2] : 0, corner ? corner[i * 2 + 1] : 0); data.tint.push(r, g, b); data.mode.push(mode); data.bone.push(bone); }
    for (const i of index) order.push(from + i);
  }
  const { color: ringHue, opacity: ringShare } = first.slotRing.material, { color: flameHue } = nozzleFlames[0].material;
  tanks.forEach((_, i) => {
    light(0, i * bones + turret, ringHue, ringPart.attributes.position.array, ringPart.index.array);
    light(1, i * bones + turret, { r: 1, g: 1, b: 1 }, Array(4).fill(haloAt.toArray()).flat(), [0, 1, 2, 0, 2, 3], [-.5, -.5, .5, -.5, .5, .5, -.5, .5]);
  });
  pods.forEach((_, i) => { for (const { attributes, index } of flameParts) light(2, podRow + i * 2, flameHue, attributes.position.array, index.array); });
  const glowShape = new T.InstancedBufferGeometry();
  for (const [name, size] of Object.entries({ position: 3, corner: 2, tint: 3, mode: 1, bone: 1 })) glowShape.setAttribute(name, new T.Float32BufferAttribute(data[name], size));
  glowShape.setAttribute('uv', new T.Float32BufferAttribute(data.corner.map(value => value + .5), 2));
  glowShape.setIndex(order);
  const beam = { value: 0 }, haze = own(new MeshBasicMaterial({
    map: first.halo.material.map, transparent: true, depthWrite: false, blending: T.CustomBlending,
    blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  }));
  const glow = put('lights', glowShape, pose(haze, poses, 'lights', shader => {
    shader.uniforms.beam = beam;
    shader.vertexShader = 'uniform float beam;\nattribute vec2 corner;\nattribute vec3 tint;\nattribute float mode;\nvarying vec4 vGlow;\nvarying float vMode;\n' + swap(shader.vertexShader, '#include <project_vertex>', `
	vMode = mode;
	vGlow = vec4( tint, mode < 0.5 ? ${ringShare.toFixed(3)} : mode < 1.5 ? beam * ( 1.0 - poseD.z ) : poseD.w );
	vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
	mvPosition.xy += corner * ${haloSize.toFixed(3)} * step( 0.001, dot( poseA.xyz, poseA.xyz ) );
	gl_Position = projectionMatrix * mvPosition;`);
    const text = swap(shader.fragmentShader, '#include <map_fragment>', 'vec4 halo = vMode > 0.5 && vMode < 1.5 ? texture2D( map, vMapUv ) : vec4( 1.0 );\n\tdiffuseColor = vec4( vGlow.rgb * halo.rgb, vGlow.a * halo.a );');
    shader.fragmentShader = 'varying vec4 vGlow;\nvarying float vMode;\n' + swap(text, '#include <premultiplied_alpha_fragment>', 'gl_FragColor.rgb *= gl_FragColor.a;\n\tif ( vMode > 0.5 ) gl_FragColor.a = 0.0;');
  }), [0], allBound);
  glow.receiveShadow = false; glow.renderOrder = 1;

  // ── 떼기 ── 자세는 표에서 읽으므로 무리만 남기고, 본의 도형은 버린다.
  tanks.forEach((tank, i) => {
    strip(tank.root, new Set([...escortMoves.map(name => tank[name]), tank.slotMount, ...mounts[i]]));
    tank.updateShoes = () => {};
    tank.wheels.length = 0;
  });
  for (const { root, frontDoor } of pods) for (const part of [root, frontDoor]) strip(part, new Set());
  forgetEscortMold();

  const anchor = group.position, states = tanks.map((_, index) => ({ index, level: 2, away: 0 })), seen = [];
  const tankRoots = tanks.map(tank => tank.root), podRoots = pods.flatMap(({ root, frontDoor }) => [root, frontDoor]);
  function write(row, object, e0, e1, e2, e3) {
    const m = object.matrixWorld.elements, at = row * texels * 4;
    table[at] = m[0]; table[at + 1] = m[4]; table[at + 2] = m[8]; table[at + 3] = m[12] - anchor.x;
    table[at + 4] = m[1]; table[at + 5] = m[5]; table[at + 6] = m[9]; table[at + 7] = m[13] - anchor.y;
    table[at + 8] = m[2]; table[at + 9] = m[6]; table[at + 10] = m[10]; table[at + 11] = m[14] - anchor.z;
    table[at + 12] = e0; table[at + 13] = e1; table[at + 14] = e2; table[at + 15] = e3;
  }
  /** 보이는 물체를 모두 담는 공. 하나도 없으면 false. */
  function enclose(bound, list, reach) {
    const { center } = bound;
    let count = 0, wide = 0;
    center.set(0, 0, 0);
    for (let i = 0; i < list.length; i++) if (list[i].visible) { center.add(list[i].position); count++; }
    if (!count) return false;
    center.divideScalar(count);
    for (let i = 0; i < list.length; i++) if (list[i].visible) wide = Math.max(wide, center.distanceTo(list[i].position));
    center.sub(anchor);
    bound.radius = wide + reach;
    return true;
  }
  let warming = false;
  return {
    group, meshes,
    /** 기체의 자세를 표에 옮긴다. 공은 격파 때 날아가는 포탑까지 담는다. `scale` 은 1m 앞의 1m 가 차지하는 화소다. */
    sync(origin, eye, scale) {
      if (warming) return;
      anchor.copy(origin);
      const tanksUp = enclose(tankBound, tankRoots, 14), podsUp = enclose(podBound, podRoots, 7);
      body.visible = bodyCast.visible = guns.visible = gunsCast.visible = band.visible = eyes.visible = tanksUp;
      crate.visible = crateCast.visible = stencil.visible = podsUp;
      glow.visible = tanksUp || podsUp;
      shoes.visible = false;
      if (!glow.visible) return;
      if (tanksUp) { allBound.copy(tankBound); if (podsUp) allBound.union(podBound); } else allBound.copy(podBound);
      table.fill(0);
      seen.length = 0;
      for (let i = 0; i < tanks.length; i++) {
        const { root } = tanks[i], state = states[i];
        if (!root.visible) continue;
        root.updateWorldMatrix(false, true);
        state.away = eye.distanceTo(root.position);
        state.level = unitLevel(state.level, scale * 8 / Math.max(1, state.away));
        seen.push(state);
      }
      // 보이는 기체만 가까운 것부터 앞줄에 채워 그 수만큼 그린다. 궤도판은 가까운 기체의 것만 그린다.
      seen.sort(byAway);
      let near = 0;
      for (let slot = 0; slot < seen.length; slot++) {
        const { index, level } = seen[slot], tank = tanks[index], { left, right } = tank.tracks, dark = tank.soot ?? 0, list = mounts[index];
        if (level === 0) near = slot + 1;
        for (let k = 0; k < bones; k++) write(slot * bones + k, tank[escortMoves[k]], left, right, dark, 0);
        for (let k = 0; k < list.length; k++) write(moduleRow + index * moduleBones + k, list[k], 0, 0, dark, 0);
      }
      for (let i = 0; i < pods.length; i++) {
        const { root, frontDoor, burn } = pods[i], row = podRow + i * 2;
        if (root.visible) { root.updateWorldMatrix(false, true); write(row, root, 0, 0, 0, burn); }
        if (frontDoor.visible) { frontDoor.updateWorldMatrix(false, true); write(row + 1, frontDoor, 0, 0, 0, 0); }
      }
      body.geometry.instanceCount = bodyCast.geometry.instanceCount = band.geometry.instanceCount = eyes.geometry.instanceCount = seen.length;
      shoes.visible = near > 0;
      shoes.geometry.instanceCount = near * shoeCount;
      const pulse = eyes.material.emissiveIntensity = shtoraLensMat.emissiveIntensity;
      beam.value = .38 + (pulse - 1.26) * .36;
      poses.needsUpdate = true;
    },
    /** 로딩 화면의 첫 그림에 함께 그려 셰이더와 버퍼를 올린다. 행렬이 모두 0 이라 화소는 생기지 않는다. */
    rehearse(origin) {
      warming = true;
      anchor.copy(origin);
      table.fill(0);
      poses.needsUpdate = true;
      for (const bound of [tankBound, podBound, allBound]) { bound.center.set(0, 0, 0); bound.radius = 60; }
      for (const mesh of meshes) mesh.visible = true;
    },
    opened() {
      warming = false;
      for (const mesh of meshes) mesh.visible = false;
    },
  };
}
