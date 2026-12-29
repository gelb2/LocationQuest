// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 2D 가로수가 3D와 같은 원본 수종·높이·수관 폭·시드를 쓰고, 수종별 도트와 그림자·원거리 도로 가림 방지가 맞는지 본다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { crownWidths, streetKind, streetMetrics } from './mapped/street-tree.js';
import { tileFrame } from './mapped/tile-index.js';
import { cityWorld } from './pixel-real/city-world.js';
import { dot } from './pixel-real/grain.js';
import { ink } from './pixel-real/inks.js';
import { castShade, layPlan, plant, strew } from './pixel-real/plan.js';
import { rise } from './pixel-real/projection.js';
import { drawTree } from './pixel-real/tree.js';
import { land } from './pixel-real/world.js';
import { treeAssembly, treeRows } from './world-real/vegetation.js';

function makePlan(metres, width, height, fillKind = land.walk, { x0 = 0, z0 = 0 } = {}) {
  const kinds = new Uint8Array(width * height).fill(fillKind);
  const tops = new Float32Array(width * height).fill(-1e3);
  const walls = new Uint8Array(width * height);
  const area = [x0 * metres, z0 * metres, (x0 + width) * metres, (z0 + height) * metres];
  return {
    x0, z0, width, height, kinds, tops, walls, area,
    at: (x, z) => {
      const col = Math.floor(x / metres) - x0, row = Math.floor(z / metres) - z0;
      return col < 0 || row < 0 || col >= width || row >= height ? -1 : row * width + col;
    },
  };
}

function makeWorld(trees, ground = () => 0) {
  return { spots: () => [], trees: () => trees, ground };
}

function renderTree(tree, metres = .4, { shaded = false } = {}) {
  const lift = rise / metres, pixels = new Map(), width = 128, height = 128;
  let putCalls = 0;
  const sheet = {
    metres, width, height, lift,
    project: (x, z, y) => [width / 2 + x / metres, height / 2 + z / metres - y * lift],
    slope: () => 0,
    shaded: () => shaded,
    put(x, y, at, ink, tone) {
      putCalls++;
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const key = `${x},${y}`, prev = pixels.get(key);
      if (!prev || at >= prev.at) pixels.set(key, { x, y, at, ink, tone });
    },
  };
  drawTree(sheet, tree);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const { x, y } of pixels.values()) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const mask = [...pixels.keys()].sort().join(';');
  return {
    pixels, mask, putCalls,
    spanX: pixels.size ? maxX - minX + 1 : 0,
    spanY: pixels.size ? maxY - minY + 1 : 0,
  };
}

test('3D와 2D 가로수는 같은 수종·높이·수관 폭·시드를 쓰고, 끝 두 글자 충돌과 전수 활엽수 오류를 고친다', () => {
  const records = [
    { id: 'seoul-alpha-01', point: [10, 12], baseY: 0, speciesCode: '은행나무' },
    { id: 'seoul-beta-01', point: [20, 12], baseY: 0, speciesCode: '소나무' },
    { id: 'seoul-gamma-01', point: [30, 12], baseY: 0, speciesCode: '왕벚나무' },
    { id: 'seoul-delta-01', point: [40, 12], baseY: 0, speciesCode: '단풍나무' },
    { id: 'seoul-epsilon-01', point: [50, 12], baseY: 0, speciesCode: '참나무' },
    { id: 'TRE0001', point: [60, 12], baseY: 0, speciesCode: 'TRE0001' },
  ];
  const plan = makePlan(.4, 200, 80, land.walk);
  const planted = plant(makeWorld(records), plan, .4);
  assert.equal(planted.length, records.length);

  for (const record of records) {
    const metrics = streetMetrics(record), assembly = treeAssembly(record), [row] = treeRows([record], [], () => 0);
    const drawn = planted.find(item => item.x === record.point[0]);
    assert.ok(drawn, record.id + ' 가로수가 심겼다');
    assert.equal(drawn.source, 'street');
    assert.equal(assembly.variant, metrics.variant);
    assert.equal(assembly.height, metrics.form.height);
    assert.equal(assembly.spread, metrics.spread);
    assert.equal(assembly.seed, metrics.seed);
    assert.equal(row.variant, metrics.variant);
    assert.equal(row.height, metrics.form.height);
    assert.equal(row.spread, metrics.spread);

    assert.equal(drawn.variant, metrics.variant);
    assert.equal(drawn.pine, metrics.variant === 0);
    assert.equal(drawn.height, metrics.form.height);
    assert.equal(drawn.spread, metrics.spread);
    assert.equal(drawn.size, metrics.spread * 2);
    assert.equal(drawn.seed, metrics.seed);
  }

  const ginkgo = planted.find(item => item.x === 10), pine = planted.find(item => item.x === 20);
  assert.equal(streetKind(records[1]), 0);
  assert.equal(pine.pine, true);
  assert.equal(ginkgo.variant, 4);
  assert.notEqual(ginkgo.seed, pine.seed);
  assert.notEqual(ginkgo.size, pine.size);
  assert.ok(crownWidths[3] > crownWidths[4]);
});

test('가로수, 건물 위·명소 모형 나무, 추정 숲을 구분하고 모형 나무와 추정 숲을 보존한다', () => {
  const metres = .8, plan = makePlan(metres, 80, 80, land.walk);
  for (let row = 0; row < plan.height; row++) for (let col = 0; col < 40; col++) plan.kinds[row * plan.width + col] = land.wood;
  const trees = [
    { id: 'hall 0', point: [48, 24], y: 15, tall: 8, pine: true },
    { id: 'st-pine-1', point: [48, 44], baseY: 0, speciesCode: '소나무' },
  ];
  const planted = plant(makeWorld(trees), plan, metres);
  const woods = planted.filter(item => item.source === 'wood');
  const models = planted.filter(item => item.source === 'model');
  const streets = planted.filter(item => item.source === 'street');

  assert.ok(woods.length > 0, '추정 숲 나무가 보존된다');
  assert.ok(woods.every(item => item.variant === undefined));
  assert.equal(models.length, 1);
  assert.equal(models[0].y, 15);
  assert.equal(models[0].size, 4);
  assert.equal(models[0].pine, true);
  assert.equal(models[0].variant, undefined);
  assert.equal(streets.length, 1);
  assert.equal(streets[0].variant, 0);
  assert.equal(streets[0].pine, true);
});

test('수종별 도트 실루엣이 구분되고 멀리서도 최소 판독 크기를 유지한다', () => {
  const close = [0, 1, 2, 3, 4, 5].map(variant => renderTree({
    x: 0, z: 0, y: 0, seed: 12345, variant, pine: variant === 0, hue: 1, size: 5.2, height: 7.2,
  }, .4));

  for (const shot of close) {
    assert.ok(shot.pixels.size > 0);
    for (const { ink, tone } of shot.pixels.values()) {
      assert.ok(Number.isInteger(ink) && ink >= 0);
      assert.ok(Number.isFinite(tone));
    }
  }
  assert.equal(new Set(close.map(shot => shot.mask)).size, 6, '여섯 수종의 도트 실루엣이 서로 다르다');
  assert.ok(close[3].spanX / close[3].spanY > close[4].spanX / close[4].spanY, '벚나무는 은행나무보다 넓고 낮다');

  for (const variant of [0, 1, 2, 3, 4, 5]) {
    const far = renderTree({
      x: 0, z: 0, y: 0, seed: 12345, variant, pine: variant === 0, hue: 1, size: 3.0, height: 5.0,
    }, 3.2);
    assert.ok(far.spanX >= 4, `수종 ${variant} 최소 판독 폭`);
    assert.ok(far.spanY >= 4, `수종 ${variant} 최소 판독 높이`);
  }
});

test('수관 내부 명암만 바뀌고 작은 수관과 그리기 호출은 그대로다', () => {
  const metres = .5, lift = rise / metres, center = 67, foot = 58, baseY = 2;
  const trunkInk = ink('#7e543c'), leafInks = [ink('#2c5a44'), ink('#356647')];
  const cases = [
    { width: 4, height: 4, stem: 2 },
    { width: 7, height: 7, stem: 3 },
    { width: 8, height: 6, stem: 3, measuredHeight: 3.5 },
    { width: 8, height: 8, stem: 4 },
    { width: 20, height: 20, stem: 9 },
  ];
  for (const { width, height, stem, measuredHeight } of cases) for (let seed = 0; seed < 8; seed++) {
    const shot = renderTree({ x: 1.5, z: -2, y: baseY, variant: 0, height: measuredHeight, size: width * metres, seed }, metres);
    const left = Math.round(center - width / 2), top = foot - height - stem;
    const sway = (seed & 1 ? 1 : -1) * .04;
    // 변경 전 소나무의 윤곽과 명암을 같은 자리에서 계산한다.
    const balls = [
      [.5, .22, .34, .20],
      [.48 + sway, .46, .45, .22],
      [.52 - sway, .68, .48, .22],
      [.5 + sway * 3, .34, .28, .18],
    ].map(([cx, cy, rx, ry]) => [cx * width, cy * height, rx * width, ry * height]);
    const expected = new Map();
    for (let y = 0; y < stem; y++) for (let x = 0; x < Math.max(1, width >> 3); x++) {
      expected.set((center + x) + ',' + (top + height + y), {
        at: baseY + (stem - y) / lift, ink: trunkInk, tone: 6 - x * 2,
      });
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let best = -9;
      for (const [cx, cy, rx, ry] of balls) {
        const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry;
        const off = dx * dx + dy * dy;
        if (off <= 1) best = Math.max(best, -dx * .52 - dy * .55 + Math.sqrt(1 - off) * .6 - (cy / height - .5) * .6);
      }
      if (best === -9) continue;
      const speckle = dot(x + seed * 13, y + width) > 190 ? 1 : dot(x, y + seed * 7) < 40 ? -1 : 0;
      expected.set((left + x) + ',' + (top + y), {
        at: baseY + (height + stem - y) / lift + 1,
        ink: leafInks[seed & 1],
        tone: Math.max(1, Math.min(12, Math.round(6 + best * 4.8 + speckle))),
      });
    }
    assert.equal(shot.putCalls, expected.size);
    assert.deepEqual([...shot.pixels.keys()], [...expected.keys()]);
    for (const [key, old] of expected) {
      const pixel = shot.pixels.get(key);
      assert.equal(pixel.at, old.at);
      assert.equal(pixel.ink, old.ink);
      if (width < 8 || height < 8 || old.ink === trunkInk) assert.equal(pixel.tone, old.tone);
      else assert.ok(Math.abs(pixel.tone - old.tone) <= 1 && pixel.tone >= 1 && pixel.tone <= 12);
    }
    if (seed === 0 && width === 8 && height === 8) {
      const key = (left + 3) + ',' + (top + 1);
      assert.equal(shot.pixels.get(key).tone - expected.get(key).tone, 1);
    }
    if (seed === 0 && width === 20) {
      const key = (left + 11) + ',' + (top + 5);
      assert.equal(shot.pixels.get(key).tone - expected.get(key).tone, -1);
    }
  }
});

test('가로수의 높이와 수관 폭이 그림자 높이와 범위에 반영된다', () => {
  const metres = .4;
  const cherry = { id: 'same-tree-id', point: [12, 12], baseY: 0, speciesCode: '벚나무' };
  const ginkgo = { id: 'same-tree-id', point: [12, 12], baseY: 0, speciesCode: '은행나무' };
  const cherryPlan = makePlan(metres, 60, 60, land.walk), ginkgoPlan = makePlan(metres, 60, 60, land.walk);
  const [cherryTree] = plant(makeWorld([cherry]), cherryPlan, metres);
  const [ginkgoTree] = plant(makeWorld([ginkgo]), ginkgoPlan, metres);

  const covered = tops => [...tops].filter(value => value > -900).length;
  assert.ok(covered(cherryPlan.tops) > covered(ginkgoPlan.tops), '수관이 넓은 벚나무의 그림자 범위가 더 넓다');
  assert.ok(Math.abs(Math.max(...cherryPlan.tops) - cherryTree.height) < 1e-4);
  assert.ok(Math.abs(Math.max(...ginkgoPlan.tops) - ginkgoTree.height) < 1e-4);

  const shade = castShade(cherryPlan, metres, .92);
  const col = Math.floor(12 / metres), row = Math.floor(12 / metres);
  assert.ok(shade[(row + 4) * cherryPlan.width + col + 4] > .6, '우하단에 가로수 그림자가 떨어진다');
});

test('멀리서 가로수 폭이 부풀지 않고 도로를 가리지 않는다', () => {
  const southTree = { id: 'south-road-tree', point: [40, 51], baseY: 0, speciesCode: '은행나무' };
  const northTree = { id: 'north-road-tree', point: [40, 32], baseY: 0, speciesCode: '은행나무' };
  const paintRoad = (plan, metres) => {
    for (let row = 0; row < plan.height; row++) {
      const z = (row + .5) * metres;
      if (z >= 40 && z < 48) plan.kinds.fill(land.road, row * plan.width, (row + 1) * plan.width);
    }
  };

  const nearPlan = makePlan(.4, 200, 200, land.walk);
  paintRoad(nearPlan, .4);
  const nearTrees = plant(makeWorld([southTree, northTree]), nearPlan, .4);
  assert.equal(nearTrees.length, 2);

  const farPlan = makePlan(3.2, 30, 30, land.walk);
  paintRoad(farPlan, 3.2);
  const farTrees = plant(makeWorld([southTree, northTree]), farPlan, 3.2);
  assert.equal(farTrees.length, 1, '멀리서 도로를 가리는 남쪽 가로수는 건너뛴다');
  assert.equal(farTrees[0].z, 32);
  assert.equal(farTrees[0].size, streetMetrics(northTree).spread * 2);
  assert.ok(farTrees[0].size < 4 * 3.2, '멀리서 가로수 폭을 4*metres로 부풀리지 않는다');
});

test('짧은 id와 음수 시드에서도 정상 동작한다', () => {
  const records = [
    { id: '', point: [10, 10], baseY: 0, speciesCode: '소나무' },
    { id: 'a', point: [20, 10], baseY: 0, speciesCode: '은행나무' },
    { id: '1', point: [30, 10], y: 5, tall: 6, pine: false },
  ];
  const plan = makePlan(.4, 120, 60, land.walk);
  const planted = plant(makeWorld(records), plan, .4);
  assert.equal(planted.length, 3);
  for (const tree of planted) {
    assert.ok(Number.isInteger(tree.seed) && tree.seed >= 0);
    assert.ok(Number.isFinite(tree.size) && tree.size > 0);
    assert.ok(Number.isInteger(tree.hue) && tree.hue >= 0);
  }

  for (const sample of [
    { x: 0, z: 0, y: 0, seed: -1, variant: 0, pine: true, hue: -3, size: 5, height: 7 },
    { x: 0, z: 0, y: 0, seed: -777, variant: 4, pine: false, hue: -2, size: 4.5, height: 6.5 },
    { x: 0, z: 0, y: 0, seed: -9, pine: true, hue: -1, size: 5 },
    { x: 0, z: 0, y: 0, seed: -9, pine: false, hue: -5, size: 5 },
  ]) {
    const shot = renderTree(sample, .4);
    assert.ok(shot.pixels.size > 0);
    for (const { ink, tone } of shot.pixels.values()) {
      assert.ok(Number.isInteger(ink) && ink >= 0);
      assert.ok(Number.isFinite(tone));
    }
  }
});

test('2D 나무 모듈과 공용 가로수 모듈은 3D 모듈을 직접 불러오지 않는다', async () => {
  for (const rel of ['./mapped/street-tree.js', './pixel-real/plan.js', './pixel-real/tree.js']) {
    const source = await readFile(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /world-real|['"]three['"]/, rel + ' 에 3D 모듈 import 없음');
  }
});

test('도시를 바꿔도 숲과 마당 소품의 위치와 종류, 크기, 색이 같다', () => {
  const index = { grid: { west: 100, north: 100, size: 960 }, tiles: {}, regions: { songpa: [258, 160], namhansanseong: [2371, -903] } };
  function scene(region) {
    const frame = tileFrame(index, region), [x0, z0] = frame.shift('songpa');
    const world = cityWorld(index, frame, new Map());
    world.cover = (x, z) => x - x0 + (z - z0) * .25 < 94 ? land.wood : land.yard;
    world.settled = () => 0;
    const plan = layPlan(world, 1, { x0, z0, width: 125, height: 80 });
    const yard = makePlan(.5, 250, 160, land.yard, { x0: x0 * 2, z0: z0 * 2 });
    for (let row = 0; row < yard.height; row += 10) yard.tops.fill(5, row * yard.width, (row + 5) * yard.width);
    const local = ({ x, z, ...item }) => ({
      ...item, x: Math.round((x - x0) * 1000), z: Math.round((z - z0) * 1000),
    });
    return { cover: plan.kinds, trees: plant(world, plan, 1).map(local), pots: strew(yard, .5, world.placementOrigin).map(local) };
  }
  const first = scene('songpa');
  assert.ok(first.trees.length > 100 && first.pots.length > 10);
  assert.deepEqual(scene('namhansanseong'), first);
});
