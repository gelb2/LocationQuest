// 정본: [가려진 면을 칠하지 않는다](../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 조각의 땅을 물 칸과 마른 칸으로 나눈다. 마른 칸에는 화소를 버리는 명령이 없는 재질을 쓰므로, 버려질 화소가 하나라도 들면 물가에 땅이 드러난다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { containsAt } from './mapped/polygon-coverage.js';
import { drawRules } from './shared/draw-rules.js';
import { groundOf } from './world-real/materials.js';
import { cellSpans, chooseSpans } from './world-real/part-spans.js';
import { groundIn } from './world-real/shell-geometry.js';
import { markWetCells, wetReach } from './world-real/wet-cells.js';

const half = 480, texel = 2 * half / 512, { ground } = drawRules(), [plainFrom] = ground.lod.m;
/** 조각의 땅처럼 12m 칸으로 나눈 평면과 둘레의 치마 벽. */
function land() {
  const position = [], index = [], quad = corners => { const at = position.length / 3; for (const corner of corners) position.push(...corner); index.push(at, at + 1, at + 2, at, at + 2, at + 3); };
  for (let x = -half; x < half; x += 12) {
    for (let z = -half; z < half; z += 12) quad([[x, 0, z], [x, 0, z + 12], [x + 12, 0, z + 12], [x + 12, 0, z]]);
    for (const edge of [-half, half]) { quad([[x, 0, edge], [x + 12, 0, edge], [x + 12, -9, edge], [x, -9, edge]]); quad([[edge, 0, x], [edge, 0, x + 12], [edge, -9, x + 12], [edge, -9, x]]); }
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  return { geometry, spans: cellSpans(geometry) };
}
const marked = (water, reach) => markWetCells(land().spans, water, reach);
/** 자료의 고리는 첫 점으로 닫힌다. */
const closed = ring => [...ring, ring[0]], area = (...ring) => ({ ring: closed(ring), holes: [] }), box = (west, north, east, south) => area([west, north], [east, north], [east, south], [west, south]);
/** 구간마다의 [서, 북, 동, 남]. */
const cells = ({ count, boxes }) => Array.from({ length: count }, (_, i) => [boxes[i * 6], boxes[i * 6 + 2], boxes[i * 6 + 3], boxes[i * 6 + 5]]);
const cellAt = (spans, x, z) => cells(spans).findIndex(([west, north, east, south]) => x > west && x < east && z > north && z < south);
const river = area([-500, -420], [500, 330], [500, 400], [-500, -350]), brook = area([-60, -480], [-52, -480], [-20, 480], [-28, 480]);
const lake = { ...box(-300, -300, 300, 300), holes: [closed([[-200, -200], [200, -200], [200, 200], [-200, 200]])] };

test('물이 칠한 화소를 읽을 수 있는 자리는 모두 물 칸이다', () => {
  for (const water of [[river], [brook], [lake], [river, brook]]) {
    const spans = marked(water), all = cells(spans);
    for (let row = 0; row < 512; row++) for (let column = 0; column < 512; column++) {
      const x = column * texel - half, z = row * texel - half;
      // 물이 화소의 한 귀퉁이만 덮어도 칠해진다. 이중선형으로 읽으면 그 가운데에서 한 화소 떨어진 자리까지 번진다.
      if (!water.some(item => [.02, .34, .66, .98].some(u => [.02, .34, .66, .98].some(v => containsAt(item, x + u * texel, z + v * texel))))) continue;
      const [west, north, east, south] = [x - texel / 2, z - texel / 2, x + texel * 1.5, z + texel * 1.5];
      for (const [i, cell] of all.entries()) if (!spans.wet[i]) assert.ok(cell[0] > east || cell[2] < west || cell[1] > south || cell[3] < north, `${i}번 칸이 물의 번짐에 걸친다`);
    }
  }
});

test('비스듬한 강 옆의 마른 칸은 물 칸이 아니다. 강의 외곽 상자는 조각을 거의 다 덮는다', () => {
  const spans = marked([river]), near = ([west, north, east, south]) => {
    for (let x = west - wetReach; x <= east + wetReach; x += .5) for (let z = north - wetReach; z <= south + wetReach; z += .5) if (containsAt(river, x, z)) return 1;
    return 0;
  };
  assert.deepEqual([...spans.wet], cells(spans).map(near));
  const wet = spans.wet.reduce((sum, each) => sum + each, 0);
  assert.ok(wet > 20 && wet < spans.count * .3, `${spans.count}칸 가운데 ${wet}칸`);
  assert.ok(cells(spans).filter(([, north, , south]) => south > -428 && north < 408).length > spans.count * .8);
});

test('여유 8m의 안팎', () => {
  const spans = land().spans, i = cellAt(spans, 100, 100), [west, north, east, south] = cells(spans)[i];
  const wet = item => markWetCells(spans, [item]).wet[i];
  assert.equal(wetReach, 8);
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const beside = gap => { const cx = x > 0 ? east + gap + 5 : x < 0 ? west - gap - 5 : (west + east) / 2, cz = z > 0 ? south + gap + 5 : z < 0 ? north - gap - 5 : (north + south) / 2; return box(cx - 5, cz - 5, cx + 5, cz + 5); };
    assert.deepEqual([wet(beside(7.9)), wet(beside(8.1))], [1, 0]);
  }
});

test('물속에 통째로 든 칸은 물 칸이고, 구멍 속 칸과 물 없는 조각은 마른 칸이다', () => {
  const spans = marked([lake]), at = (x, z) => spans.wet[cellAt(spans, x, z)];
  assert.deepEqual([at(-250, 10), at(10, 10), at(-190, 10), at(-400, -400)], [1, 0, 1, 0]);
  const flooded = marked([box(-600, -600, 600, 600)]);
  assert.ok(flooded.wet.every(Boolean));
  assert.equal(marked([box(490, -480, 600, 480)]).hasWet, false, '이웃 조각의 물은 8m 밖이면 상관없다');
  const dry = marked([]);
  assert.deepEqual([dry.hasWet, dry.wet.length, spans.hasWet], [false, dry.count, true]);
});

test('마른 칸과 물 칸, 가까운 칸과 먼 칸을 따로 고르면 빠지거나 겹치는 삼각형이 없다', () => {
  const { geometry, spans } = land(), { count, boxes } = spans, starts = new Int32Array(count), counts = new Int32Array(count), still = new THREE.Matrix4();
  const eye = (x, z, y = 40) => { const camera = new THREE.PerspectiveCamera(44, 1.8, 1, 2000); camera.position.set(x, y, z); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); return camera; };
  const above = () => { const camera = new THREE.OrthographicCamera(-300, 300, 300, -300, 1, 900); camera.position.set(0, 400, .01); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); return camera; };
  const sent = (camera, part) => { const out = []; for (let i = chooseSpans(spans, still, camera, 1080, starts, counts, undefined, 0, undefined, 0, undefined, part, ground) - 1; i >= 0; i--) for (let k = 0; k < counts[i]; k += 3) out.push(starts[i] + k); assert.equal(out.length * 3, spans.total); return out.sort((a, b) => a - b); };
  const cameras = [eye(0, 700), eye(-300, 200), eye(450, -450), eye(10, 40, 12), above()], before = cameras.map(camera => sent(camera));
  /** 삼각형이 든 칸의 상자까지의 거리(m). */
  const away = ({ position: { x, y, z } }, at) => { let i = 0; while (!(at >= spans.start[i] && at < spans.start[i] + spans.sizes[i * (spans.sizes.length / count)])) i++; const b = i * 6; return Math.hypot(Math.max(boxes[b] - x, 0, x - boxes[b + 3]), Math.max(boxes[b + 1] - y, 0, y - boxes[b + 4]), Math.max(boxes[b + 2] - z, 0, z - boxes[b + 5])); };
  markWetCells(spans, [river, brook]);
  for (const [i, camera] of cameras.entries()) {
    const [[dry, dryFar], [wet, wetFar]] = [false, true].map(wet => [false, true].map(far => sent(camera, { wet, far })));
    assert.deepEqual([...dry, ...dryFar, ...wet, ...wetFar].sort((a, b) => a - b), before[i]);
    assert.ok(dry.length + dryFar.length && wet.length + wetFar.length);
    assert.ok([...dryFar, ...wetFar].every(at => away(camera, at) >= plainFrom * .999) && [...dry, ...wet].every(at => camera.isOrthographicCamera || away(camera, at) < plainFrom * 1.001));
    if (camera.isOrthographicCamera) assert.equal(dryFar.length + wetFar.length, 0, '위에서 곧게 내려다보는 지도는 모두 가까운 칸이다');
    assert.deepEqual(sent(camera), before[i]);
  }
  assert.ok([false, true].every(far => [false, true].some(wet => sent(cameras[3], { wet, far }).length)), '가까이 선 카메라에는 두 거리의 칸이 함께 보인다');
});

const picture = new THREE.Texture(), value = held => ({ value: held }), plan = () => ({ texture: value(picture), area: value(new THREE.Vector4()), paved: value(picture), plan: value(picture), planTexel: value(1) });
const shared = { groundOptions: { map: picture, normalMap: picture }, detail: picture, turf: { map: picture, normalMap: picture, roughnessMap: picture }, wet: value(0) };
function compiled(material) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, {});
  return shader;
}
const discards = material => compiled(material).fragmentShader.split('\n').filter(line => /\bdiscard;/.test(line)).map(line => line.trim());
const edge = 'if (any(lessThan(farUv, -spill)) || any(greaterThan(farUv, 1. + spill))) discard;', wetSpot = 'if (layer.r > .68 && terrainHeight > .02) discard;';

test('조각의 마른 땅에는 버리는 명령이 없고, 물 칸은 물 자리만, 물가는 평면도 밖만 버린다. 먼 칸도 같다', () => {
  const near = plan(), far = plan(), waterY = value(3), shift = value(new THREE.Vector2(5, 6)), { terrain, terrainSolid, terrainPlain, terrainSolidPlain, wetBank } = groundOf(shared, near, far, waterY, shift, { tiled: true }), land = [terrain, terrainSolid, terrainPlain, terrainSolidPlain];
  assert.deepEqual([...land, wetBank].map(discards), [[wetSpot], [], [wetSpot], [], [edge]]);
  assert.equal(new Set([...land, wetBank].map(material => material.customProgramCacheKey())).size, 5);
  assert.ok(land.every(({ id }) => id < wetBank.id), '깊이가 같은 면은 재질을 만든 차례로 겹친다');
  // 버리는 줄 말고는 셰이더도 값도 같다. 유니폼은 같은 상자라 한쪽만 고쳐도 함께 바뀐다.
  const [wet, dry] = [terrain, terrainSolid].map(compiled), plain = text => text.replaceAll(wetSpot, '');
  assert.deepEqual([plain(wet.fragmentShader), wet.vertexShader], [dry.fragmentShader, dry.vertexShader]);
  assert.deepEqual(Object.keys(wet.uniforms), Object.keys(dry.uniforms));
  for (const [name, held] of Object.entries(wet.uniforms)) if ([...Object.values(near), ...Object.values(far), waterY, shift, shared.wet].includes(held)) assert.equal(dry.uniforms[name], held, name);
  assert.ok([near.texture, near.area, far.texture, far.area, waterY, shift].every(held => Object.values(dry.uniforms).includes(held)));
  // 먼 칸의 재질은 거리의 몫이 1로 굳은 것뿐이다. 가까운 재질도 그 거리에서 몫이 1이라 칸의 경계에서 색이 같다.
  const far1 = text => text.replace(/(const )?float plain = [^;]+;/, '');
  for (const [close, distant] of [[terrain, terrainPlain], [terrainSolid, terrainSolidPlain]].map(pair => pair.map(compiled))) {
    assert.ok(close.fragmentShader.includes(`smoothstep(plainEnds.x, plainEnds.y, dot(vViewPosition, vViewPosition))`) && Math.abs(close.uniforms.plainEnds.value.y - plainFrom ** 2) < .01 && close.uniforms.plainEnds.value.x < plainFrom ** 2 && distant.fragmentShader.includes('const float plain = 1.;'));
    assert.deepEqual([far1(close.fragmentShader), close.vertexShader, Object.keys(close.uniforms)], [far1(distant.fragmentShader), distant.vertexShader, Object.keys(distant.uniforms)]);
  }
  for (const each of land) for (const key of ['map', 'normalMap', 'side', 'roughness', 'metalness', 'vertexColors', 'envMapIntensity', 'transparent', 'depthWrite', 'polygonOffset']) assert.deepEqual(each[key], terrain[key], key);
});

test('단일 구역의 땅은 재질이 둘이고 버리는 명령도 그대로다', () => {
  const made = groundOf(shared, plan(), plan());
  assert.deepEqual(Object.keys(made), ['terrain', 'wetBank']);
  assert.deepEqual(Object.values(made).map(discards), [[edge, wetSpot], [edge]]);
  assert.deepEqual(Object.values(made).map(material => material.customProgramCacheKey()), ['gyeongan-ground-surface', 'gyeongan-bank-surface']);
});

test('땅의 메시: 칸이 없으면 하나, 마른 조각은 가까운 칸과 먼 칸의 둘, 물 칸이 있으면 같은 도형을 넷이 나눠 그린다', () => {
  const ground = Object.fromEntries(['terrain', 'terrainSolid', 'terrainPlain', 'terrainSolidPlain'].map(name => [name, new THREE.MeshBasicMaterial({ name })]));
  const lay = water => {
    const { geometry, spans } = land(), { array } = geometry.attributes.position, slot = { ground }, blank = size => new Float32Array(array.length / 3 * size);
    const mesh = groundIn(slot, { position: array, normal: blank(3), uv: blank(2), color: blank(3), index: geometry.index.array }, water && markWetCells(spans, water));
    assert.equal(mesh, slot.groundMeshes[0]);
    return slot.groundMeshes;
  };
  const told = meshes => meshes.map(({ material, userData: { groundPart: part } }) => [material.name, part?.wet, part?.far]), dry = [['terrainSolid', false, false], ['terrainSolidPlain', false, true]];
  assert.deepEqual(told(lay()), [['terrain', undefined, undefined]], '탐색 지도의 땅은 칸을 나누지 않는다');
  assert.deepEqual(told(lay([])), dry);
  const both = lay([river]);
  assert.deepEqual(told(both), [...dry, ['terrain', true, false], ['terrainPlain', true, true]]);
  assert.ok(both.every(({ geometry }) => geometry === both[0].geometry), '정점과 색인을 복제하지 않는다');
  assert.ok(both.every(({ receiveShadow, castShadow }) => receiveShadow && !castShadow));
  assert.deepEqual(both.map(({ userData }) => userData.bytes > 0), [true, false, false, false], '크기는 한 번만 센다');
});
