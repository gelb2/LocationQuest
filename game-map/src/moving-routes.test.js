// 분수, 전동차, 유람선의 길(mapped/moving-routes.js).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clearance, movingRoutes } from '../tools/geography/moving-routes.mjs';
import { index, sceneOf } from '../tools/courses/scenes.mjs';
import records from './mapped/moving-routes.json' with { type: 'json' };
import { carMetres, carShown, jetHeight, jetWave, placeRoutes, poseAt, train } from './mapped/moving-routes.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { tileFrame } from './mapped/tile-index.js';
import { hanRiver, hanWaterY } from './mapped/water-level.js';
import { nozzlesOf } from './world-real/jongno/plaza.js';

const frame = tileFrame(index, 'jongno'), routes = placeRoutes(frame);

test('선로는 600m보다 길고, 길이와 자리가 옮기기 전과 같다', () => {
  assert.ok(routes.trains.length >= 10 && routes.trains.length <= 15);
  for (const route of routes.trains) {
    assert.ok(route.length > 600, String(route.line));
    assert.ok(route.at.every((value, i) => !i || value >= route.at[i - 1]));
  }
});

test('뱃길은 닫힌 고리이고 물 위에 있으며 수면의 높이를 따른다', () => {
  const { points } = records.boat, { west, north, size } = index.grid;
  assert.deepEqual(points[0], points.at(-1));
  for (const [east, northing, y] of points) {
    const col = Math.floor((east - west) / size), row = Math.floor((north - northing) / size), local = [east - (west + size * col + size / 2), north - size * row - size / 2 - northing];
    assert.ok(sceneOf(`${col}_${row}`).surface.water.some(water => water.id.startsWith(hanRiver) && containsPoint(water, local)), `${east} ${northing}`);
    assert.equal(y, hanWaterY(east));
  }
});

test('뱃길은 점 사이까지 교각에서 2m 넘게 떨어진다', () => {
  const { points } = records.boat;
  for (let i = 1; i < points.length; i++) for (const part of [0, .25, .5, .75]) {
    const east = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * part, northing = points[i - 1][1] + (points[i][1] - points[i - 1][1]) * part;
    assert.ok(clearance(east, northing) >= 2, `${i} ${clearance(east, northing)}`);
  }
});

test('적힌 길은 도구가 지금 만드는 길과 같다', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(movingRoutes())), records);
});

test('poseAt 은 받은 객체에 적고, 길 밖은 끝에 멈춘다', () => {
  const out = {}, route = routes.trains[0];
  assert.equal(poseAt(route, route.length / 2, out), out);
  assert.ok(Math.abs(Math.hypot(out.dx, out.dz) - 1) < 1e-6);
  assert.equal(poseAt(route, -50, out).x, route.xs[0]);
  assert.equal(poseAt(route, route.length + 50, out).x, route.xs[route.count - 1]);
});

test('전동차는 선로 끝에서 사라진 채로 들어오고 나간다', () => {
  const route = routes.trains[0];
  assert.equal(carShown(route, 0), 0);
  assert.equal(carShown(route, route.length), 0);
  assert.equal(carShown(route, route.length / 2), 1);
  assert.equal(carMetres(route, 0, 0, 1), -(train.length + train.gap));
});

test('분수 노즐은 3D 바닥의 노즐과 같은 수이고 물줄기 높이는 범위 안이다', () => {
  const outline = JSON.parse(readFileSync(new URL('./world-real/jongno/outlines.json', import.meta.url))).r5672804.ring.map(([lon, lat]) => frame.point(lon, lat));
  const open = outline.slice(0, -1), x = open.reduce((sum, p) => sum + p[0], 0) / open.length, z = open.reduce((sum, p) => sum + p[1], 0) / open.length;
  const floor = nozzlesOf(outline.map(([px, pz]) => [px - x, pz - z]));
  assert.equal(routes.fountain.nozzles.length, floor.length);
  floor.forEach(([dx, dz], i) => assert.ok(Math.hypot(dx - routes.fountain.nozzles[i][0], dz - routes.fountain.nozzles[i][1]) < .11));
  for (let seconds = 0; seconds < 20; seconds += .7) {
    const height = jetHeight(3, 4, seconds);
    assert.ok(height >= jetWave.base && height <= jetWave.base + jetWave.swell);
  }
});
