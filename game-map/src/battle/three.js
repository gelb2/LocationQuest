// game-mode/src 의 모듈이 쓰는 THREE(game-mode/src/compat/three.js 자리). 지도의 빛과 색 관리를 그대로 쓰고, 원본이 적은 색 값의 뜻만 지킨다.
// 원본 시안(r128)은 16진수 색을 변환 없이 선형 값으로 썼다. 지도는 색 관리가 켜져 있으므로 이 클래스의 색만 선형 값으로 읽는다.
import * as T from 'three';
import { forgetLight, frameLight } from '../world-real/frame-values.js';
export * from 'three';

// 점광의 세기와 거리 감쇠는 원본(r128)의 식을 쓴다. 지도에는 점광이 없어 전투의 포구 화염과 관측창 불빛만 이 식을 쓴다. 지도의 셰이더를 엮기 전에 실행된다.
{
  const text = T.ShaderChunk.lights_pars_begin, from = text.indexOf('float getDistanceAttenuation('), to = text.indexOf('float getSpotAttenuation('), color = 'light.color = pointLight.color;';
  if (from < 0 || to < from || !text.includes(color)) throw new Error(`three ${T.REVISION}: 점광 셰이더에서 바꿀 부분을 찾지 못했습니다`);
  T.ShaderChunk.lights_pars_begin = (text.slice(0, from) + `float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( 1.0 - lightDistance / cutoffDistance ), decayExponent );
	return 1.0;
}
` + text.slice(to)).replace(color, 'light.color = pointLight.color * PI;');
}
export class Color extends T.Color {
  setHex(hex, space = T.LinearSRGBColorSpace) { return super.setHex(hex, space); }
  setStyle(style, space = T.LinearSRGBColorSpace) { return super.setStyle(style, space); }
}

export class PointLight extends T.PointLight {
  constructor(color, intensity = 1, distance = 0, decay = 1) { super(new Color(color), intensity, distance, decay); frameLight(this); }
  dispose() { forgetLight(this); super.dispose(); }
}

/** 환경 맵을 비추는 재질. 지도의 빛이 바뀌면 index.js 가 방향과 세기를 바꾼다. 원본처럼 재질마다 envMapIntensity 가 쓰이도록 재질에 직접 건다. */
export const lit = new Set();

const raw = (Base, names, ready) => class extends Base {
  constructor(parameters) {
    super();
    for (const name of names) this[name] = new Color().copy(this[name]);
    if (parameters) this.setValues(parameters);
    // three 는 투명한 양면 재질을 뒷면과 앞면으로 두 번 그리며 그때마다 셰이더를 다시 고른다. 전투의 투명한 면은 모두 납작해 한 번이면 같은 그림이다.
    this.forceSinglePass = true;
    ready?.(this);
  }
};
const reflect = { texture: null, turn: 0, strength: 1 };
export function reflectSky(texture, turn, strength) {
  Object.assign(reflect, { texture, turn, strength });
  for (const material of lit) mirror(material);
}
function mirror(material) {
  material.envMap = reflect.texture;
  material.envMapRotation.y = reflect.turn;
  material.userData.reflects ??= material.envMapIntensity;
  material.envMapIntensity = material.userData.reflects * reflect.strength;
}
// 사본을 반납할 때는 계속 비춘다. 소유자가 재질을 폐기할 때만 조명 목록에서 뺀다.
function forgetLit({ target }) {
  lit.delete(target);
  target.removeEventListener('dispose', forgetLit);
}
export function registerLit(material) {
  if (lit.has(material)) return;
  lit.add(material);
  material.addEventListener('dispose', forgetLit);
  if (reflect.texture) mirror(material);
}
export const MeshStandardMaterial = raw(T.MeshStandardMaterial, ['color', 'emissive'], registerLit);
export const MeshBasicMaterial = raw(T.MeshBasicMaterial, ['color']);
export const SpriteMaterial = raw(T.SpriteMaterial, ['color']);
export const LineBasicMaterial = raw(T.LineBasicMaterial, ['color']);
