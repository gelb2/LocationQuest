// 정본: [루프 결산 리포트](../../design/BATTLE-CANON.md#루프-결산-리포트)
import assert from 'node:assert/strict';
import test from 'node:test';
import { standbyTiles } from './world-real/standby-tiles.js';

const size = 960;
const frame = {
  at: (x, z) => Math.floor(x / size) + '_' + Math.floor(z / size),
  around(x, z, reach) {
    const out = [];
    for (let i = Math.floor((x - reach) / size); i <= Math.floor((x + reach) / size); i++) for (let j = Math.floor((z - reach) / size); j <= Math.floor((z + reach) / size); j++) out.push({ id: i + '_' + j });
    return out;
  },
};

test('출발지에서 전투의 첫 장이 부르는 조각을 모두 담고, 지도에 없는 조각은 뺀다', () => {
  const standby = standbyTiles(frame, { tiles: { '0_0': 1, '1_0': 1 } }, 440);
  standby.hold([900, 900]);
  assert.deepEqual([...standby.ids].sort(), ['0_0', '1_0']);
});

test('같은 자리를 되풀이해 부르면 다시 세지 않고, 자리가 없으면 비운다', () => {
  let asked = 0;
  const standby = standbyTiles({ ...frame, around(...at) { asked++; return frame.around(...at); } }, { tiles: { '0_0': 1 } }, 440);
  standby.hold([480, 480]);
  const first = asked;
  for (let i = 0; i < 60; i++) standby.hold([480, 480]);
  assert.equal(asked, first);
  standby.hold(undefined);
  assert.equal(standby.ids.size, 0);
  standby.hold([480, 480]);
  assert.deepEqual([...standby.ids], ['0_0']);
  standby.clear();
  assert.equal(standby.ids.size, 0);
});
