// 2D 지도의 분수, 전동차, 유람선(pixel-real/moving.js). 3D와 같은 길과 시계를 쓴다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { index } from '../tools/courses/scenes.mjs';
import { boatMetres, carMetres, placeRoutes, poseAt, train } from './mapped/moving-routes.js';
import { tileFrame } from './mapped/tile-index.js';
import { drawMoving } from './pixel-real/moving.js';
import { pixelProjection } from './pixel-real/projection.js';

const routes = placeRoutes(tileFrame(index, 'jongno'));
/** `spot` 을 가운데에 둔 200×200 화소의 그림에 칠한 화소. */
function paint(spot, seconds, { metres = .8, covered = () => false, winter = false } = {}) {
  const project = pixelProjection(metres), [cx, cy] = project(spot.x, spot.z, spot.y), dots = new Map();
  const ctx = { canvas: { width: 200, height: 200 }, fillStyle: '', fillRect(x, y) { if (x >= 0 && y >= 0 && x < 200 && y < 200) dots.set(x + ',' + y, this.fillStyle); } };
  const camera = { metres, project: (x, z, y) => { const [px, py] = project(x, z, y); return [px - cx + 100, py - cy + 100]; } };
  drawMoving(ctx, camera, routes, seconds, false, covered, winter);
  return dots;
}
const near = (dots, x = 100, y = 100, reach = 4) => [...dots.keys()].some(key => { const [px, py] = key.split(',').map(Number); return Math.hypot(px - x, py - y) <= reach; });

test('유람선과 전동차는 3D와 같은 초에 같은 자리에 있다', () => {
  const ship = poseAt(routes.boat, boatMetres(routes.boat, 1, 40), {});
  assert.ok(near(paint(ship, 40)));
  assert.ok(!near(paint(ship, 400)));
  const line = routes.trains[0], seconds = line.length / 2 / train.speed, car = poseAt(line, carMetres(line, 0, seconds, 0), {});
  car.y += train.deck + train.height;
  assert.ok(near(paint(car, seconds)));
});

test('분수는 겨울과 먼 확대 단계에는 그리지 않는다', () => {
  const dots = options => [...paint(routes.fountain, 3, options).values()].filter(color => color === '#eaf7ff').length;
  assert.ok(dots() > 100);
  assert.equal(dots({ winter: true }), 0);
  assert.equal(dots({ metres: 2.4 }), 0);
});

test('가린 화소에는 그리지 않고, 전동차만 제 상판을 가리개로 치지 않는다', () => {
  const ship = poseAt(routes.boat, boatMetres(routes.boat, 0, 10), {});
  assert.equal(paint(ship, 10, { covered: () => true }).size, 0);
  const line = routes.trains[0], seconds = line.length / 2 / train.speed, car = poseAt(line, carMetres(line, 0, seconds, 0), {});
  car.y += train.deck + train.height;
  assert.ok(near(paint(car, seconds, { covered: (x, y, over) => !over })));
});
