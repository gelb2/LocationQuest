import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Session } from 'node:inspector/promises';
import test from 'node:test';
import { planRoof, unitCount } from './world-real/roof-plan.js';

/** 네모, 기운 네모, ㄱ자, 가운데가 빈 건물을 크기와 층수를 바꿔 가며 만든다. */
const buildings = Array.from({ length: 400 }, (_, i) => {
  const w = 7 + i * 7 % 41, d = 8 + i * 5 % 33, lean = i % 5 - 2, floors = 1 + i % 23, x = i % 20 * 60 - 600, z = Math.floor(i / 20) * 60 - 600;
  const square = [[0, 0], [w, lean], [w - lean, d], [-lean, d - lean]], bent = [[0, 0], [w, 0], [w, d * .4], [w * .5, d * .45], [w * .5, d], [0, d]];
  const ring = (i % 3 ? square : bent).map(([u, v]) => [x + u, z + v]);
  const holes = i % 11 || w < 24 || d < 24 ? [] : [[[.4, .4], [.6, .4], [.6, .6], [.4, .6], [.4, .4]].map(([u, v]) => [x + w * u, z + d * v])];
  return { id: 'b' + i, ring: [...ring, ring[0]], holes, point: [x + w / 2, z + d / 2], floors, heightM: floors * 3.3, baseY: 2, year: 1970 + i % 45, use: ['단독주택', '제2종근린생활시설', '업무시설'][i % 3] };
});
function planAll(list, tell = () => {}) {
  list.forEach((item, seed) => {
    const plan = planRoof(item, seed * 97, tell, { home: seed % 4 === 0 }), place = (x, z, axis) => tell(x, z, axis[0], axis[1]);
    if (plan.row) for (const [step, back, radius] of [[1.35, .85, .6], [.9, 2.4, .25], [2.5, 1.5, 1.05]]) tell(plan.row(unitCount(item, plan.area), step, back, radius, place));
  });
}

test('옥상 물건의 자리는 고치기 전 코드가 고른 자리와 끝자리까지 같다', () => {
  const hash = createHash('sha256');
  let told = 0;
  planAll(buildings, (...at) => { told++; hash.update(JSON.stringify(at)); });
  assert.deepEqual([told, hash.digest('hex').slice(0, 20)], [7269, '8068ecb7a53f3a8452e4']);
});

test('자리마다 지붕 안인지 물을 때 배열을 만들지 않는다. 건물 하나에 40KB를 넘지 않는다', async () => {
  const session = new Session();
  for (let i = 0; i < 3; i++) planAll(buildings);
  session.connect();
  try {
    await session.post('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    planAll(buildings);
    const { profile } = await session.post('HeapProfiler.stopSampling');
    const sum = node => node.selfSize + node.children.reduce((all, child) => all + sum(child), 0), each = sum(profile.head) / buildings.length / 1000;
    assert.ok(each < 40, each.toFixed(1) + 'KB');
  } finally { session.disconnect(); }
});
