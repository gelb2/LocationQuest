// 정본: [2D와 3D 동시 개발](../../design/GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildings, results, streets } from '../../verification/map2d/compare.mjs';

const ring = [[0, 0], [8, 1], [7, 8], [0, 0]], hole = [[4, 2], [6, 2], [6, 3], [4, 2]];
const house = { id: 'a', point: [4, 3], ring, holes: [hole], heightM: 8, baseY: 22, roof: 'pitched' };

test('2D 건물의 중심이 같아도 안뜰·회전·용마루·바닥·중복·누락은 각각 잡는다', () => {
  const out = results();
  const check = rows => buildings([house], rows, [0, 0], out, '4_7', 'draw');
  check([{ ...house, point: [4.0001, 3] }]);
  assert.deepEqual(out.errors, {});
  for (const change of [{ holes: [] }, { ring: ring.map(([x, z]) => [z, -x]) }, { followRidge: true }, { baseY: 21 }, { point: [4.002, 3] }]) check([{ ...house, ...change }]);
  check([house, house]);
  check([]);
  assert.deepEqual(out.errors, { 'draw.outline': 2, 'draw.followRidge': 1, 'draw.baseY': 1, 'draw.point': 1, 'draw.extra': 1, 'draw.missing': 1 });
});

test('도로 수가 같아도 끝점·폭·통행 종류와 실제로 그릴 면이 달라지면 실패한다', () => {
  const road = { id: 'way', source: 'osm', role: 'footway', widthM: 3, centerlines: [[[0, 0], [7, 8]]], ring, holes: [] };
  const data = { mobility: { roads: [road], bridges: [], bikePaths: [] }, street: { roadSurfaces: [], humps: [], crosswalks: [] } };
  const world = { plan: () => [{ kind: 'trail', ring }], middles: () => [], decks: () => [] };
  const out = results(), flat = { data: structuredClone(data), world, shift: [0, 0] };
  streets(data, flat, out, '4_7');
  assert.deepEqual(out.errors, {});
  for (const change of [{ widthM: 4 }, { centerlines: [[[0, 0], [7, 9]]] }, { role: 'cycleway' }]) {
    flat.data.mobility.roads = [{ ...road, ...change }];
    streets(data, flat, out, '4_7');
  }
  flat.data = data;
  world.plan = () => [];
  streets(data, flat, out, '4_7');
  assert.deepEqual(out.errors, { roads: 3, 'draw.trail': 1 });
});
