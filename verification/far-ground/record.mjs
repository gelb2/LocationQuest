// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
// 먼 땅(game-map/src/world-real/far-ground.js)의 도형, 셰이더 글, 값과 고른 건물 상자를 적는다.
// 다시 적기: node verification/far-ground/record.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import { makeFarGround, readBoxes } from '../../game-map/src/world-real/far-ground.js';
import { pictureGeometry, ringGeometry } from '../../game-map/src/world-real/far-ridges.js';
import { resetRing, setRing } from '../../game-map/src/world-real/stand-ring.js';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 12);
const shape = g => hash([Object.entries(g.attributes).map(([name, at]) => [name, at.itemSize, at.version, at.usage, at.isInstancedBufferAttribute === true, at.updateRanges, [...at.array]]), g.index && [...g.index.array], g.drawRange, g.instanceCount]);
const plain = value => value?.isTexture ? 'texture' : value?.toArray ? value.toArray() : value;

/** 75m 간격 120×120 높이와 건물 상자. 상자는 이십 킬로미터에 흩어 놓는다. */
function city(count) {
  let seed = 11;
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, bytes = new Uint8Array(count * 9), words = new Uint16Array(bytes.buffer, 0, count * 2);
  for (let i = 0; i < count; i++) {
    const near = i % 3 === 0;
    words[i] = near ? 31000 + random() * 3500 : random() * 65535; words[count + i] = near ? 31000 + random() * 3500 : random() * 65535;
    for (const [k, high] of [[4, 90], [5, 90], [6, 255], [7, 255], [8, 1]]) bytes[count * k + i] = Math.round(random() * high);
  }
  const size = 120, pitch = 75, span = size * pitch, meta = { west: 190000, north: 555000, span, heights: { size, pitch }, picture: { size: 512 }, boxes: { count } };
  const boxes = readBoxes(bytes, count);
  return { meta, boxes, heights: Float32Array.from({ length: size * size }, (_, i) => 20 + 15 * Math.sin(i / 7) + i % size / 4) };
}
const han = () => ({ uniforms: { hanCover: { value: new T.Texture() }, hanArea: { value: new T.Vector4(1, 2, 3, 4) } } });
const image = () => ({ width: 512, height: 512, close() {} });
const cases = {
  '기본': {},
  '창문과 한강': { windows: new T.Texture(), han: han(), anisotropy: 8 },
  '첫 화면': { han: han(), models: [['a', 0, 0, 300], ['b', 800, 500, 200]] },
};

export function scenes() {
  const out = [];
  for (const [name, options] of Object.entries(cases)) {
    const { meta, boxes: list, heights } = city(name === '첫 화면' ? 14000 : 2600), origin = [194500, 550500], picture = image();
    let closed = 0;
    picture.close = () => closed++;
    if (name === '기본') picture.mipmaps = [{ data: new Uint8Array(16), width: 4, height: 4 }];
    const ground = makeFarGround(meta, heights, picture, list, origin, { detail: new T.Texture(), ...options });
    const parts = ground.mesh.children, camera = new T.PerspectiveCamera(50, 1.8, 1, 9000);
    out.push(`${name} 틀 | ${ground.reach} ${ground.ridgeReach} ${ground.mesh.visible} 압축 비움 ${picture.mipmaps === null} 열쇠 ${Object.keys(ground)}`);
    parts.forEach((mesh, i) => {
      const { material: m } = mesh, shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(shader);
      out.push(`${name} 그림 ${i} | ${mesh.name} 보임 ${mesh.visible} 층 ${mesh.layers.mask} 거르기 ${mesh.frustumCulled} 도형 ${shape(mesh.geometry)} 열쇠 ${m.customProgramCacheKey()} 재질 ${hash([m.type, m.color.getHex(), m.roughness, m.metalness, m.map && [m.map.type, m.map.format, m.map.colorSpace, m.map.flipY, m.map.anisotropy, m.map.magFilter, m.map.minFilter, m.map.version]])} 셰이더 ${hash(shader.vertexShader)} ${hash(shader.fragmentShader)} 값 ${hash(Object.entries(shader.uniforms).map(([key, { value }]) => [key, plain(value)]))} 나눔 ${Object.values(shader.uniforms).every(one => Object.values(parts[0].material.userData.uniforms).includes(one))}`);
    });
    const { geometry: boxes } = parts.find(({ name }) => name === 'Far buildings'), ways = () => { const count = { whole: 0, split: 0, none: 0 }; for (const { way } of boxes.userData.standing()) count[way]++; return Object.values(count); };
    const mark = step => out.push(`${name} ${step} | 보임 ${[ground.mesh, ...parts].map(mesh => Number(mesh.visible)).join('')} 자리 ${JSON.stringify(parts.map(mesh => mesh.position.toArray()))} 값 ${hash(Object.entries(parts[0].material.userData.uniforms).map(([key, { value }]) => [key, plain(value)]))} 상자 ${JSON.stringify(ways())}/${boxes.attributes.farBox.count} ${shape(boxes)} 가장자리 ${shape(parts.find(({ name }) => name === 'Far ground edge').geometry)}`);
    const see = (step, eye, target, { look = target, ring = 0, ...more } = {}) => {
      camera.position.set(...eye); camera.lookAt(...look); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      resetRing(); setRing(camera, ring, 560, 1);
      ground.update(camera, new T.Vector3(...target), { inner: 800, outer: 4000, cells: 0b0111001110011100000000000, corner: [-2400, -2400], size: 960, shown: true, ...more });
      mark(step);
    };
    ground.light({ glow: .5, sun: { position: [2, 5, 3], color: '#ffe0b0' }, sky: { lift: .2, gradient: ['#4070b0', '#90b0d0', '#d0dce4'] }, fog: '#c0ccd4', water: '#1c4a5c', waterDusk: .3 }); mark('불빛');
    see('숨김', [0, 200, 400], [0, 0, 0], { shown: false });
    see('능선만', [0, 200, 400], [30, 0, -60], { shown: false, ridges: 900 });
    see('처음', [0, 200, 400], [0, 0, 0]);
    see('조금 옮김', [100, 200, 400], [100, 0, 0]);
    see('240m 넘김', [300, 200, 400], [300, 0, 0]);
    see('250m 옮김', [300, 200, 400], [550, 0, 0]);
    see('조각이 지어짐', [300, 200, 400], [300, 0, 0], { cells: 0b1111111111111111111111111, outer: 3000 });
    see('모서리 옮김', [300, 200, 400], [300, 0, 0], { corner: [-1440, -2400] });
    see('전투', [300, 60, 100], [300, 0, 0], { battle: true, ridges: 700 });
    see('전투 안쪽 끝', [300, 60, 100], [300, 0, 0], { battle: true, inner: 500 });
    see('전투 이동', [420, 60, 100], [420, 0, 0], { battle: true, cells: 7, outer: 1e9 });
    see('휴대폰 전투의 원', [420, 60, 100], [420, 0, 0], { battle: true, ring: 308, outer: 560 });
    camera.userData.mapAerial = true;
    see('내려다보기', [0, 3000, 2500], [0, 0, 0], { outer: undefined });
    camera.userData.seoulFlight = true;
    see('첫 화면', [-3000, 900, 2500], [0, 0, 0], { outer: undefined, ridges: 800 });
    see('첫 화면 조금 돌아보기', [-3000, 900, 2500], [0, 0, 0], { look: [0, 0, 700], outer: undefined, ridges: 800 });
    see('첫 화면 돌아보기', [-3000, 900, 2500], [-3000, 300, 6000], { outer: undefined, ridges: 800 });
    see('첫 화면 제자리', [-3000, 900, 2500], [-3000, 300, 6000], { outer: undefined, ridges: 800 });
    resetRing();
    let gone = 0;
    for (const { geometry, material } of parts) for (const each of [geometry, material]) each.addEventListener('dispose', () => gone++);
    ground.dispose();
    out.push(`${name} 버림 | ${gone} ${closed}`);
  }
  out.push(`고리 | ${shape(ringGeometry())}`, `능선 임포스터 | ${shape(pictureGeometry())}`);
  return out.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), scenes());
