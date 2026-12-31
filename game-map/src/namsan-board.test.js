// 정본: 남산 디오라마 · 타워 중심 2km
import * as rule from './world-real/camera/explore-zoom.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mappedCamera } from './world-real/camera.js';
import { namsanBoard } from './world-real/namsan-board.js';
import { tileFrame } from './mapped/tile-index.js';

const index = JSON.parse(readFileSync(new URL('../public/cities/seoul/tiles/index.json', import.meta.url)));
const board = namsanBoard(index, tileFrame(index, 'namsan'));
function controls(showBoard) {
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {} });
  return mappedCamera(canvas, [-900, -900, 900, 900], {
    rule,
    board: showBoard ? board : null, reduced: true, ground: () => 45, free: true, changed() {},
  });
}

test('남산 디오라마를 네 모서리 밖으로 끌어도 중심이 판 위에 남고 확대하면 가장자리에 접근한다', () => {
  const view = controls(true);
  try {
    for (const [width, height] of [[390, 844], [1200, 810]]) {
      view.resize(width, height);
      view.reset();
      const { offset } = view.state;
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        const target = [board.center.x + dx * 3200, 45, board.center.z + dz * 1850];
        view.restore({ target, offset, zoom: 1 });
        const start = view.target.clone();
        assert.ok(board.planes.every(p => p.distanceToPoint(start) > 0));
        view.restore({ target, offset, zoom: 7 });
        assert.ok(board.planes.every(p => p.distanceToPoint(view.target) > 0));
        assert.ok(dx * (view.target.x - start.x) > 0 && dz * (view.target.z - start.z) > 0);
        assert.ok(view.camera.position.clone().sub(view.target).distanceTo(view.camera.position.clone().fromArray(offset)) < .001);
      }
      view.reset();
      assert.ok(view.target.distanceTo(board.center) < .001);
    }
  } finally { view.dispose(); }
});

test('남산 연속 지도는 디오라마 동쪽 경계를 넘어서도 촬영 위치를 유지한다', () => {
  const view = controls(false);
  try {
    view.resize(1200, 810);
    view.moveTo([1042.2, -119.4]);
    assert.ok(Math.abs(view.target.x - 1042.2) < .001);
    assert.ok(Math.abs(view.target.z + 119.4) < .001);
  } finally { view.dispose(); }
});
