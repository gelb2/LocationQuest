// 서울 건물 제작기 · 재질 적층 3단계: 미리 만든 재질을 텍스처 배열로 공유한다.
// 건물마다 재질을 새로 만들지 않는다. 벽·기단·지붕·창틀은 모두 이 재질 하나(배열 12장 + 때 마스크)를 읽고,
// 어느 장을 읽을지는 꼭짓점의 slot(층, 마모, 처마에서 내려온 거리)이 정한다. 건물마다 다른 것은 꼭짓점 색(색조)뿐이다.
import * as THREE from 'three';
import { KINDS, SIZE, layerOf, synthesize, synthesizeGrime } from './texture-synth.js';
import { wearOf } from './exterior.js';
import means from './texture-means.json' with { type: 'json' };
import { staged } from '../stage-paint.js';
import { farFinish } from '../wall-far.js';

export { KINDS, layerOf, wearOf };

/** 지도가 이미 받은 마감 배열(finish-library.js, 같은 24장)로 만든 라이브러리. 무늬를 다시 그리지 않고 그래픽 메모리도 한 벌만 쓴다. */
export function libraryFrom(finishes) {
  if (finishes.ids.some((id, index) => id !== KINDS[index].id)) throw new Error('마감 배열의 차례가 재질 목록과 다르다');
  const { width } = finishes.colorArray.image, texel = finishes.colorArray.isCompressedTexture ? 1 : 4;
  return describe({ size: width, colorArray: finishes.colorArray, dataArray: finishes.dataArray, grime: finishes.grime, bytes: width * width * texel * (KINDS.length * 2 + 1) });
}

/** 모든 재질의 한 장을 합성해 배열 텍스처로 묶는다. renderer가 없어도(Node) 배열과 메타데이터는 만들어진다. */
export function buildLibrary({ size = SIZE, anisotropy = 8 } = {}) {
  const sheets = KINDS.map(kind => synthesize(kind.name, size));
  const layerBytes = size * size * 4, colorData = new Uint8Array(layerBytes * sheets.length), dataData = new Uint8Array(layerBytes * sheets.length);
  sheets.forEach((sheet, index) => { colorData.set(sheet.color, index * layerBytes); dataData.set(sheet.data, index * layerBytes); });
  const array = (bytes, srgb) => {
    const texture = new THREE.DataArrayTexture(bytes, size, size, sheets.length);
    texture.format = THREE.RGBAFormat;
    texture.type = THREE.UnsignedByteType;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = anisotropy;
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
  };
  const grimeBytes = synthesizeGrime(size), grime = new THREE.DataTexture(grimeBytes, size, size, THREE.RGBAFormat);
  grime.wrapS = grime.wrapT = THREE.RepeatWrapping;
  grime.magFilter = THREE.LinearFilter; grime.minFilter = THREE.LinearMipmapLinearFilter; grime.generateMipmaps = true; grime.anisotropy = anisotropy; grime.needsUpdate = true;
  return describe({ size, colorArray: array(colorData, true), dataArray: array(dataData, false), grime, bytes: colorData.byteLength + dataData.byteLength + grimeBytes.byteLength });
}

function describe(arrays) {
  const library = {
    ...arrays, kinds: KINDS, layerOf,
    /** 한 장이 덮는 미터. */
    tileSize: KINDS.map(k => new THREE.Vector2(...k.tile)),
    /** 선형 평균색(512 크기에서 잰 값, texture-means.json): 색조 = 목표색 / 평균색. 작은 크기로 먼저 그려도 색이 같다. */
    mean: KINDS.map(kind => new THREE.Color().setRGB(...means[kind.id])),
    gpuBytes() { return Math.round(this.bytes * 4 / 3); },
    /** 목표 색(#rrggbb)을 이 재질의 평균색에 곱할 색조로. 너무 먼 색은 잘라 무늬가 뭉개지지 않게 한다. */
    tintFor(kind, target, lo = .45, hi = 2.1) {
      const want = new THREE.Color(target), base = this.mean[layerOf[kind]];
      return [want.r / Math.max(base.r, .02), want.g / Math.max(base.g, .02), want.b / Math.max(base.b, .02)].map(v => Math.min(hi, Math.max(lo, v)));
    },
    material: undefined, glass: undefined,
  };
  library.material = facadeMaterial(library);
  library.glass = glassMaterial();
  return library;
}

/** 모든 건물이 함께 쓰는 벽·기단·지붕 재질. 프로그램도 하나(customProgramCacheKey). 부품 모형의 벽이므로 모형과 같은 단계(landmark)로 멀어진다. */
export function facadeMaterial(library) {
  const material = new THREE.MeshStandardMaterial({ name: 'Factory facade', vertexColors: true, roughness: 1, metalness: 1 });
  material.userData.library = library;
  // 아래 글과 farFinish 는 꼭짓점 색을 직접 읽지 않는다(tools/three-colour-programs.mjs).
  material.userData.opaqueColour = true;
  material.customProgramCacheKey = () => 'factory-facade-v1';
  const count = KINDS.length;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      facadeColor: { value: library.colorArray }, facadeData: { value: library.dataArray }, grimeMap: { value: library.grime },
      facadeTileSize: { value: library.tileSize },
    });
    shader.vertexShader = `attribute vec4 slot; attribute float lift; varying vec4 vSlot; varying vec2 vTile; varying float vObjY;\n` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vSlot = vec4(slot.x * 255., slot.y, slot.z, slot.w * 25.); vTile = uv; vObjY = position.y - lift;`).replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_COLOR
        vColor.rgb = vColor.rgb * vColor.rgb * 7.0;
      #endif`);
    shader.fragmentShader = `precision highp sampler2DArray;
      uniform sampler2DArray facadeColor, facadeData; uniform sampler2D grimeMap; uniform vec2 facadeTileSize[${count}];
      varying vec4 vSlot; varying vec2 vTile; varying float vObjY;\n` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        int fLayer = int(vSlot.x + .5);
        vec4 fCol = texture(facadeColor, vec3(vTile, vSlot.x));
        vec4 fDat = texture(facadeData, vec3(vTile, vSlot.x));
        vec2 fMetres = vTile * facadeTileSize[fLayer];
        float fWear = vSlot.y;
        vec4 gA = texture2D(grimeMap, fMetres / 5.3), gB = texture2D(grimeMap, fMetres / 1.3 + .37), gS = texture2D(grimeMap, vec2(fMetres.x / 2.1, fMetres.y / 14.));
        // 비가 처마에서 흘러내린 자국, 바닥 튄 흙, 넓은 얼룩. 때가 많을수록 어둡고 거칠어진다.
        float fSplash = exp(-max(vObjY, 0.) / .75), fTop = exp(-vSlot.w / 5.5);
        float fDirt = clamp(vSlot.z * (.28 * smoothstep(.35, .85, gA.r) + .62 * gS.g * (fTop * 1.2 + .15) + .55 * fSplash * (.5 + .5 * gB.b) + .12 * gA.a), 0., 1.);
        float fLuma = dot(fCol.rgb, vec3(.3, .59, .11));
        vec3 fBase = mix(fCol.rgb, vec3(fLuma), fWear * .22);
        fBase = mix(fBase, fBase * vec3(.40, .38, .35), fDirt * .9 * .35 / .35);
        diffuseColor.rgb *= fBase;
        float fRough = clamp(fDat.b + fDirt * .18, .04, 1.);
        float fAo = mix(1., fDat.a, .9);
        float fMetal = fCol.a * (1. - fDirt * .6);
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * fRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * fMetal;')
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 mapN = vec3((fDat.rg * 2. - 1.) * (1. - fDirt * .35), 0.);
          mapN.z = sqrt(max(1. - dot(mapN.xy, mapN.xy), 0.));
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(vTile), st1 = dFdy(vTile);
          vec3 N = normalize(normal), q1perp = cross(q1, N), q0perp = cross(N, q0);
          vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          float det = max(dot(T, T), dot(B, B)), scale = det == 0. ? 0. : inversesqrt(det);
          normal = normalize(mat3(T * scale, B * scale, N) * mapN);
        }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= fAo;
        reflectedLight.indirectSpecular *= mix(1., fAo, .6);
        reflectedLight.directDiffuse *= mix(1., fAo, .35);`);
  };
  return staged(material, 'landmark', farFinish(library));
}

/** 창 유리. 꼭짓점 색이 유리 뒤 방의 색(블라인드·커튼·어두운 방)이고 환경 반사가 겹친다. polygonOffset 은 벽과 같은 깊이의 유리를 앞으로 당긴다. */
export function glassMaterial() {
  return new THREE.MeshStandardMaterial({ name: 'Factory glass', vertexColors: true, roughness: .04, metalness: .32, envMapIntensity: 1.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}

export { SIZE };
