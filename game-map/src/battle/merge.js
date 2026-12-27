// 정본: [탱크와 적을 그리는 방법](../../../game-mode/README.md#탱크와-적을-그리는-방법)
// 원본 유닛은 부품 메쉬 수백 개로 되어 있다. 함께 움직이는 덩어리마다 한 메쉬로 합치고, 부품마다 다른 재질 값은 표(팔레트 텍스처)에서 읽어
// 한 재질로 그린다. 형상·법선·UV·재질 값은 원본 그대로다.
import * as T from 'three';
import { MeshStandardMaterial, registerLit } from './three.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { castLayer, castManyLayer } from '../shared/unit-layers.js';
import { dropVertices } from '../webgl-resources.js';
import { rankTriangles, widthOf } from '../world-real/span-ranks.js';

const rowTexels = 4, rows = 512;
const table = new Float32Array(rowTexels * rows * 4);
const palette = new T.DataTexture(table, rowTexels, rows, T.RGBAFormat, T.FloatType);
const index = new Map();

/** 재질 하나의 값을 표에 적고 줄 번호를 준다. `maps` 는 한 재질이 쓰는 그림 묶음이다. */
function row(material, maps) {
  const prior = maps.lines.get(material);
  if (prior !== undefined) return prior;
  const basic = material.isMeshBasicMaterial, glow = basic ? material.color : material.emissive, strength = basic ? 1 : material.emissiveIntensity;
  const normal = material.normalMap ? material.normalMap === maps.normalMap ? 1 : 2 : 0;
  const values = new Float32Array([
    ...(basic ? [0, 0, 0] : material.color.toArray()), basic ? 1 : 0,
    glow.r * strength, glow.g * strength, glow.b * strength, material.map ? 1 : 0,
    basic ? 1 : material.roughness, basic ? 0 : material.metalness, basic ? 0 : material.userData.reflects ?? material.envMapIntensity, material.normalScale?.x ?? 0,
    normal, material.roughnessMap ? 1 : 0, material.metalnessMap ? 1 : 0, 0,
  ]);
  // 각 그림은 재질에서 따로 읽는다. 표에는 실제로 넘기는 16개 값이 다를 때만 한 줄을 더 쓴다.
  const key = values.join();
  let at = index.get(key);
  if (at === undefined) {
    at = index.size;
    if (at >= rows) throw new Error('재질 표의 줄이 모자랍니다');
    table.set(values, at * rowTexels * 4);
    index.set(key, at);
    palette.needsUpdate = true;
  }
  maps.lines.set(material, at);
  return at;
}

const spinHead = `
attribute vec4 part;
#ifdef USE_INSTANCING_COLOR
  // 바퀴의 구른 거리(왼쪽, 오른쪽). 인스턴스 색 자리를 빌려 메쉬마다 따로 보낸다.
  #define ROLLED instanceColor
#else
  #define ROLLED vec3( 0.0 )
#endif
// part: 재질 표의 줄, 바퀴 축의 y·z, 반지름의 역수(왼쪽 +, 오른쪽 -, 0 은 돌지 않음).
void roll( inout vec3 p, bool point ) {
  if ( part.w == 0.0 ) return;
  float turn = ( part.w > 0.0 ? ROLLED.x : ROLLED.y ) * abs( part.w ), c = cos( turn ), s = sin( turn );
  vec2 at = point ? p.yz - part.yz : p.yz;
  p.yz = vec2( c * at.x - s * at.y, s * at.x + c * at.y ) + ( point ? part.yz : vec2( 0.0 ) );
}
`;
/** 바퀴가 도는 버텍스 셰이더. 인스턴스 색은 구른 거리이므로 색으로 곱하지 않는다. */
function rolling(shader) {
  shader.vertexShader = spinHead + shader.vertexShader
    .replace('#include <color_vertex>', '')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\troll( objectNormal, false );')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\troll( transformed, true );');
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '');
}

/** 그림 묶음(원본 재질의 색·법선·거칠기·금속 그림과, 다른 부품이 함께 쓰는 법선 그림)마다 재질 하나. */
export function fusedMaterial(id, { map, normalMap, roughnessMap, metalnessMap }, otherNormal = normalMap, lifetime) {
  const material = new MeshStandardMaterial({ map, normalMap, roughnessMap, metalnessMap, roughness: 1, metalness: 1, envMapIntensity: 1 });
  lifetime?.defer(() => material.dispose());
  material.name = 'Fused ' + id;
  material.onBeforeCompile = shader => {
    shader.uniforms.parts = { value: palette };
    shader.uniforms.otherNormal = { value: otherNormal };
    rolling(shader);
    shader.vertexShader = 'uniform sampler2D parts;\nflat varying vec4 partA, partB, partC, partD;\nattribute float receives;\nflat varying float receiving;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>
	int line = int( part.x + 0.5 );
	partA = texelFetch( parts, ivec2( 0, line ), 0 ); partB = texelFetch( parts, ivec2( 1, line ), 0 );
	partC = texelFetch( parts, ivec2( 2, line ), 0 ); partD = texelFetch( parts, ivec2( 3, line ), 0 );
	receiving = receives;`);
    const swap = (from, to) => { if (!shader.fragmentShader.includes(from)) throw new Error('합친 재질의 셰이더에서 바꿀 부분을 찾지 못했습니다: ' + from); shader.fragmentShader = shader.fragmentShader.replace(from, to); };
    const chunk = (name, edit) => swap(`#include <${name}>`, edit(T.ShaderChunk[name]));
    const take = (text, from, to) => { if (!text.includes(from)) throw new Error(`three ${T.REVISION}: ${from}`); return text.replaceAll(from, to); };
    shader.fragmentShader = 'uniform sampler2D otherNormal;\nflat varying vec4 partA, partB, partC, partD;\nflat varying float receiving;\n' + shader.fragmentShader;
    chunk('map_fragment', text => take(text, 'diffuseColor *= sampledDiffuseColor;', 'diffuseColor.rgb *= partA.rgb * mix( vec3( 1.0 ), sampledDiffuseColor.rgb, partB.a );'));
    chunk('roughnessmap_fragment', text => take(take(text, 'float roughnessFactor = roughness;', 'float roughnessFactor = partC.x;'), 'roughnessFactor *= texelRoughness.g;', 'roughnessFactor *= mix( 1.0, texelRoughness.g, partD.y );'));
    chunk('metalnessmap_fragment', text => take(take(text, 'float metalnessFactor = metalness;', 'float metalnessFactor = partC.y;'), 'metalnessFactor *= texelMetalness.b;', 'metalnessFactor *= mix( 1.0, texelMetalness.b, partD.z );'));
    chunk('normal_fragment_maps', text => {
      const from = text.match(/vec3 mapN = texture2D\( normalMap, vNormalMapUv \)\.xyz \* 2\.0 - 1\.0;/)?.[0];
      if (!from) throw new Error(`three ${T.REVISION}: 법선 그림 셰이더가 바뀌었습니다`);
      return take(take(text, from, 'vec3 mapN = ( partD.x > 1.5 ? texture2D( otherNormal, vNormalMapUv ) : texture2D( normalMap, vNormalMapUv ) ).xyz * 2.0 - 1.0;'), 'mapN.xy *= normalScale;', 'mapN.xy *= partC.w;')
        .replace(/normal = normalize\( tbn \* mapN \);/, 'if ( partD.x > 0.5 ) normal = normalize( tbn * mapN );');
    });
    chunk('emissivemap_fragment', () => 'totalEmissiveRadiance = partB.rgb * ( 1.0 - partA.a );');
    chunk('envmap_physical_pars_fragment', text => take(text, '* envMapIntensity', '* ( envMapIntensity * partC.z )'));
    chunk('lights_fragment_begin', text => take(text, 'receiveShadow', '( receiving > 0.5 )'));
    chunk('opaque_fragment', text => 'outgoingLight = mix( outgoingLight, partB.rgb, partA.a );\n' + text);
  };
  material.customProgramCacheKey = () => 'battle-fused';
  // 바퀴가 도는 메쉬는 인스턴스로 그린다. 한 재질을 두 방식이 나눠 쓰면 three 가 프레임마다 셰이더를 다시 고르므로 재질을 따로 둔다.
  const gear = twin(material);
  lifetime?.defer(() => gear.dispose());
  const maps = { id, map, normalMap, roughnessMap, metalnessMap, otherNormal, lines: new WeakMap() };
  return { material, gear, maps, lifetime, takes: m => (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && !m.transparent && m.visible && !m.wireframe && m.side === T.FrontSide && !m.emissiveMap && !m.bumpMap && !m.userData.alone
    && [['map', map], ['roughnessMap', roughnessMap], ['metalnessMap', metalnessMap]].every(([key, own]) => !m[key] || m[key] === own) && (!m.normalMap || m.normalMap === normalMap || m.normalMap === otherNormal) };
}

/** 같은 셰이더를 쓰는 재질 하나 더. */
export function twin(material) {
  // This material uses the same textures, including those whose source pixels are now on the GPU.
  const own = Object.create(material, { userData: { value: {} } }).clone();
  own.userData = { ...material.userData };
  own.onBeforeCompile = material.onBeforeCompile;
  own.customProgramCacheKey = material.customProgramCacheKey;
  return own;
}

/** 불빛의 세기를 `from()` 재질에서 읽게 한다. 전투가 화면에 없는 탐색에서도 시각에 따라 원본과 함께 켜지고 꺼진다. */
export const litAs = (material, from) => Object.defineProperty(material, 'emissiveIntensity', { configurable: true, get: () => from().emissiveIntensity });
/** 원본과 함께 켜지고 꺼지는 쌍둥이. */
export const litTwin = material => litAs(twin(material), () => material);

/** 그림을 따로 쓰는 바퀴(장갑차 타이어)의 재질. */
export function rollingMaterial(material) {
  const own = material.clone();
  registerLit(own);
  own.onBeforeCompile = rolling;
  own.customProgramCacheKey = () => 'battle-rolling';
  return own;
}

const inverse = new T.Matrix4(), relative = new T.Matrix4(), turn = new T.Matrix3(), v = new T.Vector3();
/** 메쉬들을 `anchor` 의 좌표로 한 지오메트리에 담는다. */
function geometryOf(anchor, list, { rowOf, wheels, full = true, lifetime }) {
  let vertices = 0, indices = 0;
  for (const { geometry } of list) { vertices += geometry.attributes.position.count; indices += geometry.index?.count ?? geometry.attributes.position.count; }
  // 올린 뒤 버리는 도형은 버퍼 풀에서 빌린다. 새로 잡으면 32기종을 조립하는 동안 버린 배열이 수거될 때까지 쌓인다.
  const room = (Type, count) => lifetime ? mapBuffers.array(Type, count).fill(0) : new Type(count);
  const position = room(Float32Array, vertices * 3), normal = full && room(Float32Array, vertices * 3), uv = full && room(Float32Array, vertices * 2), part = full && room(Float32Array, vertices * 4), receives = full && room(Uint8Array, vertices);
  const order = room(vertices > 65535 ? Uint32Array : Uint16Array, indices);
  let at = 0, to = 0;
  for (const mesh of list) {
    const { geometry } = mesh, { position: p, normal: n, uv: t } = geometry.attributes, wheel = wheels?.get(mesh);
    relative.multiplyMatrices(inverse, mesh.matrixWorld);
    turn.getNormalMatrix(relative);
    const line = full && rowOf ? rowOf(mesh.material) : 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(relative).toArray(position, (at + i) * 3);
      if (!full) continue;
      v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray(normal, (at + i) * 3);
      if (t) { uv[(at + i) * 2] = t.getX(i); uv[(at + i) * 2 + 1] = t.getY(i); }
      part[(at + i) * 4] = line;
      if (wheel) { part[(at + i) * 4 + 1] = wheel.y; part[(at + i) * 4 + 2] = wheel.z; part[(at + i) * 4 + 3] = wheel.k; }
      receives[at + i] = mesh.receiveShadow ? 1 : 0;
    }
    const count = geometry.index?.count ?? p.count, mirrored = relative.determinant() < 0;
    for (let i = 0; i < count; i += 3) {
      const a = at + (geometry.index?.getX(i) ?? i), b = at + (geometry.index?.getX(i + 1) ?? i + 1), c = at + (geometry.index?.getX(i + 2) ?? i + 2);
      order[to++] = a; order[to++] = mirrored ? c : b; order[to++] = mirrored ? b : c;
    }
    at += p.count;
  }
  const made = new T.BufferGeometry();
  // 원본과 다른 세션의 같은 이름 부품은 건드리지 않고, 여기에서 만든 도형만 반납한다.
  lifetime?.defer(() => made.dispose());
  made.setAttribute('position', new T.BufferAttribute(position, 3));
  if (full) {
    made.setAttribute('normal', new T.BufferAttribute(normal, 3));
    made.setAttribute('uv', new T.BufferAttribute(uv, 2));
    made.setAttribute('part', new T.BufferAttribute(part, 4));
    made.setAttribute('receives', new T.BufferAttribute(receives, 1));
  }
  made.setIndex(new T.BufferAttribute(order, 1));
  made.computeBoundingBox();
  made.computeBoundingSphere();
  // 전차의 도형은 전투를 다시 열 때 또 올리므로 원본을 남긴다. 적의 도형은 전투마다 새로 만든다.
  return lifetime ? dropVertices(made) : made;
}

const shadowOnly = new T.MeshBasicMaterial({ name: 'Battle shadow' });
/** 그림자 지도의 가장 촘촘한 한 칸(130m 범위에서 12.7cm)보다 좁은 살과 모서리의 단계. */
let fine = 1;
while (widthOf(fine + 1) < .127) fine++;
/** 그림자만 그리는 도형에서 그림자 지도 한 칸보다 좁은 덩어리와 면을 뺀다. 화면에 그리는 도형은 그대로다. */
export function thinCast(geometry) {
  if (geometry.userData.thin) return geometry;
  geometry.userData.thin = true;
  const { index: { array }, attributes: { position } } = geometry, kept = new Uint8Array(array.length / 3);
  rankTriangles(position.array, 0, position.count, array, 0, array.length, kept);
  geometry.setIndex(new T.BufferAttribute(array.filter((_, i) => kept[Math.floor(i / 3)] >= fine), 1));
  return geometry;
}

/** 궤도판의 그림자는 같은 자리의 상자가 드리운다. 판의 이빨(4~7cm)은 그림자 지도 한 칸보다 좁다. */
export function castShoes(shoes) {
  shoes.geometry.computeBoundingBox();
  const { boundingBox: box } = shoes.geometry, size = box.getSize(new T.Vector3()), at = box.getCenter(new T.Vector3());
  const shade = new T.InstancedMesh(new T.BoxGeometry(...size).translate(...at), shadowOnly, shoes.count);
  shade.instanceMatrix = shoes.instanceMatrix;
  shade.name = 'part shadow'; shade.userData.shadowOnly = true; shade.frustumCulled = false;
  shade.layers.set(castManyLayer);
  shoes.castShadow = false;
  shoes.parent.add(shade);
  return shade;
}
/** `root` 아래를 합친다. `moves` 는 따로 움직이는 무리, `leave` 는 그대로 두는 물체, `wheels` 는 메쉬 → 구르는 축 { y, z, k }(움직이는 무리의 좌표),
 * `dark` 는 잔해가 될 때 검은 강철이 되는 재질인지 답한다. 합친 메쉬의 목록을 돌려준다. */
export function fuse(root, options) {
  const steps = fuseSteps(root, options);
  let result;
  do { result = steps.next(); } while (!result.done);
  return result.value;
}
export function* fuseSteps(root, { moves = new Set(), leave = new Set(), wheels = new Map(), rolled, dark, fused }) {
  root.updateWorldMatrix(true, true);
  const made = [];
  const anchors = [root, ...moves];
  for (const anchor of anchors) {
    const own = [], others = new Map(), cast = [];
    (function walk(node) {
      for (const child of node.children) {
        if (moves.has(child) || leave.has(child) || child.userData.isHitProxy || child.userData.isBlurDisk) continue;
        if (child.isMesh && !child.isInstancedMesh && child.visible && child.material.visible) {
          if (fused.takes(child.material)) own.push(child);
          else { const key = wheels.has(child) && rolled?.get(child.material) || child.material; if (!others.has(key)) others.set(key, []); others.get(key).push(child); }
          if (child.castShadow) cast.push(child);
        }
        if (!child.isMesh || child.children.length) walk(child);
      }
    })(anchor);
    if (!own.length && !others.size) continue;
    inverse.copy(anchor.matrixWorld).invert();
    const put = (list, material, name) => {
      const rolls = list.some(mesh => wheels.has(mesh)), geometry = geometryOf(anchor, list, { rowOf: material === fused.material ? m => row(m, fused.maps) : null, wheels, lifetime: fused.lifetime });
      const mesh = rolls ? new T.InstancedMesh(geometry, material === fused.material ? fused.gear : material, 1) : new T.Mesh(geometry, material);
      if (rolls) { mesh.setMatrixAt(0, new T.Matrix4()); mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3), 3); mesh.userData.rolls = true; }
      mesh.name = name; mesh.userData.part = material.uuid;
      mesh.receiveShadow = material === fused.material || list[0].receiveShadow;
      mesh.renderOrder = list[0].renderOrder;
      // 정점이 이미 앵커의 좌표라 제자리에서 움직이지 않는다. 앵커의 행렬만 물려받는다.
      mesh.matrixAutoUpdate = false;
      anchor.add(mesh);
      made.push(mesh);
      return mesh;
    };
    if (own.length) {
      // 잔해가 되면 어두운 강철과 그을린 장갑 두 재질로 나뉜다.
      const ordered = dark ? [...own.filter(mesh => dark(mesh.material)), ...own.filter(mesh => !dark(mesh.material))] : own;
      const mesh = put(ordered, fused.material, 'Fused');
      if (dark) {
        const size = list => list.reduce((sum, { geometry }) => sum + (geometry.index?.count ?? geometry.attributes.position.count), 0), split = size(own.filter(each => dark(each.material)));
        mesh.geometry.addGroup(0, split, 0);
        mesh.geometry.addGroup(split, mesh.geometry.index.count - split, 1);
        mesh.userData.charred = true;
      }
    }
    for (const [material, list] of others) put(list, material, 'Fused ' + material.type);
    if (cast.length) {
      const shade = new T.Mesh(geometryOf(anchor, cast, { full: false, lifetime: fused.lifetime }), shadowOnly);
      shade.userData.shadowOnly = true; shade.userData.part = 'shadow';
      shade.layers.set(castLayer);
      shade.matrixAutoUpdate = false;
      anchor.add(shade);
    }
    for (const mesh of [...own, ...[...others.values()].flat()]) mesh.removeFromParent();
    yield;
  }
  // 비어 남은 무리는 행렬 계산만 늘린다.
  (function prune(node) {
    for (const child of [...node.children]) { prune(child); if (child.type === 'Group' && !child.children.length && !moves.has(child) && !leave.has(child)) child.removeFromParent(); }
  })(root);
  return made;
}
