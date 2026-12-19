// 서울 건물 제작기 · 재질 적층 3단계: 미리 만든 재질을 텍스처 배열로 공유한다.
// 건물마다 재질을 새로 만들지 않는다. 벽·기단·지붕·창틀은 모두 이 재질 하나(배열 12장 + 때 마스크)를 읽고,
// 어느 장을 읽을지는 꼭짓점의 slot(층, 마모, 처마에서 내려온 거리)이 정한다. 건물마다 다른 것은 꼭짓점 색(색조)뿐이다.
import * as THREE from 'three';
import { KINDS, SIZE, layerOf, synthesize, synthesizeGrime } from './texture-synth.js';
import { wearOf } from './exterior.js';
import means from './texture-means.json' with { type: 'json' };

export { KINDS, layerOf, wearOf };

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
  const library = {
    size, kinds: KINDS, layerOf,
    colorArray: array(colorData, true), dataArray: array(dataData, false), grime,
    /** 한 장이 덮는 미터. */
    tileSize: KINDS.map(k => new THREE.Vector2(...k.tile)),
    /** 선형 평균색(512 크기에서 잰 값, texture-means.json): 색조 = 목표색 / 평균색. 작은 크기로 먼저 그려도 색이 같다. */
    mean: KINDS.map(kind => new THREE.Color().setRGB(...means[kind.id])),
    bytes: colorData.byteLength + dataData.byteLength + grimeBytes.byteLength,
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

/** 작은 무늬로 먼저 연 라이브러리를 작업자가 그린 본래 크기로 바꾼다. 작업자를 못 쓰면 여기서 그린다. */
export function sharpen(library, size = SIZE) {
  const put = ({ color, data, grime }) => {
    for (const [texture, bytes] of [[library.colorArray, color], [library.dataArray, data]]) { texture.dispose(); texture.image = { data: bytes, width: size, height: size, depth: KINDS.length }; texture.needsUpdate = true; }
    library.grime.dispose(); library.grime.image = { data: grime, width: size, height: size }; library.grime.needsUpdate = true;
    library.size = size; library.bytes = color.byteLength + data.byteLength + grime.byteLength; library.sharp?.();
  };
  const worker = new Worker(new URL('./texture-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => { worker.terminate(); put(data); };
  worker.onerror = error => { worker.terminate(); console.error('벽 무늬 작업자를 쓰지 못했다', error.message); };
  worker.postMessage(size);
}

/** 모든 건물이 함께 쓰는 벽·기단·지붕 재질. 프로그램도 하나(customProgramCacheKey). */
export function facadeMaterial(library) {
  const material = new THREE.MeshStandardMaterial({ name: 'Factory facade', vertexColors: true, roughness: 1, metalness: 1 });
  material.customProgramCacheKey = () => 'factory-facade-v1';
  const count = KINDS.length;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      facadeColor: { value: library.colorArray }, facadeData: { value: library.dataArray }, grimeMap: { value: library.grime },
      facadeTileSize: { value: library.tileSize },
    });
    shader.vertexShader = `attribute vec4 slot; varying vec4 vSlot; varying vec2 vTile; varying float vObjY;\n` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vSlot = slot; vTile = uv; vObjY = position.y;`);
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
  return material;
}

/** 창 유리. 꼭짓점 색이 유리 뒤 방의 색(블라인드·커튼·어두운 방)이고 환경 반사가 겹친다. */
export function glassMaterial() {
  return new THREE.MeshStandardMaterial({ name: 'Factory glass', vertexColors: true, roughness: .04, metalness: .32, envMapIntensity: 1.8 });
}

export { SIZE };
