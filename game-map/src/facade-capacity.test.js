// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import assert from 'node:assert/strict';
import test from 'node:test';
import { busiest, countAround, facadeSource, readSite, tilePlaces } from '../tools/facade-capacity.mjs';
import counted from './world-real/facade-capacity.json' with { type: 'json' };
import { facadeCapacity, facadeReach } from './world-real/facade-props.js';
import { seeded } from './layout.js';

const again = '건물 자료나 벽 물건 코드가 바뀌었다. node game-map/tools/facade-capacity.mjs 로 다시 세어 facade-capacity.json을 함께 커밋한다.';

test('서울 벽 물건의 자리는 지금 건물 자료와 설정으로 센 값이다', () => {
  assert.equal(counted.source, facadeSource(), again);
  assert.deepEqual(Object.keys(facadeCapacity).sort(), Object.keys(facadeReach).sort());
  for (const kind in facadeReach) assert.ok(facadeCapacity[kind] >= counted.peaks[kind].count, kind);
});

test('종류마다 가장 빽빽한 자리를 지금 코드로 다시 놓아도 자리를 넘지 않는다', () => {
  const from = readSite(), { size } = from.index.grid, held = new Map();
  const placesOf = id => { if (!held.has(id)) held.set(id, tilePlaces(id, from)); return held.get(id); };
  for (const [kind, reach] of Object.entries(facadeReach)) {
    const { at: [x, z], count } = counted.peaks[kind], wide = reach + Math.SQRT1_2, near = [];
    for (let a = Math.round((x - wide) / size); a <= Math.round((x + wide) / size); a++) for (let b = Math.round((z - wide) / size); b <= Math.round((z + wide) / size); b++) {
      if (from.index.tiles[`${a}_${b}`]) near.push(placesOf(`${a}_${b}`)[kind]);
    }
    const now = countAround(near, x, z, wide);
    assert.ok(now <= facadeCapacity[kind], `${kind} ${now}개가 자리 ${facadeCapacity[kind]}개를 넘는다. ${again}`);
    assert.equal(now, count, `${kind} 개수가 달라졌다. ${again}`);
  }
});

test('가장 빽빽한 자리를 좁혀 찾은 값은 모두 센 값보다 작지 않다', () => {
  const random = seeded(1225), points = new Float32Array(1200).map((_, at) => (random() ** (1 + at % 3) - .5) * 300);
  for (const reach of [30, 70]) {
    const { count } = busiest([points], reach);
    for (let x = -190; x <= 190; x += 2.3) for (let z = -190; z <= 190; z += 2.3) assert.ok(countAround([points], x, z, reach) <= count);
  }
});
