// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
import * as THREE from 'three';
import { fetchChecked, readJson } from '../mapped/load-scene.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { detailLayer } from './detail-range.js';
import { waterSky } from './water-shader.js';
import { lightWater } from './water.js';
import { hanWaterY } from '../mapped/water-level.js';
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
  const [raw, bytes] = await Promise.all([
    fetchChecked(base + 'far/han.json', fetch, signal, 250_000),
    fetchChecked(base + 'far/han.webp', fetch, signal, 150_000),
  ]);
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
  const map = dropOnUpload(new THREE.Texture(image));
  Object.assign(map, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true });
  return makeFarHan(readJson(raw), origin, grid, mats, map, builtAt);
}

function makeFarHan({ bounds, segments, water, bridges }, [east, north], { west, north: gridNorth, size }, mats, map, builtAt) {
  const ox = west - east, oz = north - gridNorth;
  const uniforms = {
    hanCover: { value: map },
    hanArea: { value: new THREE.Vector4(bounds[0] + ox, bounds[1] + oz, bounds[2], bounds[3]) },
    farCells: { value: 0 }, farCellCorner: { value: new THREE.Vector2() }, farCellSize: { value: size },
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

  const mesh = new THREE.Mesh(geometry);
  const decks = new THREE.Group(), deck = new GeometryBatch(), side = new GeometryBatch();
  for (const [col, row, y, [ring, ...holes]] of bridges) {
    const move = ring => ring.map(([x, z]) => [x + ox + (col + .5) * size, z + oz + (row + .5) * size]);
    const shape = { ring: move(ring), holes: holes.map(move) };
    deck.floor(shape, () => y);
    side.walls(shape, y - .65, y);
  }
  const group = new THREE.Group();
  group.add(mesh, decks);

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
        waterDusk: { value: 0 }, softDusk: { value: false },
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
        uniform vec3 color, sun, sunColor, skyTop, skyLow;
        uniform float waterDusk;
        uniform bool softDusk;
        ${waterSky}
        void main() {
          vec2 uv = hanUv(point.xz);
          if (!hanShown(point.xz) || hanDepth(uv) < .5) discard;
          vec3 view = isOrthographic ? normalize(vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)) : normalize(cameraPosition - point);
          float fresnel = .03 + .92 * pow(1. - max(0., view.y), 4.2);
          vec3 sky = waterSky(view.y, skyTop, skyLow);
          vec3 body = color * vec3(.62,.50,.46);
          vec3 water = mix(body, sky, fresnel);
          water = duskSurface(water, color, skyTop, skyLow, view.y, waterDusk, 1., softDusk);
          gl_FragColor = vec4(water, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    mesh.layers.set(detailLayer);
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
    update(target, inner, outer, shown) {
      group.visible = shown;
      uniforms.hanAim.value.set(target.x, target.z);
      uniforms.hanInner.value = inner;
      uniforms.hanOuter.value = outer;
    },
    light(profile) { lightWater(mesh.material.uniforms, profile, true); },
    dispose() {
      map.image?.close?.();
      map.dispose();
      group.traverse(object => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    },
  };
}
