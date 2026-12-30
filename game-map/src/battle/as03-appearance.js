// 원본: references/Gemini/argos_as_03_standalone_unit_design_reference.html 의 2절 재질.
// 색과 거칠기, 금속성, 비치는 세기는 원본의 값이고, 그림은 전차가 이미 올린 장갑 그림과 붉은 눈 그림을 함께 쓴다. 새 그림과 새 셰이더는 없다.
import * as T from 'three';
import { pbr } from '../../../game-mode/src/tank/materials.js';
import { shtoraHalo, shtoraLensMat } from '../../../game-mode/src/tank/hull.js';
import { twin } from '../render/merge.js';
import { MeshBasicMaterial, MeshStandardMaterial, SpriteMaterial } from '../render/three.js';

/** 그림에 적힌 색. 재질에 숫자로 넘기는 색은 원본처럼 변환하지 않은 값이고, 그림의 색만 sRGB 로 읽는다. */
const painted = hex => new T.Color().setHex(hex, T.SRGBColorSpace);

/** 합치기 전의 부품이 입는 재질. 값은 합친 재질의 표(merge.js)에 옮겨 적히므로, 합친 뒤에는 `dispose` 로 놓는다. */
export function as03Paints() {
  const { map, normalMap, roughnessMap, metalnessMap } = pbr, bumps = scale => ({ normalMap, normalScale: new T.Vector2(scale, scale) }), plated = { map, roughnessMap, metalnessMap };
  const steel = values => new MeshStandardMaterial(values), glow = color => new MeshBasicMaterial({ color });
  const letter = painted(0x9d9b90), applique = new T.Color(0x4b / 255, 0x51 / 255, 0x4c / 255);
  const paints = {
    armor: steel({ ...plated, ...bumps(1.35), roughness: .78, metalness: .85, envMapIntensity: 1.15 }),
    applique: steel({ color: 0x4b514c, ...plated, ...bumps(1.18), roughness: .72, metalness: .82, envMapIntensity: 1.15 }),
    dark: steel({ color: 0x26292d, ...bumps(.85), roughness: .48, metalness: .86, envMapIntensity: 1.25 }),
    truss: steel({ color: 0x2e3134, roughness: .62, metalness: .80, envMapIntensity: 1.05 }),
    hydraulic: steel({ color: 0xa4acb2, roughness: .22, metalness: .96, envMapIntensity: 1.45 }),
    gun: steel({ color: 0x34383d, ...bumps(.75), roughness: .40, metalness: .88, envMapIntensity: 1.3 }),
    rocket: steel({ color: 0x7c4832, roughness: .42, metalness: .55 }),
    teal: steel({ color: 0x1b4642, emissive: 0x35c9a8, emissiveIntensity: .85, roughness: .12, metalness: .35, envMapIntensity: 1.5 }),
    caution: steel({ color: painted(0xc48a2c), roughness: .62, metalness: .25, envMapIntensity: .9 }),
    cautionDark: steel({ color: painted(0x191b1d), roughness: .62, metalness: .25, envMapIntensity: .9 }),
    // 글자의 색은 장갑 그림 위에 60%로 칠한 결과다. 거칠기와 금속성도 그 자리의 그림을 곱한 값이다.
    armorMark: steel({ color: letter, roughness: .61, metalness: .25, envMapIntensity: 1.15 }),
    appliqueMark: steel({ color: letter.clone().multiply(applique), roughness: .56, metalness: .24, envMapIntensity: 1.15 }),
    red: glow(0xff3b24), amber: glow(0xff9d3b), black: glow(0x090a0c),
    lens: shtoraLensMat,
  };
  return { paints, pbr, dispose() { for (const paint of Object.values(paints)) if (paint !== shtoraLensMat) paint.dispose(); } };
}
/** 기체마다 따로 깜박이는 붉은 눈, 빛무리, 배기 불꽃. 그림은 전차의 것이라 놓을 때 재질만 놓는다. */
export function as03Glows() {
  const light = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false };
  return {
    eye: twin(shtoraLensMat),
    halo: new SpriteMaterial({ ...light, map: shtoraHalo.material.map, opacity: .55 }),
    flame: new MeshBasicMaterial({ ...light, vertexColors: true, side: T.DoubleSide }),
  };
}
