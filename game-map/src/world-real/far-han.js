// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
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
import { dropOnUpload } from '../webgl-resources.js';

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
    hanFlight: { value: false }, hanTime: { value: 0 },
    hanLap: { value: 0 }, hanInner: { value: 0 }, hanOuter: { value: 0 }, hanAim: { value: new THREE.Vector2() },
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
  geometry.userData.spans = cellSpans(geometry, 480);

  // One surface covers the whole mask, including fragments on the edges of the source tiles.
  const westEdge = bounds[0] + ox, eastEdge = westEdge + bounds[2], front = bounds[1] + oz, back = front + bounds[3];
  const columns = [westEdge, 208200 - east, 208440 - east, eastEdge].filter(x => x >= westEdge && x <= eastEdge);
  const skin = new THREE.BufferGeometry(), strip = [], faces = [];
  for (const x of columns) {
    const y = hanWaterY(x + east) + .07;
    strip.push(x, y, front, x, y, back);
    const i = strip.length / 3 - 2;
    if (i) faces.push(i - 2, i - 1, i, i - 1, i + 1, i);
  }
  skin.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
  skin.setIndex(faces);
  const mesh = new THREE.Mesh(geometry);
  const decks = new THREE.Group(), deck = new GeometryBatch(), side = new GeometryBatch();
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
        uniform float hanLap;
        varying vec3 point;
        void main() {
          point = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, position.y - .05 * hanLap, position.z, 1.);
        }`,
      fragmentShader: `
        ${visibility}
        ${hanMask}
        varying vec3 point;
        uniform vec3 color, sun, sunColor, skyTop, skyLow;
        uniform float waterDusk;
        uniform bool softDusk, hanFlight;
        uniform float hanTime, hanLap;
        uniform sampler2D materialLayers;
        ${waterSky}
        ${waterRelief}
        ${waterWaves}
        ${waterAerial}
        // 높은 곳에서는 지은 조각 안으로 1m 겹쳐 그린다. 두 수면이 만나는 변에 하늘빛 점선이 비치지 않는다.
        bool hanEdge(vec2 at) {
          vec2 lap = vec2(hanLap, 0.);
          return hanLap > 0. && !(farBuilt(at + lap.xy) && farBuilt(at - lap.xy) && farBuilt(at + lap.yx) && farBuilt(at - lap.yx));
        }
        void main() {
          vec2 uv = hanUv(point.xz);
          float cover = hanDepth(uv);
          if (cover < .5 || !hanShown(point.xz) && !hanEdge(point.xz)) discard;
          vec3 view = isOrthographic ? normalize(vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)) : normalize(cameraPosition - point);
          // The same moving water from the ground and from the air. Depth and open water come from the mask around the point.
          vec2 step = 2. / vec2(textureSize(hanCover, 0));
          float shore = min(min(hanDepth(uv + vec2(step.x, 0.)), hanDepth(uv - vec2(step.x, 0.))),
                            min(hanDepth(uv + vec2(0., step.y)), hanDepth(uv - vec2(0., step.y))));
          float depth = mix(.12, 1., smoothstep(.25, .9, shore));
          vec2 relief = riverbedRelief(point.xz, smoothstep(.6, 1., shore));
          vec3 water = aerialSurface(point.xz, view, color, sun, sunColor, skyTop, skyLow, waterDusk, hanTime, depth, hanFlight || softDusk, relief);
          gl_FragColor = vec4(water, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    mesh.layers.set(detailLayer);
    // The kept picture of the map from above draws the river again each frame, so it moves there too.
    markMoving(mesh);
    for (const [batch, source, name] of [[deck, mats.deck, 'Far bridge decks'], [side, mats.bridge, 'Far bridge sides']]) {
      const material = source.clone();
      material.name = name;
      material.customProgramCacheKey = () => 'far-bridge';
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = 'varying vec2 hanPoint;\n' + shader.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\n hanPoint = (modelMatrix * vec4(transformed, 1.)).xz;');
        shader.fragmentShader = visibility + '\nvarying vec2 hanPoint;\n' + shader.fragmentShader.replace('void main() {',
          'void main() { if (!hanShown(hanPoint)) discard;');
      };
      addBatch(decks, batch, material);
    }
    for (const part of decks.children) part.layers.set(detailLayer);
  }
  return {
    group, uniforms,
    update(target, inner, outer, shown, flight = false, seconds = 0, height = 0) {
      uniforms.hanLap.value = highAbove(height) > 0 ? 1 : 0;
      group.visible = shown;
      mesh.geometry = flight ? skin : geometry;
      uniforms.hanFlight.value = flight;
      uniforms.hanTime.value = seconds;
      uniforms.hanAim.value.set(target.x, target.z);
      uniforms.hanInner.value = inner;
      uniforms.hanOuter.value = outer;
      // On the ground the river ends where the tiles end.
      geometry.userData.spans.beyond = outer !== inner;
    },
    light(profile) { lightWater(mesh.material.uniforms, profile, true); },
    dispose() {
      map.image?.close?.();
      map.dispose();
      geometry.dispose();
      skin.dispose();
      group.traverse(object => {
        if (object !== mesh) object.geometry?.dispose();
        object.material?.dispose();
      });
    },
  };
}
