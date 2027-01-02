// 정본: [고가 선로](../../design/TERRAIN-DATA-CANON.md#고가-선로)
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { sceneOf } from '../tools/battle-starts.mjs';
import { isLasting } from './battle/strip-shape.js';
import { areaIndex } from './mapped/area-index.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { sleepers } from './mapped/rail-lines.js';
import { roadIsFootpath } from './mapped/road-roles.js';
import { railDeckAt, sections } from './mapped/viaducts.js';
import { drain } from './world-real/steps.js';
import { mastFeet, railBedSteps, railPlan, railSteps } from './world-real/street-rails.js';
import { tileGrounds } from './world-real/tile-grounds.js';
import { viaductSteps } from './world-real/viaducts.js';

const folder = new URL('./world-real/rail-decks/', import.meta.url), files = existsSync(folder) ? readdirSync(folder).map(name => JSON.parse(readFileSync(new URL(name, folder)))) : [];

test('고가 선로의 상판은 전철의 경사 한도 3.5%를 지키고 도로 고가의 번호와 겹치지 않는다', () => {
  assert.ok(files.length > 60);
  for (const { tile, strips } of files) {
    const road = new URL(`./world-real/viaducts/${tile}.json`, import.meta.url), taken = new Set(existsSync(road) ? JSON.parse(readFileSync(road)).strips.map(({ id }) => String(id)) : []);
    for (const strip of strips) {
      assert.ok(strip.rail && !taken.has(strip.id));
      const rows = sections(strip).map(({ l, r, y }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, y]);
      for (let i = 1; i < rows.length; i++) assert.ok(Math.abs(rows[i][2] - rows[i - 1][2]) <= Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]) * .035 + .06, `${tile} ${strip.id}`);
    }
  }
});

/** 조각의 역과 차도. 차도 가운데 선이 승강장·지붕 밑을 지나는 자리마다 비는 높이를 잰다. */
function underStation(id) {
  const data = sceneOf(id), { terrainAt, roadAt } = tileGrounds(data), plan = railPlan(data, terrainAt), clear = [];
  for (const road of data.mobility.roads) if (!roadIsFootpath(road) && road.widthM >= 5) for (const line of road.centerlines ?? []) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 4));
    for (let k = 0; k < n; k++) { const at = [ax + dx * k / n, az + dz * k / n]; for (const halt of plan.halts) if (containsPoint(halt, at)) clear.push(halt.base - roadAt(...at)); }
  }
  return { data, plan, clear };
}

test('2호선 고가역의 승강장은 상판에 얹히고 밑의 차도는 비어 있다', () => {
  // 고치기 전에는 건대입구역 승강장이 아차산로 609m를 땅 높이에서 덮었다.
  for (const [id, low, high] of [['-5_2', 22, 25], ['-6_1', 22, 26], ['-7_1', 25, 29]]) {
    const { data, plan, clear } = underStation(id), raised = railDeckAt(data.viaducts), above = plan.halts.filter(({ id: own, over }) => over && own.startsWith('halt'));
    assert.ok(clear.length > 20, `${id} ${clear.length}`);
    assert.ok(Math.min(...clear) > 4.5, `${id} ${Math.min(...clear)}`);
    assert.ok(above.length > 10);
    for (const halt of above) assert.ok(halt.base > low && halt.base < high, `${id} ${halt.base}`);
    // 역의 선로도 상판 위에 놓인다.
    const on = plan.rails.pieces.filter(({ x, z }) => raised(x, z) !== undefined && above.some(halt => Math.hypot(halt.x - x, halt.z - z) < 12));
    assert.ok(on.length > 100 && on.every(({ x, z }) => plan.level(x, z) > low));
    // 고가 밑의 역사는 상판 밑면보다 낮다.
    for (const item of data.structures.buildings.filter(({ underDeck }) => underDeck)) assert.ok(item.baseY + item.heightM < high - 1.8);
  }
});

test('고가 선로가 있는 모든 조각에서 승강장과 지붕의 토막은 나란한 선로의 높이를 따르고 이웃 토막과 턱이 지지 않는다', () => {
  // 승강장 바닥은 선로면보다 1.27m 높다. 평평한 땅 승강장은 선로의 비탈만큼 2.3m까지 어긋난다.
  // 고치기 전에는 신내역이 옆 상판과 5.8~7.9m 어긋나고, 한양대역의 끝 토막이 4.5m 턱이 졌다.
  const heights = new Map(); let seen = 0;
  for (const { tile } of files) {
    const data = sceneOf(tile), { terrainAt } = tileGrounds(data), plan = railPlan(data, terrainAt);
    for (const { row, slabs, floor, long } of [...plan.platforms, ...plan.roofs]) {
      let last;
      for (const { point: [x, z] } of slabs) {
        const y = floor(x, z), name = `${tile} ${row.attrs?.NAME ?? row.id} ${x.toFixed(0)},${z.toFixed(0)}`;
        let off = Infinity;
        for (const piece of plan.rails.pieces) if (Math.hypot(piece.x - x, piece.z - z) < 8 && Math.abs(piece.dir[0] * long[0] + piece.dir[1] * long[1]) > .9) off = Math.min(off, Math.abs(y - 1.27 - plan.level(piece.x, piece.z)));
        if (off < Infinity) { seen++; assert.ok(off < 2.5, `${name} 선로와 ${off.toFixed(1)}m`); }
        if (last !== undefined) assert.ok(Math.abs(y - last) < 1, `${name} 이웃 토막과 ${(y - last).toFixed(1)}m`);
        last = y;
        heights.set(row.attrs?.NAME, [...heights.get(row.attrs?.NAME) ?? [], y]);
      }
    }
  }
  assert.ok(seen > 2000, String(seen));
  // 신내역의 두 승강장은 같은 고가 선로를 사이에 둔다. 한쪽 밑으로 땅 선로가 비스듬히 지나간다.
  assert.ok(heights.get('신내역').every(y => y > 43 && y < 50), String(heights.get('신내역').map(y => y.toFixed(1))));
});

test('땅 위의 역은 땅에 그대로 있고 차도를 덮는 토막만 뺀다', () => {
  const { plan, clear } = underStation('-21_5');
  assert.ok(plan.halts.length > 20);
  assert.ok(plan.halts.filter(({ id }) => id.startsWith('halt')).every(({ over }) => !over));
  assert.ok(clear.every(metres => metres > 4), String(Math.min(...clear)));
});

test('고가 선로의 교각은 차도에 서지 않는다', () => {
  // 차도를 비킬 자리가 없으면 양옆에 기둥 둘을 세운다. 고치기 전에는 교각 1,024줄 가운데 186줄이 차도에 섰다.
  let total = 0, inside = 0;
  for (const { tile, piers } of files) {
    const roads = areaIndex(sceneOf(tile).mobility.roads.filter(road => !roadIsFootpath(road)));
    for (const [x, z, , turn, wide, , single, gate] of piers) {
      const half = gate ? gate / 100 : wide > 2400 && !single ? wide * .0024 : 0, angle = turn * Math.PI / 180;
      total++;
      if ((half ? [-half, half] : [0]).some(u => roads(x / 100 + Math.cos(angle) * u, z / 100 + Math.sin(angle) * u))) inside++;
    }
  }
  assert.ok(total > 800);
  assert.ok(inside <= 10, String(inside));
});

test('고가 선로의 그림은 조각마다 늘어나는 삼각형이 1만 개를 넘지 않는다', () => {
  const plain = new MeshBasicMaterial(), mats = { bridge: plain, span: plain, spanMetal: plain, deck: plain, laneWhite: plain, laneYellow: plain, darkMetal: plain };
  const cost = data => {
    const { terrainAt } = tileGrounds(data), group = new Group();
    drain(railSteps(group, drain(railBedSteps(group, data, { ground: terrainAt, detail: null }))));
    drain(viaductSteps(group, data, terrainAt, mats));
    // 고가 선로가 있는 조각은 64m 칸으로 나눠 시야 밖을 보내지 않는다.
    for (const name of ['Rail bed', 'Viaduct concrete']) assert.ok(group.children.find(mesh => mesh.name === name).geometry.userData.spans.count > 1);
    return group.children.reduce((sum, { geometry, count = 1, isLine }) => sum + (isLine ? 0 : (geometry.index?.count ?? geometry.attributes.position.count) / 3 * count), 0);
  };
  // 침목과 난간을 하나하나 세웠을 때 -19_-11은 50,190개, 건대입구(-5_2)는 51,705개였다. 고가 선로가 없을 때는 374개와 18,946개다.
  assert.ok(cost(sceneOf('-19_-11')) < 10374);
  assert.ok(cost(sceneOf('-5_2')) < 30000);
});

test('땅 위의 선로만 있는 조각도 승강장과 방음벽을 칸으로 나눈다', () => {
  // 통째로 두던 때는 1,200m 위에서 볼 때도 조각의 승강장 그림자를 모두 드리웠다.
  const data = sceneOf('-7_-3'), { terrainAt } = tileGrounds(data), group = new Group();
  drain(railBedSteps(group, data, { ground: terrainAt, detail: null }));
  const names = group.children.map(({ name }) => name), { spans } = group.children[names.indexOf('Rail works')].geometry.userData;
  assert.ok(!names.includes('Rail fittings'));
  assert.ok(spans.count > 1);
});

test('당산역의 상판은 표고점이 없어도 전차가 지나갈 높이에 있고 당산철교로 이어진다', () => {
  const { strips } = files.find(({ tile }) => tile === '-20_2'), high = strips.flatMap(sections).map(({ y }) => y);
  assert.ok(Math.min(...high) > 27, String(Math.min(...high)));
  // 강 위의 상판은 다른 한강 다리처럼 부서지지 않는다.
  const river = files.flatMap(({ strips: list }) => list).filter(isLasting);
  assert.ok(river.length >= 2, String(river.length));
});

test('선로는 한 걸음에 조금씩 세우고, 걸음 수가 달라도 같은 자리에 놓는다', () => {
  // 침목을 한 번에 셈하면 이 조각에서 레일을 88,997번 찾느라 한 걸음이 125ms였다.
  const data = sceneOf('-21_-3'), { terrainAt } = tileGrounds(data), plan = railPlan(data, terrainAt);
  let asked = 0, most = 0, steps = 0;
  const rails = { ...plan.rails, near: (x, z) => { asked++; return plan.rails.near(x, z); } }, work = railBedSteps(new Group(), data, { ground: terrainAt, detail: null, plan: { ...plan, rails } });
  let tally;
  for (;;) { asked = 0; const { done, value } = work.next(); most = Math.max(most, asked); steps++; if (done) { tally = value; break; } }
  assert.ok(steps > 1000 && most < 4000, `${steps}걸음, 한 걸음에 레일 찾기 ${most}번`);
  assert.deepEqual(tally.sleepers, sleepers(plan.rails));
});

test('선로는 상판의 높이를 이어 따르고, 상판이 실제로 끝나는 자리에서만 땅과 만난다', () => {
  // 조각 가장자리 20m의 상판은 이웃 조각의 목록에만 있어, 고치기 전에는 선로가 11.8m 아래 땅과 물로 떨어졌다. 상판 폭 밖으로 벗어난 선로와 고가 밑을 가로지르는 선로도 상판과 땅을 오르내렸다.
  // 고치기 전에는 53조각의 454곳이었다. 남은 자리는 상판이 끝나는 곳이고, 한 조각에서 한 선로에 두 곳을 넘지 않는다.
  let rails = 0, breaks = 0;
  for (const { tile } of files) {
    const data = sceneOf(tile), plan = railPlan(data, tileGrounds(data).terrainAt), many = new Map();
    let last;
    for (const piece of plan.rails.pieces) {
      const { x, z, id, under } = piece, y = plan.level(x, z, under), up = !under && plan.raised(x, z) !== undefined;
      if (Math.max(Math.abs(x), Math.abs(z)) > 480) { last = undefined; continue; }
      if (last?.id === id && last.up !== up && Math.hypot(x - last.x, z - last.z) < 6 && Math.abs(y - last.y) > 1.5) many.set(id, (many.get(id) ?? 0) + 1);
      last = { x, z, id, y, up };
    }
    for (const count of many.values()) { rails++; breaks += count; assert.ok(count <= 2, `${tile} ${count}`); }
  }
  assert.ok(rails <= 40 && breaks <= 45, `${rails} ${breaks}`);
});

test('조각 가장자리의 상판은 이웃 조각과 높이가 같다', () => {
  const known = new Map(files.map(file => [file.tile, railDeckAt({ strips: file.strips, beyond: file.beyond })]));
  let met = 0;
  for (const file of files) for (const strip of file.beyond ?? []) {
    const [tx, tz] = file.tile.split('_').map(Number);
    for (const { l, r, y } of sections(strip)) {
      const x = (l[0] + r[0]) / 2, z = (l[1] + r[1]) / 2;
      if (Math.max(Math.abs(x), Math.abs(z)) > 480) continue;
      const own = known.get(file.tile)(x, z);
      assert.ok(Math.abs(own - y) < .35, `${file.tile} ${x} ${z} ${own} ${y}`);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const next = known.get(`${tx + dx}_${tz + dz}`)?.(x - dx * 960, z - dz * 960); if (next !== undefined) { met++; assert.ok(Math.abs(next - own) < .35, `${file.tile} ${next} ${own}`); } }
    }
  }
  assert.ok(met > 40, `${met}`);
});

test('고가 위의 전주는 상판에 서거나 상판 끝에서 받침대로 이어진다', () => {
  let feet = 0, held = 0;
  for (const tile of ['-21_7', '-20_6', '-6_1', '-5_2']) {
    const data = sceneOf(tile), { rails, raised } = railPlan(data, tileGrounds(data).terrainAt);
    for (const [at, tie] of sleepers(rails).entries()) {
      if (at % 60 || !tie.electric || tie.under || raised(tie.x, tie.z) === undefined) continue;
      const made = mastFeet(tie, [-tie.dir[1], tie.dir[0]], rails, raised), out = made.feet.filter(foot => raised(...foot) === undefined);
      feet += 2; held += out.length;
      assert.equal(out.length, made.arms.length, `${tile} ${tie.x} ${tie.z}`);
      for (const [from, to] of made.arms) assert.ok(Math.hypot(from[0] - to[0], from[1] - to[1]) < 2.3, `${tile} ${tie.x} ${tie.z}`);
    }
  }
  assert.ok(feet > 200 && held < feet / 5, `${feet} ${held}`);
});

test('고가 밑의 물과 땅에는 상판 위 선로의 자갈을 깔지 않는다', () => {
  for (const tile of ['-21_7', '-5_2']) {
    const data = sceneOf(tile), { terrainAt } = tileGrounds(data), plan = railPlan(data, terrainAt), group = new Group();
    assert.ok(plan.rails.pieces.every(piece => !piece.under && plan.raised(piece.x, piece.z) !== undefined), tile);
    drain(railBedSteps(group, data, { ground: terrainAt, detail: { map: {}, normalMap: {} }, plan }));
    const position = group.getObjectByName('Rail bed').geometry.getAttribute('position');
    for (let at = 0; at < position.count; at++) {
      const [x, y, z] = [position.getX(at), position.getY(at), position.getZ(at)], deck = plan.raised(x, z);
      assert.ok(deck === undefined ? y - terrainAt(x, z) > 3 : Math.abs(y - deck) < 1, `${tile} ${x} ${y} ${z}`);
    }
  }
});

test('선로가 이어지는 상판의 끝은 땅이나 다음 선로와 1.5m 넘게 어긋나지 않는다', () => {
  // 고치기 전에는 끝 4m 앞의 선로와 어긋나는 곳이 다섯이었고, 지축(-19_-10)·별내(-2_-7)·성수지선(-6_0)의 세 곳은 4.6·3.8·6.4m 아래가 땅이었다.
  // 남은 두 곳은 끝 너머의 선로를 강 위의 다른 구조물이 받치는 자리(-2_2, -2_3)다. 선로를 찾지 못한 끝은 여기서 세지 않는다.
  const steps = [];
  for (const { tile, strips } of files) {
    if (!strips.length) continue;
    const data = sceneOf(tile), plan = railPlan(data, tileGrounds(data).terrainAt), raised = railDeckAt(data.viaducts);
    for (const strip of strips) {
      const rows = sections(strip).map(({ l, r, y }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, y]);
      for (const [end, before] of [[rows[0], rows[1]], [rows.at(-1), rows.at(-2)]]) {
        const long = Math.hypot(end[0] - before[0], end[1] - before[1]) || 1, dir = [(end[0] - before[0]) / long, (end[1] - before[1]) / long], at = [end[0] + dir[0] * 4, end[1] + dir[1] * 4];
        if (Math.max(Math.abs(at[0]), Math.abs(at[1])) > 480 || raised(...at) !== undefined) continue;
        let next, near = 9;
        for (const piece of plan.rails.pieces) { const far = Math.hypot(piece.x - at[0], piece.z - at[1]); if (far < near && Math.abs(piece.dir[0] * dir[0] + piece.dir[1] * dir[1]) > .9) [near, next] = [far, piece]; }
        if (next && Math.abs(end[2] - plan.level(next.x, next.z, next.under)) > 1.5) steps.push(`${tile} ${strip.id}`);
      }
    }
  }
  assert.deepEqual(steps.sort(), ['-2_2 rail/39/503', '-2_3 rail/59/0']);
});
