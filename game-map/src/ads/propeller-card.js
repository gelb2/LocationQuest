// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
import * as THREE from 'three';
import { patchMaterial } from '../world-real/lod.js';
import { adPropellerAngle, adPropellers } from './propellers.js';

/** 날이 훑는 고리는 로딩에서만 찍는다. 겉 그림의 금속값 1은 고리의 표식이다. */
export function propellerFilm(kind) {
  const { hubs, radius } = adPropellers[kind];
  const geometry = new THREE.RingGeometry(radius * .25, radius, 24);
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: '#757d83', roughness: .7, metalness: 1 });
  const meshes = hubs.map(hub => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.fromArray(hub);
    mesh.updateMatrixWorld();
    return mesh;
  });
  return { meshes, dispose() { geometry.dispose(); material.dispose(); } };
}

// 찍은 깊이에서 기체 좌표의 고리 위 자리로 돌아간다. 금속 표식이 있는 화소만 회전 잔상을 입힌다.
const blur = `
  if (adRotorCount > 0 && cardFace.w > .6) {
    mat3 adAxes = cardAxes(cardAim, cardRight.w);
    vec3 adAt = adAxes * vec3(cardUv.zw, 0.0), adAlong = adAxes * vec3(adRotorRay, cardLook.z);
    float adDepth = abs(adAlong.z) > .001 ? (adRotor[0].z - adAt.z) / adAlong.z : cardHigh;
    vec2 adHit = adAt.xy + adAlong.xy * adDepth;
    vec2 adDelta = adHit - adRotor[0].xy;
    float adPhase = adRotor[0].w;
    for (int i = 1; i < adRotorCount; i++) {
      vec2 adNext = adHit - adRotor[i].xy;
      if (dot(adNext, adNext) < dot(adDelta, adDelta)) {
        adDelta = adNext;
        adPhase = adRotor[i].w;
      }
    }
    float adBlade = .5 + .5 * cos(adRotorBlades * (atan(adDelta.y, adDelta.x + .00001) - adPhase));
    cardPaint *= mix(.70, 1.33, adBlade);
    cardFace.w = .1;
  }
`;

/** 몸체의 그림판 안에서만 움직인다. 같은 색·겉·깊이 그림과 같은 사각형을 쓴다. */
export function cardPropellers(material) {
  const adRotor = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) };
  const adRotorCount = { value: 0 }, adRotorBlades = { value: 0 };
  const ray = 'varying vec2 adRotorRay;\n';
  patchMaterial(material, 'ad-rotor-card', shader => {
    const line = 'cardLook.xy *=', paint = 'diffuseColor.rgb = cardPaint;';
    if (!shader.vertexShader.includes(line) || !shader.fragmentShader.includes(paint)) throw new Error('그림판의 프로펠러 잔상을 넣을 자리가 없습니다.');
    Object.assign(shader.uniforms, { adRotor, adRotorCount, adRotorBlades });
    shader.vertexShader = ray + shader.vertexShader.replace(line, 'adRotorRay = cardLook.xy;\n' + line);
    shader.fragmentShader = ray + 'uniform vec4 adRotor[4];\nuniform int adRotorCount;\nuniform float adRotorBlades;\n' +
      shader.fragmentShader.replace(paint, blur + paint);
  });
  return (kind, seconds, centre) => {
    const spec = adPropellers[kind];
    adRotorCount.value = spec?.hubs.length ?? 0;
    adRotorBlades.value = spec?.blades ?? 0;
    spec?.hubs.forEach(([x, y, z], i) => adRotor.value[i].set(x - centre.x, y - centre.y, z - centre.z, adPropellerAngle(kind, seconds, x)));
  };
}
