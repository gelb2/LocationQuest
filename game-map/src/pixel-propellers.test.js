// 정본: [2D 지도 광고](../../SKY-ADS-CANON.md#2d-지도-광고)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Vector3 } from 'three';
import { adPropellerAngle, adPropellers } from './ads/propellers.js';
import { drawPropellers } from './pixel-real/ad-propellers.js';
import { rise } from './pixel-real/projection.js';

const level = { pitch: 0, yaw: -Math.PI / 2, bank: 0 };
function lines(kind, flight, seconds, metres) {
  const values = [];
  const ctx = { beginPath() {}, stroke() {}, fillRect() {},
    moveTo(x, z) { values.push([x, z]); },
    lineTo(x, z) { values.at(-1).push(x, z); },
  };
  drawPropellers(ctx, kind, flight, seconds, metres);
  return values;
}

for (const [kind, count, blades] of [['transport', 4, 6], ['duster', 1, 2]]) {
  test(kind + '의 회전축과 날 끝을 3D 기체에서 2D 지도에 투영한 자리와 대조한다', () => {
    const { hubs, radius } = adPropellers[kind], metres = .3, seconds = 9.18;
    for (const flight of [level, { pitch: .12, yaw: .95, bank: -.21 }]) {
      const { pitch, yaw, bank } = flight;
      const euler = new Euler(pitch, yaw, bank, 'YXZ');
      const project = v => {
        const { x, y, z } = v.applyEuler(euler), a = -yaw - Math.PI / 2;
        return [(x * Math.cos(a) + (z - y * rise) * Math.sin(a)) / metres, ((z - y * rise) * Math.cos(a) - x * Math.sin(a)) / metres];
      };
      const found = lines(kind, flight, seconds, metres);
      assert.equal(found.length, count * blades);
      for (let index = 0; index < count; index++) {
        const hub = new Vector3(...hubs[index]);
        const angle = adPropellerAngle(kind, seconds, hub.x);
        for (let blade = 0; blade < blades; blade++) {
          const tip = new Vector3(0, radius, 0).applyAxisAngle(new Vector3(0, 0, 1), angle + blade * Math.PI * 2 / blades).add(hub);
          const expected = [...project(hub.clone()), ...project(tip)];
          assert.ok(found[index * blades + blade].every((v, i) => Math.abs(v - expected[i]) < 1e-8));
        }
      }
    }
  });

  test(kind + '의 각 축은 같은 시각에 같은 모습이고 83ms 뒤에는 날 끝이 달라진다', () => {
    const first = lines(kind, level, 0, .3), next = lines(kind, level, .083, .3);
    assert.deepEqual(first, lines(kind, level, 0, .3));
    for (let i = 0; i < count; i++) {
      const ends = rows => rows.slice(i * blades, (i + 1) * blades).map(row => row[3]).sort((a, b) => a - b);
      const previous = ends(first);
      assert.ok(ends(next).some((n, j) => Math.abs(n - previous[j]) > .2));
    }
  });
}

test('네 화소 미만과 비행선은 회전도 그리기도 생략한다', () => {
  const hidden = new Proxy({}, { get() { assert.fail('보이지 않는 날을 계산했습니다.'); } });
  for (const [kind, metres] of [['transport', 1.2], ['duster', .6], ['airship', .3]]) drawPropellers(hidden, kind, hidden, 1, metres);
});
