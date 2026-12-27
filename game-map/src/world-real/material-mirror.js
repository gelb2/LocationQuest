// 정본: [재질의 모양](../../../design/RENDERING-STRATEGY-CANON.md#재질의-모양)
// 원본의 지금 값을 비추는 재질. `Object.create(원본)`이나 재질마다 다른 getter로 비추면 자바스크립트 엔진이 재질 하나하나를 다른 모양으로 보아,
// 그릴 때마다 속성 백여 개를 느린 길로 찾는다. 모양이 같은 재질을 따로 두고 값만 옮겨 적는다.
import * as THREE from 'three';

/** 재질 `from` 의 값을 `to` 에 옮겨 적는다. 색과 그림은 같은 물체를 함께 쓴다. 이름을 풀어 적어야 엔진이 자리를 외운다. */
function common(to, from) {
  to.uuid = from.uuid; to.name = from.name; to.type = from.type;
  to.blending = from.blending; to.side = from.side; to.vertexColors = from.vertexColors; to.opacity = from.opacity; to.transparent = from.transparent; to.alphaHash = from.alphaHash;
  to.blendSrc = from.blendSrc; to.blendDst = from.blendDst; to.blendEquation = from.blendEquation;
  to.blendSrcAlpha = from.blendSrcAlpha; to.blendDstAlpha = from.blendDstAlpha; to.blendEquationAlpha = from.blendEquationAlpha; to.blendColor = from.blendColor; to.blendAlpha = from.blendAlpha;
  to.depthFunc = from.depthFunc; to.depthTest = from.depthTest; to.depthWrite = from.depthWrite;
  to.stencilWriteMask = from.stencilWriteMask; to.stencilFunc = from.stencilFunc; to.stencilRef = from.stencilRef; to.stencilFuncMask = from.stencilFuncMask;
  to.stencilFail = from.stencilFail; to.stencilZFail = from.stencilZFail; to.stencilZPass = from.stencilZPass; to.stencilWrite = from.stencilWrite;
  to.clippingPlanes = from.clippingPlanes; to.clipIntersection = from.clipIntersection; to.clipShadows = from.clipShadows; to.shadowSide = from.shadowSide;
  to.colorWrite = from.colorWrite; to.precision = from.precision;
  to.polygonOffset = from.polygonOffset; to.polygonOffsetFactor = from.polygonOffsetFactor; to.polygonOffsetUnits = from.polygonOffsetUnits;
  to.dithering = from.dithering; to.alphaToCoverage = from.alphaToCoverage; to.premultipliedAlpha = from.premultipliedAlpha; to.forceSinglePass = from.forceSinglePass; to.allowOverride = from.allowOverride;
  to.visible = from.visible; to.toneMapped = from.toneMapped; to.userData = from.userData; to.version = from.version; to._alphaTest = from._alphaTest;
  to.color = from.color; to.map = from.map; to.lightMap = from.lightMap; to.lightMapIntensity = from.lightMapIntensity; to.aoMap = from.aoMap; to.aoMapIntensity = from.aoMapIntensity;
  to.alphaMap = from.alphaMap; to.envMap = from.envMap; to.envMapRotation = from.envMapRotation;
  to.wireframe = from.wireframe; to.wireframeLinewidth = from.wireframeLinewidth; to.wireframeLinecap = from.wireframeLinecap; to.wireframeLinejoin = from.wireframeLinejoin; to.fog = from.fog;
  to.defaultAttributeValues = from.defaultAttributeValues;
}
function standard(to, from) {
  common(to, from);
  to.isMeshStandardMaterial = true;
  to.defines = from.defines; to.roughness = from.roughness; to.metalness = from.metalness;
  to.emissive = from.emissive; to.emissiveIntensity = from.emissiveIntensity; to.emissiveMap = from.emissiveMap;
  to.bumpMap = from.bumpMap; to.bumpScale = from.bumpScale; to.normalMap = from.normalMap; to.normalMapType = from.normalMapType; to.normalScale = from.normalScale;
  to.displacementMap = from.displacementMap; to.displacementScale = from.displacementScale; to.displacementBias = from.displacementBias;
  to.roughnessMap = from.roughnessMap; to.metalnessMap = from.metalnessMap; to.envMapIntensity = from.envMapIntensity; to.flatShading = from.flatShading;
}
function basic(to, from) {
  common(to, from);
  to.isMeshBasicMaterial = true;
  if (from.defines) to.defines = from.defines;
  to.specularMap = from.specularMap; to.combine = from.combine; to.reflectivity = from.reflectivity; to.refractionRatio = from.refractionRatio;
}
const kindOf = material => material.isMeshPhysicalMaterial ? undefined : material.isMeshStandardMaterial ? standard : material.isMeshBasicMaterial ? basic : undefined;

/** `mirrorOf` 가 옮기는 이름 전부. three.js 가 새 이름을 더하면 시험이 알린다. */
export function mirroredNames(material) {
  const names = [], write = kindOf(material);
  write?.(new Proxy({}, { set(_, name) { names.push(name); return true; } }), material);
  return names;
}

/** `material` 과 값이 같은 재질. 번호는 `id`, 셰이더 처리는 넘긴 것을 쓴다. 기본 재질과 표준 재질만 비춘다. */
export function mirrorOf(material, { id, uuid, onBeforeCompile, customProgramCacheKey }) {
  const write = kindOf(material);
  if (!write) return;
  const own = Object.create((write === standard ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial).prototype);
  own.isMaterial = true;
  Object.defineProperty(own, 'id', { value: id });
  write(own, material);
  if (uuid) own.uuid = uuid;
  own.onBeforeCompile = onBeforeCompile; own.customProgramCacheKey = customProgramCacheKey; own._listeners = undefined;
  return own;
}
/** 원본의 지금 값을 다시 읽는다. 그리기 전에 부른다. */
export function readMirror(own, material) {
  const { uuid } = own;
  if (material.isMeshStandardMaterial) standard(own, material); else basic(own, material);
  own.uuid = uuid;
}

const followed = new Map();
/** 그리기 직전마다 `readMirror` 를 부르는 재질. 그리지 않고 셰이더만 엮을 때도 원본의 지금 값으로 엮게 목록에 둔다. */
export function followSource(own, material) {
  followed.set(own, material);
  material.addEventListener('dispose', () => followed.delete(own));
}
/** `renderer.compile` 은 그리기 직전의 처리를 부르지 않는다. 엮기 전에 비춘 재질의 값을 모두 맞춘다. 되돌리는 함수를 준다. */
export function readBeforeCompile(renderer) {
  const { compile } = renderer;
  renderer.compile = (...given) => {
    for (const [own, material] of followed) readMirror(own, material);
    return compile.apply(renderer, given);
  };
  return () => { renderer.compile = compile; };
}

const followers = new Map();
/** 불빛의 세기를 `source()` 재질에서 읽는 재질의 종류. 이름표(getter)를 종류에 한 번만 두어 재질마다 모양이 갈라지지 않는다. */
function followerOf(Base) {
  let kind = followers.get(Base);
  if (!kind) followers.set(Base, kind = class extends Base {
    get emissiveIntensity() { return this.source ? this.source().emissiveIntensity : this.glow; }
    set emissiveIntensity(value) { this.glow = value; }
  });
  return kind;
}
/** 색과 값을 옮긴 새 재질. 그림은 함께 쓴다. `source` 를 주면 불빛의 세기를 거기서 읽는다. */
export function copyMaterial(material, source) {
  const { userData, constructor } = material;
  // `copy` 는 userData 를 글자로 바꿔 옮긴다. 큰 그림과 배열이 든 원래 것은 건네지 않는다.
  material.userData = {};
  try {
    const own = new (source ? followerOf(constructor) : constructor)().copy(material);
    own.userData = { ...userData };
    own.onBeforeCompile = material.onBeforeCompile;
    own.customProgramCacheKey = material.customProgramCacheKey;
    if (source) own.source = source;
    return own;
  } finally { material.userData = userData; }
}
