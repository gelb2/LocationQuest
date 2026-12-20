import assert from 'node:assert/strict';
import test from 'node:test';
import { arrowAlpha, arrowInset, arrowSize, traceArrow, contactColor, edgeMarkers, edgePoint, mapContactPoint, traceContact } from './battle/contacts.js';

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

test('화살촉은 28px 안쪽에서 화면별 크기로 닫힌 세모를 그리며 조준 중에 깜박인다', () => {
  const out = {};
  edgePoint(out, 400, 200, 900, 200, 800, 400, arrowInset);
  assert.deepEqual(out, {edge: 1, x: 772, y: 200});
  assert.deepEqual([arrowSize(false, false), arrowSize(false, true), arrowSize(true, false), arrowSize(true, true)], [16, 13, 22, 22]);
  assert.deepEqual([arrowAlpha(false, 300), arrowAlpha(true, 200), arrowAlpha(true, 300)], [.95, .95, .35]);
  const points = [], ctx = {
    moveTo(x, y) { points.push([x, y]); }, lineTo(x, y) { points.push([x, y]); }, closePath() { points.push(points[0]); },
  };
  traceArrow(ctx, out.x, out.y, 0, 16);
  assert.deepEqual(points[0], points[3]);
  assert.ok(Math.abs(Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]) - 16) < .01);
});

test('락온 화살촉은 먼저 자리를 차지하고 마지막에 그린다', () => {
  const arrows = edgeMarkers(), rows = [];
  for (let i = 1; i <= 8; i++) arrows.add({edge: 3, y: 80, distance: i}, 6);
  arrows.add({edge: 3, y: 80, distance: -1}, 6);
  arrows.place(300, 200, arrowInset, [], 0, (row, x, y) => rows.push([row.distance, x, y]), 3);
  assert.deepEqual(rows.map(([distance]) => distance), [1, 2, 3, 4, 5, -1]);
  assert.deepEqual(rows.at(-1), [-1, 28, 80]);
});
