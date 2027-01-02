// 정본: [벽과 땅을 넘겨주는 원](../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ClampToEdgeWrapping, Color, LinearFilter, LinearMipmapLinearFilter, PerspectiveCamera, RGBAFormat, TextureUtils, UnsignedShort4444Type } from 'three';
import { farBankColour, farGroundRoads, farPaintColour, farRoadColours } from './world-real/far-ground-roads.js';
import { makeFarGround, readBoxes } from './world-real/far-ground.js';
import { pictureSizes } from './world-real/picture-size.js';
import { forgetRoads, keepRoads, roadCopy, roadLength, roadTexels } from './world-real/plan-roads.js';
import { closePlanWorker, drawTilePlan, releasePlanBuffers, slotTextures } from './world-real/plan-textures.js';
import { resetRing, setRing } from './world-real/stand-ring.js';

const size = 960, layerSize = roadTexels ** 2, all = 2 ** 25 - 1, small = 16;
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
/** 모든 단계를 텍셀 하나로 채운 사본의 배열. */
const flat = (texel, texels = small) => new Uint16Array(roadLength(texels)).fill(texel);
const levelsAt = (texels, width) => { const out = []; for (let w = width, at = 0; w >= 1; at += w * w, w /= 2) out.push(texels.subarray(at, at + w * w)); return out; };
/** 가운데가 (x, z)인 선 조각. */
function standing(id, x, z, texel = 0xf00f, texels = small) {
  const slot = { textures: { roads: roadCopy(1024, texels) } }, tile = { id, slot, offset: [x, z], state: 'built', controller: new AbortController() };
  slot.tile = tile;
  keepRoads(slot.textures.roads, flat(texel, texels));
  return tile;
}
const mapOf = (...tiles) => new Map(tiles.map(tile => [tile.id, tile]));
const settle = (roads, ...given) => { for (let i = 0; i < 27; i++) roads.follow(...given); };
/** 올린 것을 층과 단계마다 적는 그리개. */
function card() {
  const sent = [], held = new Map();
  let opened = 0;
  return { sent, held, get opened() { return opened; }, initTexture() { opened++; },
    copyTextureToTexture(source, _texture, _region, { z }, _from, level) {
      sent.push([z, level, source.image.width, source.image.height]);
      held.set(z + ':' + level, source.image.data.slice());
    } };
}
const open = (more = {}) => { const renderer = card(), roads = farGroundRoads({ renderer, size: small, ...more }); return { renderer, roads }; };
/** 셰이더 `farWays` 와 같은 차례로 층과 텍셀을 찾는다. 읽지 않는 자리는 undefined 다. */
function look({ renderer, roads: { uniforms } }, corner, x, z) {
  const u = (x - corner[0]) / size, v = (z - corner[1]) / size, column = Math.floor(u), row = Math.floor(v);
  if (column < 0 || row < 0 || column > 4 || row > 4 || !(uniforms.farRoadCells.value >> row * 5 + column & 1)) return;
  const layer = uniforms.farRoadLayer.value[row * 5 + column], { width } = uniforms.farRoads.value.image, at = part => Math.min(width - 1, Math.floor(part * width));
  return renderer.held.get(layer + ':0')[at(v - row) * width + at(u - column)];
}

test('칸마다 사본은 하나이고, 고운 평면도는 남기지 않으며, 배열은 풀에서 빌리고 비우면 돌려준다', () => {
  assert.equal(slotTextures(512, 1024, 1).roads.size, roadTexels);
  assert.equal(slotTextures(1024, 2048, 1).roads, undefined);
  const copy = roadCopy(1024, 128);
  keepRoads(copy, flat(1, 128)); const first = copy.mark, old = copy.texels.buffer;
  assert.equal(copy.levels.length, 8);
  assert.deepEqual(copy.levels.map(level => level.length), [16384, 4096, 1024, 256, 64, 16, 4, 1]);
  keepRoads(copy, flat(2, 128));
  assert.ok(copy.mark > first && old.byteLength === 0, '옛 배열은 풀로');
  keepRoads(copy, flat(3, 64));
  assert.deepEqual([copy.mark, copy.texels], [0, undefined], '크기가 다르면 옛 그림을 쓰지 않는다');
  keepRoads(copy, undefined);
  forgetRoads(undefined);
});

test('늦게 온 옛 조각의 답은 새 조각의 길을 바꾸지 않고, 칸을 비우면 길도 사라진다', async t => {
  const saved = [globalThis.Worker, globalThis.OffscreenCanvas], replies = [], asked = [];
  globalThis.OffscreenCanvas = class { getContext() { return {}; } };
  globalThis.Worker = class {
    postMessage({ id, roads }) { asked.push(roads); replies.push(data => this.onmessage({ data: { id, ...data } })); }
    terminate() {}
  };
  t.after(() => {
    closePlanWorker();
    for (const [i, key] of ['Worker', 'OffscreenCanvas'].entries()) if (saved[i] === undefined) delete globalThis[key]; else globalThis[key] = saved[i];
  });
  const slot = { width: 512, streets: 1024, texture: {}, paved: {}, plan: {}, roads: roadCopy(1024, 128) };
  let owner = 'old';
  const draw = key => drawTilePlan(slot, { manifest: {} }, {}, [], [], false, {}, false, () => owner === key);
  const answer = texel => ({ levels: { data: new Uint8Array(4), width: 1 }, roads: flat(texel, 128) });
  const old = draw('old');
  owner = 'new';
  const next = draw('new');
  assert.equal(slot.roads.mark, 0);
  assert.deepEqual(asked, [128, 128], '크기는 페이지가 넘긴다');
  replies[1](answer(2)); await next;
  const { mark } = slot.roads;
  assert.ok(mark > 0);
  const stale = answer(1);
  replies[0](stale); await old;
  assert.deepEqual([slot.roads.mark, slot.roads.texels[0], stale.roads.length], [mark, 2, 0]);
  releasePlanBuffers(slot);
  assert.deepEqual([slot.roads.mark, slot.roads.texels], [0, undefined]);
  owner = 'later';
  const later = draw('later');
  assert.equal(slot.roads.mark, 0, '그리는 동안에는 빈 칸이다');
  replies[2](answer(3)); await later;
  assert.ok(slot.roads.mark > mark);
});

test('배열 텍스처는 단계마다 자리를 잡고 한 번만 만들며, 기기 등급마다 예산 안이다', () => {
  for (const [texels, layers, megabytes] of [[256, 9, 1.58], [512, 9, 6.3], [512, 16, 11.2]]) {
    const renderer = card(), texture = farGroundRoads({ renderer, size: texels, layers, anisotropy: 16 }).uniforms.farRoads.value, { width, height, depth, data } = texture.image;
    assert.deepEqual([width, height, depth, data, texture.format, texture.type, renderer.opened], [texels, texels, layers, null, RGBAFormat, UnsignedShort4444Type, 1]);
    assert.equal(texture.mipmaps.length, Math.log2(texels) + 1);
    assert.deepEqual([texture.source.dataReady, texture.minFilter, texture.magFilter, texture.generateMipmaps, texture.anisotropy], [false, LinearMipmapLinearFilter, LinearFilter, false, 4]);
    assert.deepEqual([texture.wrapS, texture.wrapT], [ClampToEdgeWrapping, ClampToEdgeWrapping]);
    assert.equal(TextureUtils.getByteLength(width, height, texture.format, texture.type), texels * texels * 2);
    const bytes = roadLength(texels) * 2 * layers;
    assert.ok(bytes <= megabytes * 1e6, String(bytes));
  }
  assert.deepEqual([pictureSizes.phone.road, pictureSizes.tablet.road, pictureSizes.desktop.road], [256, 512, 512]);
  assert.match(read('./world-real/tile-world.js'), /tileSlots = touch \? 9 : 16;/);
  assert.match(read('./world-real/tile-world.js'), /renderer, layers: slots\.length,/);
});

test('한 장에 한 층의 모든 단계를 올리고, 다 올린 칸만 알리며, 그대로면 올리지 않는다', () => {
  const world = open(), { renderer, roads } = world, corner = [-2400, -2400];
  const tiles = mapOf(...[-960, 0, 960].map((x, i) => standing('t' + i, x, 0)));
  const step = () => { renderer.sent.length = 0; roads.follow(tiles, all, corner, size, true); return [renderer.sent.length, roads.uniforms.farRoadCells.value.toString(2).replaceAll('0', '').length]; };
  assert.deepEqual(step(), [5, 1]);
  assert.deepEqual(renderer.sent.map(([, level, width, height]) => [level, width, height]), [[0, 16, 16], [1, 8, 8], [2, 4, 4], [3, 2, 2], [4, 1, 1]]);
  assert.equal(new Set(renderer.sent.map(([z]) => z)).size, 1);
  assert.deepEqual(step(), [5, 2]);
  assert.deepEqual(step(), [5, 3]);
  for (let i = 0; i < 5; i++) assert.deepEqual(step(), [0, 3]);
  // 같은 칸에 다시 그리면 그 층 하나만 간다.
  keepRoads(tiles.get('t1').slot.textures.roads, flat(0x0f0f));
  assert.deepEqual(step(), [5, 3]);
  assert.equal(look(world, corner, 0, 0), 0x0f0f);
});

test('보는 지점이 옮겨 가도 남은 칸은 다시 보내지 않고, 음수 자리와 격자의 어긋남에도 제 조각을 읽는다', () => {
  // 조각의 가운데가 960 의 배수에서 벗어난 격자다. 선 조각은 층의 수를 넘지 않는다.
  for (const [ox, oz] of [[0, 0], [480, -480], [137.25, -611.5]]) {
    const world = open({ layers: 25 }), { renderer, roads } = world;
    const tiles = (cx, cz) => { const list = []; for (let row = -2; row <= 2; row++) for (let column = -2; column <= 2; column++) list.push(known(cx + column, cz + row)); return mapOf(...list); };
    const made = new Map(), known = (column, row) => {
      const key = column + '_' + row;
      if (!made.has(key)) made.set(key, standing(key, ox + column * size, oz + row * size, ((column + 20) * 64 + row + 20) & 0xffff));
      return made.get(key);
    };
    let before = new Set();
    for (const [cx, cz] of [[0, 0], [1, 0], [0, 0], [-1, -1], [-5, 4], [5, -5]]) {
      const corner = [ox + cx * size - 2400, oz + cz * size - 2400], standingNow = tiles(cx, cz);
      renderer.sent.length = 0;
      settle(roads, standingNow, all, corner, size, true);
      assert.equal(roads.uniforms.farRoadCells.value, all);
      const now = new Set(standingNow.keys()), fresh = [...now].filter(key => !before.has(key)).length;
      assert.ok(renderer.sent.length / 5 <= fresh, '남은 칸은 다시 보내지 않는다');
      before = now;
      for (let row = -2; row <= 2; row++) for (let column = -2; column <= 2; column++) for (const [dx, dz] of [[-479.9, -479.9], [0, 0], [479.9, 479.9]]) {
        const { slot } = known(cx + column, cz + row);
        assert.equal(look(world, corner, ox + (cx + column) * size + dx, oz + (cz + row) * size + dz), slot.textures.roads.texels[0], `${cx + column}, ${cz + row}`);
      }
      assert.equal(look(world, corner, corner[0] - .01, corner[1] + 5), undefined, '5 × 5 밖은 읽지 않는다');
      assert.equal(look(world, corner, corner[0] + 4800.01, corner[1] + 5), undefined);
    }
  }
});

test('층보다 많은 조각이 서도 이번 장에 읽는 층은 덮어쓰지 않는다', () => {
  const world = open({ layers: 2 }), corner = [-2400, -2400];
  settle(world.roads, mapOf(standing('a', -960, 0, 1), standing('b', 0, 0, 2), standing('c', 960, 0, 3)), all, corner, size, true);
  assert.equal(world.roads.uniforms.farRoadCells.value, 1 << 11 | 1 << 12);
  assert.deepEqual([look(world, corner, -960, 0), look(world, corner, 0, 0)], [1, 2]);
});

test('조각 안의 자리는 평면도의 서에서 동, 북에서 남으로 이어진다', () => {
  const tile = standing('a', 0, 0), world = open(), { texels } = tile.slot.textures.roads, corner = [-2400, -2400];
  for (let i = 0; i < small * small; i++) texels[i] = i;
  settle(world.roads, mapOf(tile), all, corner, size, true);
  assert.equal(look(world, corner, -479.9, -479.9), 0);
  assert.equal(look(world, corner, 479.9, -479.9), small - 1);
  assert.equal(look(world, corner, -479.9, 479.9), small * small - small);
  // 가까운 땅도 조각의 북서쪽 모서리에서 같은 방향으로 잰다.
  assert.match(read('./world-real/tile-world.js'), /area: \{ value: new THREE\.Vector4\(-half, -half, half \* 2, half \* 2\) \}/);
  assert.match(read('./world-real/terrain-shader.js'), /farUv = \(local - farArea\.xy\) \/ farArea\.zw/);
});

test('짓지 않은 칸, 떠난 조각, 넘겨준 칸, 그리는 중인 칸의 길은 읽지 않는다', () => {
  const corner = [-2400, -2400], seen = (change, cells = all, ringed = true) => {
    const { renderer, roads } = open(), tile = standing('a', 0, 0), tiles = mapOf(tile);
    settle(roads, tiles, all, corner, size, true);
    assert.equal(roads.uniforms.farRoadCells.value, 1 << 12);
    change(tile, tiles);
    renderer.sent.length = 0;
    settle(roads, tiles, cells, corner, size, ringed);
    assert.equal(renderer.sent.length, 0, '읽지 않는 칸은 보내지도 않는다');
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
  const world = open({ layers: 1 }), a = standing('a', 0, 0, 1), b = standing('b', 5 * size, 0, 2);
  settle(world.roads, mapOf(a, b), all, [-2400, -2400], size, true);
  assert.equal(look(world, [-2400, -2400], 0, 0), 1);
  const corner = [5 * size - 2400, -2400];
  settle(world.roads, mapOf(a, b), all, corner, size, true);
  assert.equal(look(world, corner, 5 * size, 0), 2);
  assert.equal(world.roads.uniforms.farRoadCells.value, 1 << 12);
});

const meta = { west: 0, north: 0, span: 15000, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} };
const boxes = () => readBoxes(new Uint8Array(9), 1);

test('먼 땅은 도형과 재질을 늘리지 않고, 원이 설 때만 선 조각의 길을 칠한다', t => {
  t.after(resetRing); resetRing();
  const far = makeFarGround(meta, new Float32Array(40000), {}, boxes(), [0, 0], { renderer: card(), layers: 9 }), ground = far.mesh.getObjectByName('Far ground'), camera = new PerspectiveCamera();
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <opaque_fragment>\n}' };
  ground.material.onBeforeCompile(shader);
  camera.position.set(7500, 20, 7500);
  const tile = { ...standing('a', 7500, 7500, 0xf00f, roadTexels), data: { structures: { buildings: [] } }, replaced: new Set() }; tile.slot.tile = tile;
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
    assert.equal(text.match(/\btexture(?:Grad|Lod)?\(farRoads,/g).length, 1);
    for (const found of [order(['lessThan(cell, ivec2(0))) || any(greaterThan(cell, ivec2(4)))) return vec4(-1.)', 'farRoadCells >> index', 'textureGrad(farRoads']),
      order(['float farWet =', 'float farStride =', 'float farSeen =', 'if (farRinged && farRegion > -.5 && farRoadCells != 0 && farSeen > 0.) road = farWays(farWorld', 'if (road.a >= 0.)', 'float farGreen =', 'float farBare =', 'farPainting);', 'diffuseColor.rgb *= .62 * (.84 + .32 * texture2D(farDetail, farWorld / 47.).g) * (.90 + .20 * texture2D(farDetail, farWorld / 13.).r);', '#include <opaque_fragment>'])]) {
      assert.deepEqual(found, found.toSorted((a, b) => a - b));
    }
    assert.match(text, /float farBare = \(1\. - farWet\) \* farSeen;/);
    // 조각이 선 자리는 한강의 그림을 읽지 않는다.
    if (han) assert.match(text, /if \(!farStands && hanDepth\(hanUv\(farWorld\)\) >= \.5\) discard;/);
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

test('주차장의 색은 가까운 아스팔트 바닥에서, 녹지 위 보행로의 색은 숲길의 흙에서 나왔다', () => {
  const surface = read('./world-real/street-surface.js'), terrain = read('./world-real/terrain-shader.js'), numbers = (text, pattern) => text.match(pattern)[1].split(',').map(Number);
  const shown = tone => { const lit = tone.map(value => value * 2.18); return lit.map(value => value * Math.min(1, .4 / light(lit)) * .8 / .5715); };
  assert.match(terrain, /vec3 pavement = mix\(poured, asphalt \* 2\.6 \/ \(1\. \+ yard\.b\)/);
  const lot = numbers(surface, /vec3 tone = mix\(vec3\(([^)]*)\)/).map(value => value * 2.6 * 1.1);
  const trail = numbers(terrain, /walk = mix\(walk, vec3\(([^)]*)\) \* \(\.86/).map(value => value * (.86 + .26 * .486));
  for (const [name, tone] of [['lot', lot], ['trail', trail]]) shown(tone).forEach((value, i) => assert.ok(Math.abs(value - farRoadColours[name][i]) < .006, `${name} ${value} ${farRoadColours[name][i]}`));
  assert.ok(light(farRoadColours.lot) / light(farRoadColours.carriage) > 2.4, '주차장은 차도보다 밝다');
  const tool = read('../tools/geography/build_far_ground.py'), bank = tool.match(/^CLASSES = .*30: "(#[0-9a-f]{6})"/m)[1];
  assert.deepEqual(farBankColour, new Color(bank).toArray());
});

test('녹지의 색은 보행로를 흙빛으로 바꿀 뿐이고 길은 지우지 않는다', () => {
  const tool = read('../tools/geography/build_far_ground.py'), classes = tool.match(/^CLASSES = .*$/m)[0].match(/#[0-9a-f]{6}/g), painted = tool.match(/^WATER, PARK.* = .*$/m)[0].match(/#[0-9a-f]{6}/g);
  const [low, high] = read('./world-real/far-ground-roads.js').match(/smoothstep\((\.\d+), (\.\d+), \(diffuseColor\.g - max/).slice(1).map(Number);
  const green = hex => { const { r, g, b } = new Color(hex), value = Math.min(1, Math.max(0, ((g - Math.max(r, b)) / (g + 1e-4) - low) / (high - low))); return value * value * (3 - 2 * value); };
  for (const hex of [classes[0], classes[1], classes[2], painted[1]]) assert.ok(green(hex) > .98, hex);
  for (const hex of [classes[4], ...painted.slice(2)]) assert.equal(green(hex), 0, hex);
});

test('칠은 흰 차선의 색에서 나왔고 시가지의 차도보다 밝다', () => {
  const white = new Color(JSON.parse(read('./world-real/lane-colors.json')).laneWhite).toArray();
  white.forEach((value, i) => assert.ok(Math.abs(farPaintColour[i] - value * .8 / .5715) < 1e-9));
  assert.ok(light(farPaintColour) / light(farRoadColours.carriage) > 3);
});
