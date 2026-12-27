// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해) · [호위전차](../../design/BATTLE-CANON.md#호위전차)
// 게임이 만든 호위전차 네 대의 거리 단계를 스위치로 바꾸고, 끄면 켜기 전의 단계로 돌아오는지 본다.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';

const { camera } = await import('./battle/scene.js'), { openEscort } = await import('./battle/escort.js'), { openEscortActs } = await import('./cheat/gate/escort-acts.js');
const gone = [], escort = openEscort({ field: {}, tank: new T.Vector3(), lifetime: { defer: run => gone.push(run) } }), { draw, tanks } = escort, plain = draw.sync, sees = draw.stages.map(({ see }) => see), scale = 820;
// 그림을 찍은 것으로 친다. 여기서는 단계만 본다.
draw.take(draw.shots.map((_, i) => i));
after(() => { for (const run of gone.reverse()) run(); });
let time = 10;

/** `far` 는 기체마다 카메라에서의 거리(m)다. 541화소는 12.1m, 181화소는 36.2m, 79화소는 83m 다. */
function opened(t, far) {
  const acts = new Set(), counted = {};
  camera.position.set(0, 0, 0);
  tanks.forEach(({ root }, i) => { root.visible = true; root.position.set(far[i], 0, 0); });
  for (const stage of draw.stages) { stage.level = 0; stage.renew(); }
  globalThis.__battle = { escort };
  const own = openEscortActs({ acts, count: (name, n = 1) => { counted[name] = (counted[name] ?? 0) + n; } });
  t.after(() => { own.close(); delete globalThis.__battle; });
  return {
    own, counted, levels: () => draw.stages.map(({ level }) => level),
    sync(wait = 2) { time += wait; draw.sync(new T.Vector3(), camera.position, scale, time); own.frame(); },
    set(...names) { acts.clear(); for (const name of names) acts.add(name); own.changed(); },
  };
}
const rest = at => { for (let i = 0; i < 5; i++) at.sync(); };

test('늘 가장 단순한 모형, 절반 거리, 늘 그림판으로 바꾸고 끄면 처음 단계로 돌아온다', t => {
  const at = opened(t, [8, 20, 60, 120]); rest(at);
  assert.deepEqual(at.levels(), [0, 1, 2, 3]);
  // 멈춘 전투처럼 게임의 부름이 없어도 바로 바뀐다.
  at.set('escortLowest'); assert.deepEqual(at.levels(), [2, 2, 2, 2]); at.own.frame(); assert.equal(at.counted.escortLowest, 3);
  rest(at); assert.deepEqual(at.levels(), [2, 2, 2, 2]);
  at.set(); assert.deepEqual(at.levels(), [0, 1, 2, 3]);
  at.set('escortHalf'); assert.deepEqual(at.levels(), [1, 2, 3, 3]);
  at.own.told(); at.set('escortCard'); at.own.frame(); assert.deepEqual([at.levels(), at.own.told(), at.counted.escortCard], [[3, 3, 3, 3], 3, 3]);
  at.set(); rest(at); assert.deepEqual(at.levels(), [0, 1, 2, 3]);
});
test('문턱의 여유 안에 있던 기체도 켜기 전의 단계로 돌아온다', t => {
  const at = opened(t, [11.5, 40, 40, 40]); rest(at);
  // 문턱을 7.5% 안쪽에서만 넘나든다.
  tanks[0].root.position.x = 12.5; rest(at); assert.equal(at.levels()[0], 0);
  for (const name of ['escortLowest', 'escortHalf', 'escortCard']) { at.set(name); rest(at); at.set(); assert.equal(at.levels()[0], 0, name); rest(at); assert.equal(at.levels()[0], 0, name); }
  tanks[0].root.position.x = 30; rest(at); tanks[0].root.position.x = 11.5; rest(at); assert.equal(at.levels()[0], 1);
  at.set('escortCard'); at.set(); assert.equal(at.levels()[0], 1);
});
test('닫으면 게임의 함수로 돌아간다', t => {
  const at = opened(t, [100, 100, 100, 100]); rest(at); at.set('escortLowest'); at.own.close();
  assert.ok(draw.sync === plain); assert.deepEqual(draw.stages.map(({ see }) => see), sees); assert.deepEqual(at.levels(), [3, 3, 3, 3]);
});
