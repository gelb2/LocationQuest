// 정본: [맞닿은 물 면](../../design/TERRAIN-DATA-CANON.md#맞닿은-물-면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { index, sceneOf } from '../tools/battle-starts.mjs';
import { areaIndex } from './mapped/area-index.js';
import { groundSampler } from './mapped/spatial.js';
import { tileFrame } from './mapped/tile-index.js';
import { hanWaterY } from './mapped/water-level.js';
import { makeMappedWater } from './world-real/water.js';

globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: (_, key) => key === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {} }), width: 0, height: 0 }) };
const frame = tileFrame(index, Object.keys(index.regions)[0]);

test('산 위 못의 높이가 이웃 강에 섞이지 않는다', () => {
  // -3_-2 의 99.41m 는 산 위 저수지(osm/way/241751836), -6_-5 의 47.76m 는 선동호의 높이다. 중랑천에 섞여 32.0m 와 12.4m 까지 떠 있었다.
  for (const id of ['-3_-2', '-6_-5', '-7_-5']) assert.equal(index.tiles[id].blend, false, id);
  assert.equal(index.tiles['-4_-3'].blend, undefined);
  for (const id of ['-4_-3', '-5_-4']) {
    const data = sceneOf(id), [ox, oz] = frame.middle(id), ground = groundSampler(data.elevation);
    const river = data.surface.water.filter(({ sourceId }) => sourceId === 'osm/relation/16259781'), inside = areaIndex(river);
    assert.equal(river.length, 1);
    const { meshes } = makeMappedWater(data, { tiled: true, reflection: false, riverLevel: (x, z) => frame.level(x + ox, z + oz), hanLevel: x => hanWaterY(frame.easting(x + ox)) });
    let points = 0, high = -Infinity;
    for (const mesh of meshes) {
      const { array } = mesh.geometry.getAttribute('position');
      for (let i = 0; i < array.length; i += 3) {
        const x = array[i], z = -array[i + 1];
        if (Math.abs(x) > 479 || Math.abs(z) > 479 || !inside(x, z)) continue;
        points++;
        high = Math.max(high, array[i + 2] + mesh.position.y - ground(x, z));
      }
    }
    assert.ok(points > 500, `${id} ${points}`);
    // 조각의 땅은 강의 수면보다 0.55m 낮게 지었다(elevation.py clear_surface).
    assert.ok(high < 1.5, `${id} 강이 바닥보다 ${high.toFixed(2)}m 높다`);
  }
});

test('이어지는 강은 조각 변에서도 섞은 수면을 따른다', () => {
  // 홍제천(-18_-3)의 남쪽 변. 두 모서리만 이으면 강이 지나지 않는 모서리가 섞여 0.5m 넘게 솟았다.
  const id = '-18_-3', data = sceneOf(id), [ox, oz] = frame.middle(id), level = (x, z) => frame.level(x + ox, z + oz);
  const { meshes } = makeMappedWater(data, { tiled: true, reflection: false, riverLevel: level, hanLevel: () => 4 });
  const inside = areaIndex(data.surface.water.filter(water => water.role !== 'stream')), face = new Map();
  for (const mesh of meshes) {
    const { array } = mesh.geometry.getAttribute('position');
    for (let i = 0; i < array.length; i += 3) if (array[i + 1] === -480 && inside(array[i], 479.99)) {
      // 같은 자리의 커튼은 면보다 낮다.
      face.set(array[i], Math.max(face.get(array[i]) ?? -Infinity, array[i + 2] + mesh.position.y - .07 - level(array[i], 480)));
    }
  }
  assert.ok(face.size > 2);
  for (const [x, gap] of face) assert.ok(Math.abs(gap) < .05, `x=${x} 에서 ${gap.toFixed(2)}m`);
});
