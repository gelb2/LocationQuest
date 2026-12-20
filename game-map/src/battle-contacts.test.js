import assert from 'node:assert/strict';
import test from 'node:test';
import { contactColor, edgeMarkers, edgePoint, mapContactPoint, traceContact } from './battle/contacts.js';

test('화면과 지도 밖의 점을 같은 방위의 테두리에 붙인다', () => {
  const point = {};
  assert.deepEqual(edgePoint(point, 50, 50, 60, 62, 100, 100, 10), { x: 60, y: 62, edge: -1 });
  assert.deepEqual(edgePoint(point, 50, 50, 130, 70, 100, 100, 10), { x: 90, y: 60, edge: 1 });
  assert.deepEqual(edgePoint(point, 50, 50, -30, 30, 100, 100, 10), { x: 10, y: 40, edge: 3 });
  assert.deepEqual(edgePoint(point, 50, 50, 70, -30, 100, 100, 10), { x: 60, y: 10, edge: 0 });
  assert.deepEqual(edgePoint(point, 50, 50, 30, 130, 100, 100, 10), { x: 40, y: 90, edge: 2 });
  assert.deepEqual(mapContactPoint(point, 50, 50, 99, 55, 100, 100, 10), { x: 99, y: 55, edge: -1 });
  assert.equal(mapContactPoint(point, 50, 50, 101, 55, 100, 100, 10).edge, 1);
});

test('가까운 순서로 한 변에 여섯까지 놓고 12px 간격과 HUD 자리를 지킨다', () => {
  const arrows = edgeMarkers(), drawn = [], avoid = new Float64Array([97, 39, 105, 53]);
  for (let i = 9; i > 0; i--) arrows.add({ edge: 1, y: 50, distance: i }, 6);
  arrows.add({ edge: 0, x: 36, distance: 20 }, 6);
  arrows.add({ edge: 2, x: 36, distance: 20 }, 6);
  arrows.add({ edge: 3, y: 50, distance: 20 }, 6);
  arrows.place(112, 136, 12, avoid, 4, ({ edge, distance }, x, y) => drawn.push({ edge, distance, x, y }));
  const right = drawn.filter(mark => mark.edge === 1);
  assert.deepEqual(right.map(mark => mark.distance), [1, 2, 3, 4, 5, 6]);
  assert.equal(drawn.length, 9);
  assert.ok(right.every(({ y }) => y < 39 || y > 53));
  const ordered = right.map(({ y }) => y).sort((a, b) => a - b);
  assert.ok(ordered.slice(1).every((y, i) => y - ordered[i] >= 12));

  arrows.reset();
  for (let i = 1; i <= 6; i++) arrows.add({ edge: 1, y: 50, distance: i }, 5);
  drawn.length = 0;
  arrows.place(112, 136, 12, avoid, 4, row => drawn.push(row.distance));
  assert.deepEqual(drawn, [1, 2, 3, 4, 5]);
});

test('공중과 지상 색을 구별하고 네 모양을 적의 방향에 맞춰 돌린다', () => {
  const points = [], ctx = { moveTo(x, y) { points.push([x, y]); }, lineTo(x, y) { points.push([x, y]); }, closePath() {} };
  for (const [kind, vertices, color] of [['heavy', 7, '#ff9c42'], ['light', 4, '#ff9c42'], ['air', 12, '#ff4d6d'], ['jet', 3, '#ff4d6d']]) {
    const enemy = { kind, isJet: kind === 'jet' };
    assert.equal(contactColor(enemy), color);
    points.length = 0;
    traceContact(ctx, kind, 10, 10, 4, 0);
    assert.equal(points.length, vertices);
    assert.equal(Math.max(...points.map(p => p[1])), 14);
    points.length = 0;
    traceContact(ctx, kind, 10, 10, 4, Math.PI / 2);
    assert.equal(Math.max(...points.map(p => p[0])), 14);
  }
});
