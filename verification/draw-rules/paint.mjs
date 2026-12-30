// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 그린 재질의 셰이더를 실제 값으로 돌려 본다. 줄마다 어디에 서는지, 화소 하나가 그림을 몇 번 읽는지, 읽는 자리가 시간에 따라 움직이는지 센다.
import { Matrix3, Matrix4, ShaderLib, UniformsUtils, Vector3 } from 'three';
import { prepared, shader } from './glsl.mjs';
import { cellsSent } from './shots.mjs';

const libs = { MeshBasicMaterial: 'basic', MeshLambertMaterial: 'lambert', MeshPhongMaterial: 'phong', MeshStandardMaterial: 'physical', MeshPhysicalMaterial: 'physical', MeshMatcapMaterial: 'matcap', PointsMaterial: 'points', LineBasicMaterial: 'basic', SpriteMaterial: 'sprite', MeshDepthMaterial: 'depth' };
const maps = { map: 'MAP', alphaMap: 'ALPHAMAP', lightMap: 'LIGHTMAP', aoMap: 'AOMAP', bumpMap: 'BUMPMAP', normalMap: 'NORMALMAP', displacementMap: 'DISPLACEMENTMAP', emissiveMap: 'EMISSIVEMAP', roughnessMap: 'ROUGHNESSMAP', metalnessMap: 'METALNESSMAP', specularMap: 'SPECULARMAP' };
const before = `uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
#ifdef USE_INSTANCING
attribute mat4 instanceMatrix;
#endif
#ifdef USE_INSTANCING_COLOR
attribute vec3 instanceColor;
#endif
attribute vec3 position; attribute vec3 normal; attribute vec2 uv;
#ifdef USE_UV1
attribute vec2 uv1;
#endif
#ifdef USE_UV2
attribute vec2 uv2;
#endif
#ifdef USE_TANGENT
attribute vec4 tangent;
#endif
#if defined( USE_COLOR_ALPHA )
attribute vec4 color;
#elif defined( USE_COLOR )
attribute vec3 color;
#endif
`, after = `uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;
#include <colorspace_pars_fragment>
vec4 linearToOutputTexel( vec4 value ) { return value; }
float luminance( const in vec3 rgb ) { return dot( rgb, vec3( .2126, .7152, .0722 ) ); }
vec3 toneMapping( vec3 color ) { return color; }
`;
const lights = { NUM_DIR_LIGHTS: 1, NUM_DIR_LIGHT_SHADOWS: 1, NUM_SPOT_LIGHTS: 0, NUM_SPOT_LIGHT_SHADOWS: 0, NUM_SPOT_LIGHT_MAPS: 0, NUM_SPOT_LIGHT_COORDS: 0, NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS: 0, NUM_RECT_AREA_LIGHTS: 0, NUM_POINT_LIGHTS: 0, NUM_POINT_LIGHT_SHADOWS: 0, NUM_HEMI_LIGHTS: 1, NUM_CLIPPING_PLANES: 0, UNION_CLIPPING_PLANES: 0 };

/** 렌더러가 재질과 메시를 보고 정하는 define(WebGLPrograms.getParameters). */
function definesOf({ object, geometry, material }, scene) {
  const own = { ...material.defines, ...lights }, { attributes } = geometry, environment = material.isMeshStandardMaterial && (material.envMap ?? scene.environment);
  if (material.isShaderMaterial) return { ...own, USE_INSTANCING: Boolean(object.isInstancedMesh), USE_INSTANCING_COLOR: Boolean(object.instanceColor), USE_FOG: Boolean(material.fog && scene.fog), USE_COLOR: material.vertexColors === true };
  for (const [name, define] of Object.entries(maps)) if (material[name]) { own['USE_' + define] = true; own[define + '_UV'] = ['uv', 'uv1', 'uv2', 'uv3'][material[name].channel ?? 0]; own[material[name].channel ? 'USE_UV' + material[name].channel : 'USE_UV'] = true; }
  return { ...own, STANDARD: material.isMeshStandardMaterial === true, USE_NORMALMAP_TANGENTSPACE: Boolean(material.normalMap), USE_FOG: Boolean(material.fog !== false && scene.fog), FOG_EXP2: Boolean(scene.fog?.isFogExp2), FLAT_SHADED: Boolean(material.flatShading), DOUBLE_SIDED: material.side === 2, FLIP_SIDED: material.side === 1,
    USE_COLOR: Boolean(material.vertexColors && attributes.color), USE_COLOR_ALPHA: Boolean(material.vertexColors && attributes.color?.itemSize === 4), USE_INSTANCING: Boolean(object.isInstancedMesh), USE_INSTANCING_COLOR: Boolean(object.instanceColor),
    USE_ALPHATEST: material.alphaTest > 0, USE_SHADOWMAP: Boolean(object.receiveShadow && material.lights !== false && !material.isMeshBasicMaterial), SHADOWMAP_TYPE_PCF: true, USE_SIZEATTENUATION: Boolean(material.sizeAttenuation), TONE_MAPPING: false, OPAQUE: !material.transparent,
    ...environment && { USE_ENVMAP: true, ENVMAP_TYPE_PMREM: true, ENVMAP_MAX_LOD: '8.0', ENVMAP_MODE_REFLECTION: true, ENVMAP_BLENDING_NONE: true } };
}

const told = new WeakMap(), compiled = new Map();
/** 재질이 렌더러에 넘기는 글과 값. onBeforeCompile 까지 거친 것이고 재질마다 하나만 만들어 이어 쓴다. 게임이 그 값을 붙들어 두고 장마다 고치기 때문이다. */
export function shaderOf(material, renderer) {
  let found = told.get(material);
  if (!found) {
    const lib = ShaderLib[libs[material.type]];
    if (!lib && !material.isShaderMaterial) throw new Error(`${material.type} 의 셰이더를 모릅니다`);
    const given = lib ? { uniforms: UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: material.defines } : { uniforms: material.uniforms, vertexShader: material.vertexShader, fragmentShader: material.fragmentShader, defines: material.defines };
    material.onBeforeCompile(given, renderer);
    told.set(material, found = { given, last: new Map(), moving: new Set() });
  }
  return found;
}
/** 장마다 바뀌는 수(시각, 나이)를 적어 둔다. */
function watch({ given, last, moving }) {
  for (const [name, { value } = {}] of Object.entries(given.uniforms)) if (typeof value === 'number') { if (last.has(name) && last.get(name) !== value) moving.add(name); last.set(name, value); }
}

const shape = (value, type) => {
  if (type.of) return Array.from({ length: type.array ?? value?.length ?? 0 }, (_, i) => shape(value?.[i], type.of));
  if (value?.elements) return Array.from(value.elements);
  if (value?.isColor) return [value.r, value.g, value.b];
  if (value?.isVector2 || value?.isVector3 || value?.isVector4 || value?.isQuaternion) return value.toArray();
  return value?.buffer || Array.isArray(value) ? Array.from(value) : value;
};
/** 렌더러가 넣어 주는 값. 그림자와 하늘빛은 읽는 길이 열리게만 넣는다. */
function builtIn({ object, material }, camera) {
  const view = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld), inside = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .5, .5, .5, 1], one = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const values = { modelMatrix: object.matrixWorld, modelViewMatrix: view, projectionMatrix: camera.projectionMatrix, viewMatrix: camera.matrixWorldInverse, normalMatrix: new Matrix3().getNormalMatrix(view), cameraPosition: new Vector3().setFromMatrixPosition(camera.matrixWorld), isOrthographic: camera.isOrthographicCamera === true, receiveShadow: object.receiveShadow, directionalShadowMatrix: [{ elements: inside }], toneMappingExposure: 1, opacity: material.opacity, diffuse: material.color, alphaTest: material.alphaTest };
  for (const name of Object.keys(maps)) if (material[name]) { values[name] = material[name]; values[name + 'Transform'] = { elements: one }; }
  return values;
}
function program(draw, scene, renderer) {
  const source = shaderOf(draw.material, renderer), { material } = draw, defines = definesOf(draw, scene), raw = material.isRawShaderMaterial, key = [source.given.vertexShader, source.given.fragmentShader, JSON.stringify(defines)].join('\n');
  let made = compiled.get(key);
  if (!made) compiled.set(key, made = { vertex: shader(prepared((raw ? '' : before) + source.given.vertexShader, defines)), fragment: shader(prepared((raw ? '' : after) + source.given.fragmentShader, defines)) });
  return { ...made, source };
}
const outside = marks => marks.has('varying') || marks.has('in') || marks.has('out');
const lerp = (values, weights) => typeof values[0] === 'boolean' ? values[0] : Array.isArray(values[0]) ? values[0].map((each, k) => typeof each === 'object' ? lerp(values.map(value => value[k]), weights) : values.reduce((sum, value, i) => sum + value[k] * weights[i], 0)) : values.reduce((sum, value, i) => sum + value * weights[i], 0);

/** 그린 것 하나를 돌릴 준비를 한다. */
export function runner(draw, { camera, scene, renderer }) {
  const { vertex, fragment, source } = program(draw, scene, renderer), { object, geometry } = draw, given = builtIn(draw, camera), { attributes, index } = geometry, varyings = vertex.globals.filter(({ marks }) => outside(marks) && !marks.has('attribute'));
  watch(source);
  const fields = vertex.globals.filter(({ marks }) => marks.has('attribute')).map(({ name, type }) => {
    const from = name === 'instanceMatrix' ? object.instanceMatrix : name === 'instanceColor' ? object.instanceColor : attributes[name];
    return from && { name, single: type === 'float', from, many: Boolean(from.isInstancedBufferAttribute || from.data?.isInstancedInterleavedBuffer), step: from.meshPerAttribute ?? from.data?.meshPerAttribute ?? 1 };
  }).filter(Boolean);
  const read = (from, i) => { const { itemSize } = from, array = from.data?.array ?? from.array ?? from.sent, start = from.data ? i * from.data.stride + from.offset : i * itemSize; const out = Array.from(array.subarray(start, start + itemSize)); return from.normalized ? out.map(each => each / (array instanceof Uint8Array ? 255 : 65535)) : out; };
  /** 바깥 값을 넣는다. `shift` 는 시각처럼 장마다 바뀌는 수에 더하는 초다. */
  function load(half, shift) {
    for (const { name, type, marks } of half.globals) if (marks.has('uniform')) {
      let value = name in given && !(draw.material.isShaderMaterial && name in source.given.uniforms) ? given[name] : source.given.uniforms[name]?.value;
      if (typeof value === 'number' && shift && source.moving.has(name)) value += shift;
      // 렌더러가 채우는 목록(빛과 그 그림자)은 여기서 비어 있다. 셰이더가 적은 크기의 0을 그대로 쓴다.
      if (value !== undefined && value !== null && !(Array.isArray(value) && !value.length)) half.set(name, shape(value, type));
    }
  }
  load(vertex, 0); load(fragment, 0);
  /** 카메라에서 나오는 값의 이름. */
  const placed = ['modelViewMatrix', 'viewMatrix', 'normalMatrix', 'cameraPosition'];
  /** 정점 하나. `row` 는 인스턴스의 번호다. */
  function stand(row, at) {
    vertex.set('gl_InstanceID', row); vertex.set('gl_VertexID', at);
    for (const { name, from, many, step, single } of fields) { const value = read(from, many ? Math.floor(row / step) : at); vertex.set(name, single ? value[0] : value); }
    vertex.run();
    return { clip: vertex.get('gl_Position').slice(), passed: varyings.map(({ name }) => { const value = vertex.get(name); return Array.isArray(value) ? value.slice() : value; }) };
  }
  const corner = i => index ? index.getX(i) : i;
  return {
    /** 카메라만 `camera` 로 바꾼다. */
    move(camera) { const next = builtIn(draw, camera); for (const half of [vertex, fragment]) for (const { name, type, marks } of half.globals) if (marks.has('uniform') && placed.includes(name)) half.set(name, shape(next[name], type)); },
    corner, stand, source, pointSize: () => vertex.get('gl_PointSize'),
    /** `corners` 를 `weights` 로 섞은 자리의 화소 하나. */
    look(corners, weights, fill) { varyings.forEach(({ name }, i) => fragment.set(name, lerp(corners.map(each => each.passed[i]), weights))); fragment.set('gl_PointCoord', [.5, .5]); return fragment.run(fill); },
    /** 시각처럼 장마다 바뀌는 수를 `shift` 초 뒤로 옮겨 놓고 `work` 를 한다. */
    later(shift, work) { load(vertex, shift); load(fragment, shift); try { return work(); } finally { load(vertex, 0); load(fragment, 0); } },
  };
}

/** 한 묶음에서 돌려 보는 줄의 수와, 한 줄에서 자리를 재는 꼭짓점의 수. */
const rowsMost = 32, cornersMost = 24, spots = [[1 / 3, 1 / 3, 1 / 3], [.8, .1, .1]], fills = [[.5, .5, .5, 1], [1, 1, 1, 1]];
const evenly = (count, most) => count <= most ? Array.from({ length: count }, (_, i) => i) : Array.from({ length: most }, (_, i) => Math.floor((i + .5) * count / most));
/** 네 꼭짓점의 자리가 한 판 위에 있는 도형인가. 자리가 없는 도형은 셰이더가 카메라를 보는 판으로 편다. */
function flat({ attributes: { position } }) {
  if (!position) return true;
  const low = [Infinity, Infinity, Infinity], high = low.map(() => -Infinity);
  for (let i = 0; i < position.count; i++) [position.getX(i), position.getY(i), position.getZ(i)].forEach((value, k) => { low[k] = Math.min(low[k], value); high[k] = Math.max(high[k], value); });
  const spans = high.map((value, k) => value - low[k]);
  return Math.min(...spans) < Math.max(...spans) * .001;
}
/** 땅에 누운 띠인가. 삼각형이 모두 45도보다 덜 기울었으면 두께가 없는 표시다. */
function lying({ attributes: { position }, index }) {
  if (!position) return false;
  const at = (i, k) => position.getComponent(index ? index.getX(i) : i, k), count = index ? index.count : position.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const [x, y, z] = [0, 1, 2].map(k => at(i + 1, k) - at(i, k)), [a, b, c] = [0, 1, 2].map(k => at(i + 2, k) - at(i, k)), normal = [y * c - z * b, z * a - x * c, x * b - y * a];
    if (Math.abs(normal[1]) < Math.hypot(...normal) * Math.SQRT1_2) return false;
  }
  return true;
}
const flats = new WeakMap(), isFlat = geometry => { if (!flats.has(geometry)) flats.set(geometry, flat(geometry)); return flats.get(geometry); };
const same = (a, b) => a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) < 1e-6 * Math.max(1, Math.abs(value)));
const drift = (a, b) => { const noise = ({ reads }) => reads.filter(({ texture }) => texture?.wrapS === 1000).flatMap(({ uv }) => uv); return !same(noise(a), noise(b)) || !same(a.hashes, b.hashes); };

/** 줄 `row` 가 어느 덩이의 것인가. 게임이 도형에 줄의 표시(render/effect-rows.js 의 `userData.rows`)를 적어 둔 묶음만 답한다. */
export function ownerOf({ userData: { rows } }, row) {
  return rows && { rows: rows.data, effect: rows.effect, key: Array.from(rows.data.subarray(row * rows.width, row * rows.width + rows.same)).join(' ') };
}

/**
 * 보낸 명령 하나를 낱개로 돌려 본다. 줄로 보낸 것에는 줄의 번호(`line`)와 주인(`owner`), 모든 꼭짓점이 한 면의 밖으로 벗어난 거리(m)를 재는 `beyond(frustum)` 를 붙인다. 인스턴스 묶음과 점은 줄마다, 나머지는 구간마다 고른 삼각형이다.
 * `looks` 는 낱개의 자리(`at`), 긴 변(`size`, m), 화소 하나가 그림을 읽는 수(`reads`), 시간에 따라 움직이는 잡음을 읽는지(`moving`)다. 거리로 갈리는 종류는 `context.stops` 에 세 거리(m)를 넘긴다. `levels` 는 같은 자리를 그 거리에서 본 카메라로 다시 돌려 읽은 수다. `card` 는 판이거나 땅에 누운 띠인지를 답한다. `dead` 는 보냈지만 아무것도 그리지 않는 줄의 수, `away` 는 화면 밖의 구간 수다.
 */
export function looksOf(draw, context) {
  const { object, geometry, ranges, instances } = draw, { camera } = context, run = runner(draw, context), [sx, , , , , sy] = camera.projectionMatrix.elements, points = object.isPoints, many = points || object.isInstancedMesh || geometry.isInstancedBufferGeometry;
  const total = points ? ranges.reduce((sum, [, count]) => sum + count, 0) : many ? instances : 0, faces = [];
  if (many && !points) { const [[start, count]] = ranges; for (const i of evenly(count / 3, cornersMost / 3)) faces.push([0, 1, 2].map(k => run.corner(start + i * 3 + k))); }
  const units = points ? evenly(total, rowsMost).map(i => { const at = run.corner(ranges[0][0] + i); return { row: 0, faces: [[at, at, at]] }; }) : many ? evenly(total, rowsMost).map(row => ({ row, faces })) : evenly(ranges.length, rowsMost / 4).flatMap(at => { const [start, count] = ranges[at]; return evenly(count / 3, 3).map(i => ({ row: 0, faces: [[0, 1, 2].map(k => run.corner(start + i * 3 + k))] })); });
  const eyeOf = ({ clip: [x, y, , w] }) => [x / sx, y / sy, -w], span = eyes => [0, 1, 2].map(k => { const all = eyes.map(eye => eye[k]); return [Math.min(...all), Math.max(...all)]; });
  function measure({ row, faces }) {
    const stood = new Map(); for (const at of faces.flat()) if (!stood.has(at)) stood.set(at, run.stand(row, at));
    const all = [...stood.values()], first = all[0].clip, box = span(all.map(eyeOf)), gone = points ? first[3] <= 0 || run.pointSize() <= 0 : all.every(({ clip }) => same(clip, first)) || all.some(({ clip }) => clip.some(Number.isNaN));
    const size = points ? run.pointSize() * first[3] / context.height / sy * 2 : Math.max(...box.map(([low, high]) => high - low));
    return { stood, box, gone, size };
  }
  // 덩이는 자라는 동안 다 자란 크기로 단계를 정한다. 시각을 앞으로 옮겨 가장 큰 때를 찾는다.
  const grown = units.map(() => 0);
  if (many && run.source.moving.size) for (const shift of [.02, .05, .1, .2, .6, 1.5]) run.later(shift, () => units.forEach((unit, i) => { const { gone, size } = measure(unit); if (!gone) grown[i] = Math.max(grown[i], size); }));
  const from = new Vector3().setFromMatrixPosition(camera.matrixWorld), eye = camera.clone();
  /** 같은 자리 `at` 을 `metres` m 앞에서 볼 때 읽는 수. 카메라를 보던 선 위로만 옮겨 화면에서 서는 자리가 같다. 모두 버리는 화소면 비운다. */
  function again(row, face, at, metres) {
    eye.matrixWorld.copy(camera.matrixWorld).setPosition(from.clone().sub(at).setLength(metres).add(at));
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    run.move(eye);
    try {
      const corners = face.map(each => run.stand(row, each)), drawn = spots.flatMap(spot => fills.map(fill => run.look(corners, spot, fill))).filter(({ gone }) => !gone);
      return drawn.length ? Math.max(...drawn.map(({ reads }) => reads.length)) : undefined;
    } finally { run.move(camera); }
  }
  /** 줄 하나의 꼭짓점을 다 돌려, 모두가 함께 벗어난 면 가운데 가장 먼 거리(m). 하나라도 화면에 들면 0 이다. */
  function beyond(row, frustum) {
    const [[start, count]] = ranges, all = [...new Set(Array.from({ length: count }, (_, i) => run.corner(start + i)))].map(at => new Vector3(...eyeOf(run.stand(row, at))).applyMatrix4(camera.matrixWorld));
    return Math.max(0, ...frustum.planes.map(plane => Math.min(...all.map(at => -plane.distanceToPoint(at)))));
  }
  let dead = 0;
  const each = many ? 1 : ranges.reduce((sum, [, count]) => sum + count, 0) / 3 / units.length, one = many && !points ? ranges.reduce((sum, [, count]) => sum + count, 0) / 3 : 1, looks = [];
  units.forEach((unit, i) => {
    const { stood, box, gone, size } = measure(unit);
    if (gone) { dead++; return; }
    const wide = face => { const [a, b, c] = face.map(at => stood.get(at).clip); return Math.abs((b[0] / b[3] - a[0] / a[3]) * (c[1] / c[3] - a[1] / a[3]) - (c[0] / c[3] - a[0] / a[3]) * (b[1] / b[3] - a[1] / a[3])); };
    const face = points ? unit.faces[0] : unit.faces.reduce((best, each) => wide(each) > wide(best) ? each : best), corners = face.map(at => stood.get(at));
    let reads = 0, moving = false;
    for (const spot of spots) for (const fill of fills) reads = Math.max(reads, run.look(corners, spot, fill).reads.length);
    if (run.source.moving.size) for (const spot of spots) {
      // 0.37초 뒤에 이미 사라졌거나 다시 태어나 자리를 잃은 낱개는 견줄 것이 없다.
      const now = run.look(corners, spot, fills[1]), next = run.later(.37, () => { const later = face.map(at => run.stand(unit.row, at)), [{ clip }] = later; return !points && later.every(each => same(each.clip, clip)) ? undefined : run.look(later, spot, fills[1]); });
      moving ||= Boolean(next) && drift(now, next);
    }
    const at = new Vector3(...box.map(([low, high]) => (low + high) / 2)).applyMatrix4(camera.matrixWorld);
    looks.push({ at, radius: size / 2, size: Math.max(size, grown[i]), reads, moving, levels: context.stops?.map(metres => again(unit.row, face, at, metres)), triangles: many ? one * total / units.length : each, weight: many ? total / units.length : 1, ...many && !points && { line: unit.row, owner: ownerOf(geometry, unit.row), beyond: frustum => beyond(unit.row, frustum) } });
  });
  // 고른 열두 점이 모두 한쪽 밖이면 그 칸의 점을 다 돌려 확인한다. 봉우리 하나만 화면에 드는 칸이 있다.
  const { spans } = geometry.userData, cells = many ? [] : spans ? [...cellsSent(spans, ranges).values()] : ranges, off = clips => [0, 1].some(k => clips.every(clip => clip[k] > clip[3]) || clips.every(clip => clip[k] < -clip[3])) || clips.every(clip => clip[3] <= 0);
  const away = cells.filter(([start, count]) => [12, count].every(most => off([...new Set(evenly(count, most).map(i => run.corner(start + i)))].map(at => run.stand(0, at).clip)))).length;
  return { looks, source: run.source, rows: total, dead: many ? Math.round(dead * total / units.length) : 0, away, cells: cells.length, ranges: ranges.length, card: () => many ? isFlat(geometry) || points || one <= 12 : lying(geometry) };
}

/** 셰이더가 실제로 읽는 uniform 과 define 의 수. */
export function valuesOf({ given: { uniforms, defines = {}, vertexShader, fragmentShader } }) {
  const text = vertexShader + fragmentShader, used = (name, least) => (text.match(new RegExp(`\\b${name}\\b`, 'g'))?.length ?? 0) >= least;
  const flatten = value => typeof value === 'number' ? [value] : Array.isArray(value) || ArrayBuffer.isView(value) ? Array.from(value).flatMap(flatten) : value?.toArray && !value.isMatrix4 && !value.isMatrix3 ? value.toArray() : [];
  return [...Object.entries(uniforms).filter(([name]) => used(name, 2)).flatMap(([, { value } = {}]) => flatten(value)), ...Object.entries(defines).filter(([name]) => used(name, 1)).map(([, value]) => Number(value)).filter(Number.isFinite)];
}
/** 셰이더 글에 그대로 적힌 수. */
export const writtenIn = ({ given: { vertexShader, fragmentShader } }) => [...(vertexShader + fragmentShader).matchAll(/(?<![\w.])(\d+\.?\d*|\.\d+)(?![\w.])/g)].map(([, text]) => Number(text));
