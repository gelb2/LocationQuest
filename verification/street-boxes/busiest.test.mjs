// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 전투 중에는 먼 상자의 자리도 고른 것을 적는 배열도 다시 잡지 않는다. lap.mjs 가 여섯 자리에서 잰 값(busiest.json)을 지금의 자리 수와 견준다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8'), busiest = JSON.parse(read('busiest.json')), world = read('../../game-map/src/world-real/tile-world.js');
const [, still] = world.match(/streetBoxes\(streetCards, \{ room: (\d+) \}\)/), [, moving] = world.match(/streetBoxes\(movingCards, \{ moving: true, room: (\d+) \}\)/);

test('여섯 자리의 9~185m 바퀴에서 자리를 넘은 상자도, 다시 만든 버퍼도, 늘린 배열도 없다', () => {
  for (const size of ['phone', 'desktop']) for (const place of ['을지로', '강남', '한강변', '한강대교', '봉천', '신림동']) {
    const row = busiest[size]?.[place];
    assert.ok(row, `${size} ${place} 을 재지 않았습니다. node verification/street-boxes/lap.mjs --save`);
    assert.deepEqual([row.missed, row.remade, row.grown], [0, false, 0], `${size} ${place}`);
    assert.ok(row.boxes * 2 <= Number(still), `${size} ${place} 의 상자 ${row.boxes}개는 자리 ${still}개의 절반을 넘습니다`);
    assert.ok(row.moving * 2 <= Number(moving), `${size} ${place} 의 달리는 차 상자 ${row.moving}개는 자리 ${moving}개의 절반을 넘습니다`);
  }
});

test('나무와 거리 소품은 가장 많은 장에서도 휴대폰의 상한 안이다', () => {
  for (const [place, { calls, triangles }] of Object.entries(busiest.phone)) {
    const river = place.startsWith('한강');
    assert.ok(calls <= (river ? 35 : 45), `${place} 드로우콜 ${calls}`);
    assert.ok(triangles <= (river ? 6e4 : 8e4), `${place} 삼각형 ${triangles}`);
  }
});
