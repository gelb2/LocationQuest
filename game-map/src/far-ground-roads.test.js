// 정본: [벽과 땅을 넘겨주는 원](../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ClampToEdgeWrapping, Color, LinearFilter, PerspectiveCamera, RGBAFormat, TextureUtils, UnsignedShort5551Type } from 'three';
import { farGroundRoads, farRoadColours } from './world-real/far-ground-roads.js';
import { makeFarGround, readBoxes } from './world-real/far-ground.js';
import { forgetRoads, keepRoads, roadCopy, roadTexels } from './world-real/plan-roads.js';
import { closePlanWorker, drawTilePlan, releasePlanBuffers, slotTextures } from './world-real/plan-textures.js';
import { resetRing, setRing } from './world-real/stand-ring.js';

const size = 960, layerSize = roadTexels ** 2, all = 2 ** 25 - 1;
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
/** 한 색으로 채운 256² 단계 하나. */
const flat = ([r, g, b], small = false) => {
  const data = small ? new Uint16Array(layerSize).fill(Math.round(r * 31 / 255) << 11 | Math.round(g * 63 / 255) << 5 | Math.round(b * 31 / 255)) : new Uint8Array(layerSize * 4);
  if (!small) for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i);
  return [{ width: 1024, data: null }, { width: roadTexels, data }];
};
const packed = ([r, g, b]) => r << 11 | g << 6 | b << 1 | 1;
/** 가운데가 (x, z)인 선 조각. */
function standing(id, x, z, colour = [255, 0, 0]) {
  const slot = { textures: { roads: roadCopy(1024) } }, tile = { id, slot, offset: [x, z], state: 'built', controller: new AbortController() };
  slot.tile = tile;
  keepRoads(slot.textures.roads, flat(colour));
  return tile;
}
const mapOf = (...tiles) => new Map(tiles.map(tile => [tile.id, tile]));
const settle = (roads, ...given) => { for (let i = 0; i < 13; i++) roads.follow(...given); };
/** 셰이더 `farWays` 와 같은 차례로 층과 텍셀을 찾는다. 읽지 않는 자리는 undefined 다. */
function look({ uniforms }, corner, x, z) {
  const u = (x - corner[0]) / size, v = (z - corner[1]) / size, column = Math.floor(u), row = Math.floor(v), { x: east, y: south } = uniforms.farRoadTurn.value;
  if (column < 0 || row < 0 || column > 4 || row > 4 || !(uniforms.farRoadCells.value >> row * 5 + column & 1)) return;
  const layer = (row + south) % 5 * 5 + (column + east) % 5, at = part => Math.min(roadTexels - 1, Math.floor(part * roadTexels));
  return uniforms.farRoads.value.image.data[layer * layerSize + at(v - row) * roadTexels + at(u - column)];
}

test('256² 단계만 5비트씩 옮기고 원본 평면도는 건드리지 않는다', () => {
  for (const small of [false, true]) for (const [colour, want] of [[[0, 0, 0], [0, 0, 0]], [[255, 0, 0], [31, 0, 0]], [[0, 255, 0], [0, 31, 0]], [[0, 0, 255], [0, 0, 31]], [[255, 255, 255], [31, 31, 31]]]) {
    const copy = roadCopy(1024), levels = flat(colour, small), before = levels[1].data.slice();
    keepRoads(copy, levels);
    assert.ok(copy.mark > 0);
    assert.ok(copy.texels.every(texel => texel === packed(want)), `${small} ${colour}`);
    assert.deepEqual(levels[1].data, before);
  }
  // 두 형식이 같은 그림이다. 565 의 초록은 끝 비트를 버리므로 한 단계까지 다르다.
  for (let value = 0; value < 256; value += 5) {
    const [wide, small] = [false, true].map(kind => { const copy = roadCopy(1024); keepRoads(copy, flat([value, value, value], kind)); return copy.texels[0]; });
    for (const shift of [11, 6, 1]) assert.ok(Math.abs((wide >> shift & 31) - (small >> shift & 31)) <= 1, String(value));
  }
});

test('칸마다 사본은 하나이고, 고운 평면도는 남기지 않는다', () => {
  assert.equal(slotTextures(512, 1024, 1).roads.texels.byteLength, 128 * 1024);
  assert.equal(slotTextures(1024, 2048, 1).roads, undefined);
  const copy = roadCopy(1024), { texels } = copy;
  keepRoads(copy, flat([255, 0, 0])); const first = copy.mark;
  keepRoads(copy, flat([0, 255, 0]));
  assert.ok(copy.mark > first);
  assert.equal(copy.texels, texels);
  keepRoads(copy, [{ width: 1, data: new Uint8Array(4) }]);
  assert.equal(copy.mark, 0, '256² 단계가 없으면 옛 그림을 쓰지 않는다');
  forgetRoads(undefined);
});

test('늦게 온 옛 조각의 답은 새 조각의 길을 바꾸지 않고, 칸을 비우면 길도 사라진다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas], replies = [];
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    postMessage({ id }) { replies.push(data => this.onmessage({ data: { id, ...data } })); }
    terminate() {}
  };
  t.after(() => {
    closePlanWorker();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) if (saved[i] === undefined) delete globalThis[key]; else globalThis[key] = saved[i];
  });
  const slot = { width: 512, streets: 1024, texture: {}, paved: {}, plan: {}, roads: roadCopy(1024) };
  let owner = 'old';
  const draw = key => drawTilePlan(slot, { manifest: {} }, {}, [], [], false, {}, false, () => owner === key);
  const levels = colour => { const { data } = flat(colour)[1], whole = new Uint8Array((4 * layerSize - 1) / 3 * 4); whole.set(data); return { data: whole, width: roadTexels }; };
  const old = draw('old');
  owner = 'new';
  const next = draw('new');
  assert.equal(slot.roads.mark, 0);
  replies[1]({ levels: levels([0, 255, 0]) }); await next;
  const { mark } = slot.roads;
  assert.ok(mark > 0);
  replies[0]({ levels: levels([255, 0, 0]) }); await old;
  assert.deepEqual([slot.roads.mark, slot.roads.texels[0]], [mark, packed([0, 31, 0])]);
  releasePlanBuffers(slot);
  assert.equal(slot.roads.mark, 0);
  owner = 'later';
  const later = draw('later');
  assert.equal(slot.roads.mark, 0, '그리는 동안에는 빈 칸이다');
  replies[2]({ levels: levels([0, 0, 255]) }); await later;
  assert.ok(slot.roads.mark > mark);
});

test('배열 텍스처는 25층, 층마다 128KiB, 모두 4.3MB 안이고 three 가 층의 크기를 셀 수 있다', () => {
  const texture = farGroundRoads().uniforms.farRoads.value, { data, width, height, depth } = texture.image;
  assert.deepEqual([width, height, depth, texture.format, texture.type], [256, 256, 25, RGBAFormat, UnsignedShort5551Type]);
  assert.equal(TextureUtils.getByteLength(width, height, texture.format, texture.type), 128 * 1024);
  assert.equal(data.byteLength, 25 * 128 * 1024);
  assert.ok(data.byteLength <= 4.3e6);
  assert.deepEqual([texture.wrapS, texture.wrapT, texture.magFilter, texture.minFilter, texture.generateMipmaps], [ClampToEdgeWrapping, ClampToEdgeWrapping, LinearFilter, LinearFilter, false]);
});

test('바뀐 층만 한 장에 둘까지 보내고, 그대로면 아무것도 보내지 않는다', () => {
  const roads = farGroundRoads(), texture = roads.uniforms.farRoads.value, corner = [-2400, -2400], { data } = texture.image;
  const tiles = mapOf(...[-960, 0, 960].map((x, i) => standing('t' + i, x, 0))), step = () => { roads.follow(tiles, all, corner, size, true); return [texture.layerUpdates.size, texture.version]; };
  assert.deepEqual(step(), [2, 2]);
  assert.equal(roads.uniforms.farRoadCells.value.toString(2).replaceAll('0', '').length, 2, '아직 담지 않은 칸은 알리지 않는다');
  assert.deepEqual(step(), [3, 3]);
  texture.clearLayerUpdates();
  for (let i = 0; i < 5; i++) assert.deepEqual(step(), [0, 3]);
  assert.equal(texture.image.data, data);
  // 같은 칸에 다시 그리면 그 층 하나만 간다.
  keepRoads(tiles.get('t1').slot.textures.roads, flat([0, 255, 0]));
  assert.deepEqual(step(), [1, 4]);
  assert.equal(look(roads, corner, 0, 0), packed([0, 31, 0]));
});

test('보는 지점이 옮겨 가도 남은 칸은 다시 보내지 않고, 음수 자리와 격자의 어긋남에도 제 조각을 읽는다', () => {
  // 조각의 가운데가 960 의 배수에서 벗어난 격자다.
  for (const [ox, oz] of [[0, 0], [480, -480], [137.25, -611.5]]) {
    const roads = farGroundRoads(), texture = roads.uniforms.farRoads.value, tiles = new Map();
    for (let row = -7; row <= 7; row++) for (let column = -7; column <= 7; column++) {
      const tile = standing(column + '_' + row, ox + column * size, oz + row * size, [(column + 7) * 16, (row + 7) * 16, 0]);
      tiles.set(tile.id, tile);
    }
    for (const [i, [cx, cz]] of [[0, 0], [1, 0], [0, 0], [-1, -1], [-5, 4], [5, -5]].entries()) {
      const corner = [ox + cx * size - 2400, oz + cz * size - 2400], { version } = texture;
      settle(roads, tiles, all, corner, size, true);
      assert.equal(roads.uniforms.farRoadCells.value, all);
      if (i === 1 || i === 2) assert.equal(texture.version - version, 5, '새로 든 한 줄 다섯 칸만 보낸다');
      for (let row = -2; row <= 2; row++) for (let column = -2; column <= 2; column++) for (const [dx, dz] of [[-479.9, -479.9], [0, 0], [479.9, 479.9]]) {
        const { slot } = tiles.get(cx + column + '_' + (cz + row));
        assert.equal(look(roads, corner, ox + (cx + column) * size + dx, oz + (cz + row) * size + dz), slot.textures.roads.texels[0], `${cx + column}, ${cz + row}`);
      }
      assert.equal(look(roads, corner, corner[0] - .01, corner[1] + 5), undefined, '5 × 5 밖은 읽지 않는다');
      assert.equal(look(roads, corner, corner[0] + 4800.01, corner[1] + 5), undefined);
    }
  }
});

test('조각 안의 자리는 평면도의 서에서 동, 북에서 남으로 이어진다', () => {
  const tile = standing('a', 0, 0), roads = farGroundRoads(), { texels } = tile.slot.textures.roads, corner = [-2400, -2400];
  for (let i = 0; i < texels.length; i++) texels[i] = i;
  settle(roads, mapOf(tile), all, corner, size, true);
  assert.equal(look(roads, corner, -479.9, -479.9), 0);
  assert.equal(look(roads, corner, 479.9, -479.9), roadTexels - 1);
  assert.equal(look(roads, corner, -479.9, 479.9), layerSize - roadTexels);
  // 가까운 땅도 조각의 북서쪽 모서리에서 같은 방향으로 잰다.
  assert.match(read('./world-real/tile-world.js'), /area: \{ value: new THREE\.Vector4\(-half, -half, half \* 2, half \* 2\) \}/);
  assert.match(read('./world-real/terrain-shader.js'), /farUv = \(local - farArea\.xy\) \/ farArea\.zw/);
});

test('짓지 않은 칸, 떠난 조각, 넘겨준 칸, 그리는 중인 칸의 길은 읽지 않는다', () => {
  const corner = [-2400, -2400], seen = (change, cells = all, ringed = true) => {
    const roads = farGroundRoads(), tile = standing('a', 0, 0), tiles = mapOf(tile);
    settle(roads, tiles, all, corner, size, true);
    assert.equal(roads.uniforms.farRoadCells.value, 1 << 12);
    change(tile, tiles);
    const { version } = roads.uniforms.farRoads.value;
    settle(roads, tiles, cells, corner, size, ringed);
    assert.equal(roads.uniforms.farRoads.value.version, version, '읽지 않는 칸은 보내지도 않는다');
    return roads.uniforms.farRoadCells.value;
  };
  const same = () => {};
  assert.equal(seen(same), 1 << 12);
  assert.equal(seen(same, all & ~(1 << 12)), 0);
  assert.equal(seen(same, all, false), 0, '원을 거두면 읽지 않는다');
  assert.equal(seen(tile => { tile.state = 'gone'; }), 0);
  assert.equal(seen(tile => { tile.controller.abort(); }), 0);
  assert.equal(seen(tile => { tile.slot.tile = null; }), 0);
  assert.equal(seen(tile => { tile.slot.tile = { id: 'b' }; }), 0, '칸을 넘겨받은 조각의 그림을 옛 자리에 칠하지 않는다');
  assert.equal(seen(tile => forgetRoads(tile.slot.textures.roads)), 0);
  assert.equal(seen((tile, tiles) => tiles.clear()), 0);
  assert.equal(seen(tile => { tile.slot = {}; }), 0);
});

test('한 층을 두 조각이 이어 써도 앞 조각의 그림이 남지 않는다', () => {
  const roads = farGroundRoads(), a = standing('a', 0, 0, [255, 0, 0]), b = standing('b', 5 * size, 0, [0, 255, 0]);
  settle(roads, mapOf(a, b), all, [-2400, -2400], size, true);
  assert.equal(look(roads, [-2400, -2400], 0, 0), packed([31, 0, 0]));
  const corner = [5 * size - 2400, -2400];
  settle(roads, mapOf(a, b), all, corner, size, true);
  assert.equal(look(roads, corner, 5 * size, 0), packed([0, 31, 0]));
  assert.equal(roads.uniforms.farRoadCells.value, 1 << 12);
});

const meta = { west: 0, north: 0, span: 15000, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} };
const boxes = () => readBoxes(new Uint8Array(9), 1);

test('먼 땅은 도형과 재질을 늘리지 않고, 원이 설 때만 선 조각의 길을 칠한다', t => {
  t.after(resetRing); resetRing();
  const far = makeFarGround(meta, new Float32Array(40000), {}, boxes(), [0, 0]), ground = far.mesh.getObjectByName('Far ground'), camera = new PerspectiveCamera();
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <opaque_fragment>\n}' };
  ground.material.onBeforeCompile(shader);
  camera.position.set(7500, 20, 7500);
  const tile = { ...standing('a', 7500, 7500), data: { structures: { buildings: [] } }, replaced: new Set() }; tile.slot.tile = tile;
  const tiles = mapOf(tile), draw = cells => { far.marks(tiles); far.update(camera, { x: 7500, z: 7500 }, { inner: 760, outer: 800, cells, corner: [5100, 5100], size, shown: true }); return [shader.uniforms.farRoadCells.value, ground.geometry.drawRange.count]; };
  assert.equal(draw(all)[0], 0, '원을 쓰지 않는 시점');
  setRing(camera, 308, 560, 1);
  const [cells, sent] = draw(all);
  assert.equal(cells, 1 << 12);
  tiles.clear();
  assert.deepEqual(draw(all), [0, sent], '길이 있어도 없어도 보내는 땅은 같다');
  assert.equal(far.mesh.children.filter(({ material }) => material === ground.material).length, 2, '땅과 그 테두리만 이 재질을 쓴다');
  assert.equal(ground.material.customProgramCacheKey(), 'far-ground');
  let gone = 0;
  shader.uniforms.farRoads.value.addEventListener('dispose', () => gone++);
  far.dispose();
  assert.deepEqual([gone, shader.uniforms.farRoadCells.value], [1, 0]);
});

test('셰이더는 범위와 칸을 본 뒤 맨 땅에서 한 번만 읽고, 물과 미세 질감의 줄은 그대로다', t => {
  for (const han of [undefined, { uniforms: {} }]) {
    const far = makeFarGround(meta, new Float32Array(40000), {}, boxes(), [0, 0], { han }), shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <opaque_fragment>\n}' };
    t.after(() => far.dispose());
    far.mesh.getObjectByName('Far ground').material.onBeforeCompile(shader);
    const text = shader.fragmentShader, order = marks => marks.map(mark => { const at = text.indexOf(mark); assert.ok(at >= 0, mark); return at; });
    assert.equal(text.match(/\bsampler2DArray\b/g).length, 1);
    assert.equal(text.match(/\(farRoads,/g).length, 1);
    for (const found of [order(['lessThan(cell, ivec2(0))) || any(greaterThan(cell, ivec2(4)))) return vec3(0.)', 'farRoadCells >> ', 'textureLod(farRoads']),
      order(['float farWet =', 'float farStride =', 'if (farRinged && farRegion > -.5 && farRoadCells != 0 && farBare > 0.) farWay = farWays(farWorld)', 'farWay.r);', 'diffuseColor.rgb *= .62 * (.84 + .32 * texture2D(farDetail, farWorld / 47.).g) * (.90 + .20 * texture2D(farDetail, farWorld / 13.).r);', '#include <opaque_fragment>'])]) {
      assert.deepEqual(found, found.toSorted((a, b) => a - b));
    }
    assert.match(text, /float farBare = \(1\. - farWet\) \*/);
  }
});

const light = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b;

test('길의 색은 가까운 길에서 나왔고 시가지의 땅색에 묻히지 않는다', () => {
  const near = read('./world-real/street-surface.js'), numbers = pattern => near.match(pattern)[1].split(',').map(Number);
  const asphalt = numbers(/vec3 tone = mix\(vec3\(([^)]*)\)/), paver = numbers(/tone = mix\(vec3\(([^)]*)\), tone/);
  // 가까운 땅의 2.18 배와 밝기의 끝 .40, 건물 사이의 그늘 .8, 먼 땅이 뒤에서 곱하는 .5715.
  const shown = tone => { const lit = tone.map(value => value * 2.18); return lit.map(value => value * Math.min(1, .4 / light(lit)) * .8 / .5715); };
  for (const [name, tone] of [['carriage', asphalt], ['walk', paver]]) shown(tone).forEach((value, i) => assert.ok(Math.abs(value - farRoadColours[name][i]) < .006, `${name} ${value} ${farRoadColours[name][i]}`));
  const tool = read('../tools/geography/build_far_ground.py'), painted = tool.match(/^WATER, PARK.* = .*$/m)[0].match(/#[0-9a-f]{6}/g), linear = hex => new Color(hex).toArray();
  // 한강이 있는 서울의 셰이더는 회색 땅에 .90 을 곱한다.
  for (const hex of [painted[3], painted[4]]) for (const share of [1, .9]) {
    const land = light(linear(hex)) * share;
    assert.ok(land / light(farRoadColours.carriage) > 1.3, `차도와 ${hex}`);
    assert.ok(light(farRoadColours.walk) / land > 1.02, `보도와 ${hex}`);
  }
  assert.ok(light(farRoadColours.walk) / light(farRoadColours.carriage) > 2.4);
});

test('녹지의 색에는 길을 칠하지 않고 회색 땅에는 다 칠한다', () => {
  const tool = read('../tools/geography/build_far_ground.py'), classes = tool.match(/^CLASSES = .*$/m)[0].match(/#[0-9a-f]{6}/g), painted = tool.match(/^WATER, PARK.* = .*$/m)[0].match(/#[0-9a-f]{6}/g);
  const [low, high] = read('./world-real/far-ground-roads.js').match(/smoothstep\((\.\d+), (\.\d+), \(diffuseColor\.g - max/).slice(1).map(Number);
  const green = hex => { const { r, g, b } = new Color(hex), value = Math.min(1, Math.max(0, ((g - Math.max(r, b)) / (g + 1e-4) - low) / (high - low))); return value * value * (3 - 2 * value); };
  for (const hex of [classes[0], classes[1], classes[2], painted[1]]) assert.ok(green(hex) > .98, hex);
  for (const hex of [classes[4], ...painted.slice(2)]) assert.equal(green(hex), 0, hex);
});
