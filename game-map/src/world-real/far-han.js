// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { drawRules, hold } from '../shared/draw-rules.js';
import { fetchChecked, inflate, readJson } from '../mapped/load-scene.js';
import { R11_EAC_Format, packsLetters } from '../pictures/pack.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { cellSpans } from './part-spans.js';
import { detailLayer, highAbove } from './detail-range.js';
import { waterAerial, waterRelief, waterSky, waterWaves } from './water-shader.js';
import { markMoving } from './static-cache.js';
import { lightWater } from './water.js';
import { hanWaterY } from '../mapped/water-level.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { tileOf } from '../mapped/tile-index.js';
import { hanBridges, towerAndCables } from './han-bridges.js';
import { farDecks, farMember, farSectors, structureBatch } from './han-structures.js';
import { farColour } from './wall-far.js';
import { farAsphalt, farConcrete } from './far-spans.js';
import { dropOnUpload } from '../webgl-resources.js';

/** 땅에서 볼 때 물을 그리는 끝(m). 일반모드의 값이고 전투의 끝은 이 안에 든다. */
const ends = drawRules().water.end.m;

export const hanMask = `
  uniform sampler2D hanCover;
  uniform vec4 hanArea;
  vec2 hanUv(vec2 at) { return (at - hanArea.xy) / hanArea.zw; }
  float hanDepth(vec2 uv) {
    if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return 0.;
    return texture2D(hanCover, uv).r;
  }`;

export async function loadFarHan(base, origin, grid, mats, builtAt, signal) {
  const [raw, packed] = await Promise.all([
    fetchChecked(base + 'far/han.json', fetchAgain, signal, 250_000),
    packsLetters() ? packedCover(base, signal) : undefined,
  ]);
  if (packed) return makeFarHan(readJson(raw), origin, grid, mats, packed, builtAt);
  const bytes = await fetchChecked(base + 'far/han.webp', fetchAgain, signal, 150_000);
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
  const map = dropOnUpload(new THREE.Texture(image));
  // 강 깊이는 빨강 한 칸만 읽는다. 네 칸으로 올리면 42.6MB, 한 칸이면 10.7MB다.
  Object.assign(map, { format: THREE.RedFormat, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true });
  return makeFarHan(readJson(raw), origin, grid, mats, map, builtAt);
}

/** 빌드가 EAC R11 로 담아 둔 가림 그림(tools/pack-pictures.mjs): 폭과 높이 네 바이트씩, 그 뒤에 블록. 없으면 undefined 다. */
async function packedCover(base, signal) {
  try {
    const bytes = await inflate(await fetchChecked(base + 'far/han.r11.gz', fetchAgain, signal, 150_000));
    const head = new DataView(bytes.buffer, bytes.byteOffset, 8), width = head.getUint32(0, true), height = head.getUint32(4, true), size = Math.ceil(width / 4) * Math.ceil(height / 4) * 8;
    if (bytes.byteLength < 8 + size) throw new Error('한강 가림 그림의 크기가 다릅니다.');
    const map = dropOnUpload(new THREE.CompressedTexture([{ data: bytes.subarray(8, 8 + size), width, height }], width, height, R11_EAC_Format));
    return Object.assign(map, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  } catch (error) {
    if (signal?.aborted) throw error;
  }
}

function makeFarHan({ bounds, segments, water, bridges }, [east, north], { west, north: gridNorth, size }, mats, map, builtAt) {
  const ox = west - east, oz = north - gridNorth;
  const uniforms = {
    hanCover: { value: map },
    hanArea: { value: new THREE.Vector4(bounds[0] + ox, bounds[1] + oz, bounds[2], bounds[3]) },
    farCells: { value: 0 }, farCellCorner: { value: new THREE.Vector2() }, farCellSize: { value: size },
    hanTime: { value: 0 }, hanHigh: { value: 0 },
    hanInner: { value: 0 }, hanOuter: { value: 0 }, hanAim: { value: new THREE.Vector2() },
  };
  const position = [], indices = [], stride = segments + 1;
  for (const [col, row] of water) {
    const base = position.length / 3;
    for (let z = 0; z <= segments; z++) for (let x = 0; x <= segments; x++) {
      const across = size * (col + x / segments);
      position.push(ox + across, hanWaterY(west + across) + .07, oz + size * (row + z / segments));
    }
    for (let z = 0; z < segments; z++) for (let x = 0; x < segments; x++) {
      const a = base + z * stride + x, b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(indices);
  geometry.userData.spans = Object.assign(cellSpans(geometry, 240), { room: hold });
  const mesh = new THREE.Mesh(geometry);
  const decks = new THREE.Group(), deck = new GeometryBatch(), side = new GeometryBatch(), bridgeSpans = [];
  for (const [col, row, y, [ring, ...holes]] of bridges) {
    const move = ring => ring.map(([x, z]) => [x + ox + (col + .5) * size, z + oz + (row + .5) * size]);
    const shape = { ring: move(ring), holes: holes.map(move) };
    deck.floor(shape, () => y);
    side.walls(shape, y - .65, y);
  }
  // 주탑과 케이블은 가까운 조각과 같은 도형이다. 상판의 높이는 먼 상판의 기록을 쓴다.
  for (const record of hanBridges) {
    const [col, row] = tileOf(record.tile), found = bridges.find(([east, south, , [ring]]) => east === col && south === row && containsPoint({ ring, holes: [] }, record.from));
    if (found) towerAndCables(side, record, found[2], hanWaterY(west + (col + .5) * size + record.from[0]) - 1.5, [ox + (col + .5) * size, oz + (row + .5) * size]);
  }
  // 상부구조도 가까운 조각과 같은 막대다. 먼 상판의 기록이 없는 다리는 상판도 깐다.
  // 멀리서는 윤곽만 남긴 막대를 칸마다 나눠 담아, 화면 밖의 칸은 보내지 않는다.
  const middleX = ox + .5 * size, middleZ = oz + .5 * size, steel = farSectors().map(pieces => structureBatch(pieces, [middleX, middleZ], farMember));
  for (const [ring, y] of farDecks()) {
    const shape = { ring: ring.map(([x, z]) => [x + middleX, z + middleZ]), holes: [] };
    deck.floor(shape, () => y);
    side.walls(shape, y - .65, y);
  }
  const group = new THREE.Group();
  group.add(mesh, decks);
  // 먼 땅이 열려 update 가 켤 때까지 감춘다.
  group.visible = false;

  {
    const visibility = `
      ${builtAt}
      uniform float hanInner, hanOuter;
      uniform vec2 hanAim;
      bool hanShown(vec2 at) {
        float away = distance(at, hanAim);
        return away <= hanOuter && (away >= hanInner || !farBuilt(at));
      }`;
    mesh.name = 'Far Han River';
    mesh.material = new THREE.ShaderMaterial({
      uniforms: {
        ...uniforms, color: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() },
        skyTop: { value: new THREE.Color() }, skyLow: { value: new THREE.Color() }, fogColor: { value: new THREE.Color() },
        waterDusk: { value: 0 }, softDusk: { value: false }, materialLayers: { value: mats.detail },
      },
      vertexShader: `
        varying vec3 point;
        void main() {
          point = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        ${visibility}
        ${hanMask}
        varying vec3 point;
        uniform vec3 color, sun, sunColor, skyTop, skyLow, fogColor;
        uniform float waterDusk;
        uniform bool softDusk;
        uniform float hanTime, hanHigh;
        uniform sampler2D materialLayers;
        ${waterSky}
        ${waterRelief}
        ${waterWaves}
        ${waterAerial}
        // 먼 물을 빼는 판정은 화소마다 한 번이라, 지은 조각의 바깥 변에 걸친 화소는 가까운 물이 덮지 못한 표본이 비어 흰 점으로 남는다.
        // 높은 곳에서는 변 안쪽으로 한 화소를 더 깐다. 두 물은 높이와 색이 같다.
        bool hanEdge(vec2 at, vec2 reach) {
          return hanHigh > 0. && farBuilt(at) && distance(at, hanAim) <= hanOuter
            && !(farBuilt(at + vec2(reach.x, 0.)) && farBuilt(at - vec2(reach.x, 0.)) && farBuilt(at + vec2(0., reach.y)) && farBuilt(at - vec2(0., reach.y)));
        }
        void main() {
          vec2 uv = hanUv(point.xz), onePixel = fwidth(point.xz);
          float cover = hanDepth(uv);
          if (cover < .5 || !hanShown(point.xz) && !hanEdge(point.xz, onePixel)) discard;
          vec3 view = isOrthographic ? normalize(vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)) : normalize(cameraPosition - point);
          // The same moving water from the ground and from the air. Depth and open water come from the mask around the point.
          vec2 step = 2. / vec2(textureSize(hanCover, 0));
          float shore = min(min(hanDepth(uv + vec2(step.x, 0.)), hanDepth(uv - vec2(step.x, 0.))),
                            min(hanDepth(uv + vec2(0., step.y)), hanDepth(uv - vec2(0., step.y))));
          float depth = mix(.12, 1., smoothstep(.25, .9, shore));
          vec2 relief = riverbedRelief(point.xz, smoothstep(.6, 1., shore));
          vec3 water = aerialSurface(point.xz, view, color, sun, sunColor, skyTop, skyLow, fogColor, waterDusk, hanTime, depth, softDusk, relief, hanHigh);
          gl_FragColor = vec4(water, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    mesh.layers.set(detailLayer);
    // The kept picture of the map from above draws the river again each frame, so it moves there too.
    markMoving(mesh);
    for (const [batches, source, paint] of [[[deck], mats.deck, farAsphalt(mats.detail)], [[side], mats.span, farConcrete], [steel, mats.spanPaint, farColour()]]) {
      const material = source.clone();
      // 지은 조각 밖에만 서므로 처음부터 임포스터다.
      material.name = 'Impostor bridge';
      material.customProgramCacheKey = () => 'far-bridge' + (source === mats.deck) + (source === mats.spanPaint);
      material.onBeforeCompile = shader => {
        paint(shader, 2);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = 'varying vec2 hanPoint;\n' + shader.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\n hanPoint = (modelMatrix * vec4(transformed, 1.)).xz;');
        shader.fragmentShader = visibility + '\nvarying vec2 hanPoint;\n' + shader.fragmentShader.replace('void main() {',
          'void main() { if (!hanShown(hanPoint)) discard;');
      };
      for (const batch of batches) {
        const shape = addBatch(decks, batch, material)?.geometry;
        if (!shape) continue;
        // 먼 물과 같은 240m 칸으로 나눠, 화면 밖과 다리의 끝을 넘은 칸은 보내지 않는다.
        const { count } = shape.attributes.position, Type = count > 65535 ? Uint32Array : Uint16Array;
        shape.setIndex(new THREE.BufferAttribute(Type.from({ length: count }, (_, at) => at), 1));
        bridgeSpans.push(shape.userData.spans = Object.assign(cellSpans(shape, 240), { room: hold }));
      }
    }
    for (const part of decks.children) part.layers.set(detailLayer);
  }
  return {
    group, uniforms,
    update(target, inner, outer, shown, seconds = 0, height = 0) {
      uniforms.hanHigh.value = highAbove(height);
      group.visible = shown;
      uniforms.hanTime.value = seconds;
      uniforms.hanAim.value.set(target.x, target.z);
      uniforms.hanInner.value = inner;
      uniforms.hanOuter.value = outer;
      // On the ground the river ends where the tiles end.
      const { spans } = geometry.userData;
      spans.beyond = outer !== inner;
      // 땅에서 볼 때는 눈에서 물의 끝에 여유를 더한 데까지만 보낸다(part-spans.js). 그 밖의 칸은 셰이더가 보는 곳에서 재어 화소를 모두 버리던 것이다.
      spans.kind = outer <= ends ? 'water' : undefined;
      // 다리는 눈에서 조건표의 끝까지만 보낸다. 위에서 볼 때는 먼 땅의 끝까지 남긴다.
      for (const each of bridgeSpans) {
        each.beyond = spans.beyond;
        each.kind = outer <= ends ? 'bridge' : undefined;
      }
    },
    light(profile) { lightWater(mesh.material.uniforms, profile, true); },
    dispose() {
      map.image?.close?.();
      map.dispose();
      geometry.dispose();
      group.traverse(object => {
        if (object !== mesh) object.geometry?.dispose();
        object.material?.dispose();
      });
    },
  };
}
