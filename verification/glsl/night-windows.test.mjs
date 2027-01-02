// 정본: [벽과 지붕의 세 단계](../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
import assert from 'node:assert/strict';
import test from 'node:test';
import { nightShare } from '../../game-map/src/world-real/wall-far.js';
import { compile } from './compile.mjs';
import { runtime } from './runtime.mjs';

/** 셰이더 함수를 부르는 main 을 한 번 옮겨 두고, 값만 바꿔 돌린다. */
function shaderCall(inputs, expression) {
  const program = compile(`${inputs.map(name => `uniform float ${name};`).join(' ')} varying float out1; ${nightShare} void main() { out1 = ${expression}; }`).run(runtime);
  const values = { out1: 0 };
  return (...given) => { for (let i = 0; i < inputs.length; i++) values[inputs[i]] = given[i]; program(values); return values.out1; };
}
const room = shaderCall(['tenant', 'blur'], 'roomLit(tenant, blur)');
const sheet = shaderCall(['lampAt', 'tint', 'blur'], 'sheetLit(lampAt, tint, blur)');
const share = shaderCall(['across', 'down'], 'merged(vec2(across, down))');
const fract = value => value - Math.floor(value), lit = tenant => (fract(tenant * 7.3) >= .52 ? 1 : 0) * (.35 + .75 * fract(tenant * 29));
/** 0~1 에 고르게 퍼진 번호(황금비 수열). */
const spread = (count, step = .6180339887498949) => Array.from({ length: count }, (_, i) => fract((i + .5) * step));

test('가까운 창의 불빛은 전과 같은 값이고, 세 화소보다 큰 칸은 옮겨 가지 않는다', () => {
  for (const tenant of spread(500)) assert.ok(Math.abs(room(tenant, 0) - lit(tenant)) < 1e-12);
  for (const lampAt of spread(100)) assert.equal(sheet(lampAt, .7, 0), lampAt >= .6 ? .7 : 0);
  assert.equal(share(.3, .1), 0);
  assert.equal(share(.1, .8), 1);
  assert.ok(share(.55, .1) > 0 && share(.55, .1) < 1);
});

test('평균으로 풀어도 밝기가 유지된다', () => {
  const tenants = spread(200_000), mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  assert.ok(Math.abs(mean(tenants.map(tenant => room(tenant, 0))) - room(.1, 1)) < .005);
  // 유리벽은 방(세 칸)의 불과 창마다의 커튼이 따로 정해진다. 식은 wall-far.js 의 curtains 와 sheet 갈래다(임포스터, far 1).
  const glass = tenants.map((tenant, i) => {
    const kind = fract(tenant * 5.7), fold = fract(tenant * 17), shade = fract(tenant * 41), side = .16 + .26 * fold;
    const cover = kind >= .88 ? .7 : kind >= .72 ? .45 : kind >= .5 ? .9 * Math.min(1, side + side * (.55 + .9 * shade)) : kind >= .3 ? .82 * (.2 + .7 * fold) : 0;
    return sheet(fract((i + .5) * Math.SQRT2), (.6 + .28 * shade) * (1 - .72 * cover * .3), 0);
  });
  assert.ok(Math.abs(mean(glass) - sheet(.1, 1, 1)) < .005, `${mean(glass)}`);
});

test('칸이 화소보다 작으면 0.1화소씩 움직여도 불빛이 바뀌지 않는다', () => {
  // 화소 하나가 1/.9 칸을 지난다. 화소 가운데가 닿는 칸의 번호로 켜짐을 정한다.
  const per = 1 / .9, blur = share(per, per), tenantOf = cell => fract(Math.sin(cell * 41.3) * 24634.63);
  const row = (slid, amount) => Array.from({ length: 64 }, (_, pixel) => room(tenantOf(Math.floor((pixel + .5 + slid) * per)), amount));
  assert.equal(blur, 1);
  const before = row(0, 0), first = row(0, blur);
  let flickered = 0;
  for (let slid = .1; slid < 1; slid += .1) {
    flickered += row(slid, 0).filter((value, i) => Math.abs(value - before[i]) > .3).length;
    assert.deepEqual(row(slid, blur), first);
  }
  assert.ok(flickered > 50, `평균이 없으면 ${flickered}번 바뀐다`);
});
