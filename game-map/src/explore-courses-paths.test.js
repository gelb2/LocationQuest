// 정본: [서울 관광코스](../../QUEST-COURSE-CANON.md#서울-관광코스)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import saved from './explore/courses/courses.json' with { type: 'json' };
import { frame, gridAround, makeCourse, sources } from '../tools/courses/build.mjs';
import { linksFile, linksOf, linksText } from '../tools/courses/links.mjs';
import { sceneOf } from '../tools/courses/scenes.mjs';
import { containsPoint } from './mapped/polygon-coverage.js';
import { cell, cost, paintGrid } from '../tools/courses/grid.mjs';
import { cheapest, mainStreets, nearestWalk, smooth } from '../tools/courses/walk.mjs';

const edge = (ring, [x, z]) => Math.min(...ring.slice(1).map(([bx, bz], i) => {
  const [ax, az] = ring[i], [dx, dz] = [bx - ax, bz - az], t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}));

/** 점이 2m 넘게 들어간 건물이나 물. */
function inside([x, z]) {
  for (const { id } of frame.around(x, z, 60)) {
    const [mx, mz] = frame.middle(id), here = [x - mx, z - mz], { structures, surface } = sceneOf(id);
    for (const item of [...structures.buildings, ...surface.water]) if (containsPoint(item, here) && edge(item.ring, here) > 2) return item.name ?? item.id;
  }
}

const beside = (grid, [x, z]) => [-cell, 0, cell].some(dx => [-cell, 0, cell].some(dz => { const value = grid.at(x + dx, z + dz); return value > 0 && value <= cost.surface; }));

/** `line` 이 건물과 물을 지나지 않고, 길 밖과 차도를 20m 넘게 지나지 않는다. */
function walked(grid, line, name) {
  let off = 0, road = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), parts = Math.max(1, Math.ceil(length));
    for (let part = 0; part < parts; part++) {
      const spot = [0, 1].map(axis => a[axis] + (b[axis] - a[axis]) * (part + .5) / parts), passed = grid.at(...spot);
      // 산책로는 한 칸 너비로 칠하므로 옆 칸이 길이면 길 위로 본다.
      if (passed === cost.off && !beside(grid, spot)) off += length / parts;
      if (passed === cost.road) road += length / parts;
      if (!passed || passed === cost.off) assert.equal(inside(spot), undefined, name);
    }
  }
  assert.ok(off <= 20 && road <= 20, `${name} 길 밖 ${off.toFixed()}m, 차도 ${road.toFixed()}m`);
}

for (const source of sources) test(`${source.title}: 저장된 목록과 같고, 장소와 걷는 길이 건물·물·차도 위에 있지 않다`, () => {
  const { course, grid } = makeCourse(source), point = ([lat, lon]) => frame.point(lon, lat);
  assert.deepEqual(course, saved.find(({ id }) => id === source.id));
  let before;
  for (const { name, at, path = [] } of course.stops) {
    const here = point(at), value = grid.at(...here);
    assert.ok(value > 0 && value <= cost.surface, `${name} 자리의 값 ${value}`);
    assert.equal(inside(here), undefined, name);
    walked(grid, [...before ? [before] : [], ...path.map(point), here], name);
    before = here;
  }
});

test('운영 화면에서 순서를 바꿀 때 쓰는 모든 두 장소 사이의 길도 건물·물·차도 위에 있지 않다', () => {
  const rows = sources.map(source => {
    const { row, grid } = linksOf(source), at = row.stops.map(({ at: [lat, lon] }) => frame.point(lon, lat)), count = at.length;
    assert.equal(Object.keys(row.links).length, count * (count - 1) / 2);
    for (const [key, { path }] of Object.entries(row.links)) {
      const [from, to] = key.split('-').map(Number);
      walked(grid, [at[from], ...path.map(([lat, lon]) => frame.point(lon, lat)), at[to]], `${row.stops[from].name}↔${row.stops[to].name}`);
    }
    return row;
  });
  assert.equal(readFileSync(linksFile, 'utf8'), linksText(rows), 'node game-map/tools/courses/links.mjs 를 다시 돌린다');
});

test('길 찾기는 보도로 돌아가고, 막힌 곳은 이어지지 않는다고 답한다', () => {
  const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
  const scene = (buildings, ring) => ({ mobility: { roads: [] }, structures: { buildings }, surface: { water: [] }, street: { roadSurfaces: [{ role: 'sidewalk', ring, holes: [] }], crosswalks: [], footbridges: [] } });
  const grid = paintGrid([{ middle: [0, 0], scene: scene([{ ring: box(18, 0, 22, 30), holes: [] }], box(0, 30, 40, 38)) }], [0, 0, 40, 40]);
  const line = smooth(grid, cheapest(grid, [3, 35], [37, 35]));
  assert.ok(line.every(([, z]) => z > 30));
  assert.ok(cheapest(grid, [3, 5], [37, 5]).some(([, z]) => z > 30));
  const joined = mainStreets(grid), found = nearestWalk(grid, [3, 5], joined);
  assert.ok(found.gap > 20 && found.gap < 30 && cell === 2);
  const shut = paintGrid([{ middle: [0, 0], scene: scene([{ ring: box(16, -10, 24, 60), holes: [] }], box(0, 30, 10, 38)) }], [0, 0, 40, 40]);
  assert.equal(cheapest(shut, [3, 5], [37, 5]), undefined);
});
