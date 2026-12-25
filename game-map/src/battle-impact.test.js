import assert from 'node:assert/strict';
import test from 'node:test';
import { impactFeedback } from './battle/argos/impact.js';
import { readFileSync, readdirSync } from 'node:fs';

function effects(reduce = false) {
  const lines = [], flashes = [];
  const effect = impactFeedback((line, ...rest) => lines.push([line(), ...rest]), () => flashes.push(true), { matches: reduce });
  const shift = now => {
    const out = { side: 0, up: 0 };
    effect.offset(now, out);
    return out;
  };
  return { ...effect, lines, flashes, shift };
}

test('일반 피격은 줌과 화면 표시를 그대로 두고 위치만 잠깐 옮긴다', () => {
  const f = effects();
  f.hit(1, 'enemyTracer');
  assert.deepEqual(f.shift(1), { side: 0, up: 0 });
  f.hit(2, 'enemyShell', 'heavy', .12);
  assert.ok(Math.abs(f.shift(2.01).side) > .05);
  assert.deepEqual(f.shift(2.25), { side: 0, up: 0 });
  f.finish(6);
  assert.deepEqual(f.lines, []);
  assert.deepEqual(f.flashes, []);
});

test('게임에서 동일한 로켓 표시를 쓰는 두 가지 피격을 구분하고 4초 동안의 실제 횟수를 묶는다', () => {
  const f = effects();
  f.hit(0, 'enemyRocket', 'air');
  assert.equal(f.flashes.length, 0);
  f.hit(.1, 'enemyRocket', 'light');
  f.hit(.2, 'enemyShell', 'heavy', .12);
  f.hit(.4, 'enemyShell', 'heavy', .12);
  assert.equal(f.flashes.length, 1);
  f.finish(3.999);
  assert.equal(f.lines.length, 0);
  f.finish(4);
  assert.deepEqual(f.lines, [['> 차체 피격: 120mm 관통탄 2회 · 로켓 1회 · 대전차 미사일 1회 직격 // 외장 손실 0.0% -> 무시. 기동 계속.', true, 'radio']]);
  for (let i = 0; i < 10; i++) f.hit(5 + i / 10, 'enemyShell', 'heavy', .12);
  f.finish(10);
  assert.equal(f.lines.length, 1);
  f.hit(12, 'enemyShell', 'heavy', .12);
  f.hit(13, 'enemyShell', 'heavy', .12);
  f.finish(16);
  assert.equal(f.lines.length, 2);
  assert.match(f.lines[1][0], /120mm 관통탄 2회 직격/);
});

test('동작 줄이기에서는 화면이 흔들리지 않고 새 전투로 지난 피격을 넘기지 않는다', () => {
  const f = effects(true);
  f.hit(0, 'enemyRocket', 'light');
  f.hit(.1, 'enemyShell', 'heavy', .12);
  assert.deepEqual(f.shift(.12), { side: 0, up: 0 });
  assert.equal(f.flashes.length, 0);
  f.finish(5);
  assert.equal(f.lines.length, 1);
  f.hit(20, 'enemyShell', 'heavy', .12);
  f.reset();
  f.hit(21, 'enemyShell', 'heavy', .12);
  f.finish(26);
  assert.equal(f.lines.length, 1);
});

test('전차 포탄은 실제 맞은 구경을 나눠 적고, 전차 기종마다 구경이 있다', () => {
  const f = effects();
  f.hit(0, 'enemyShell', 'heavy', .125);
  f.hit(.5, 'enemyShell', 'heavy', .12);
  f.hit(1, 'enemyShell', 'heavy', .125);
  f.finish(4);
  assert.match(f.lines[0][0], /: 125mm 관통탄 2회 · 120mm 관통탄 1회 직격/);
  const units = new URL('../../game-mode/src/enemies/units/', import.meta.url);
  const tanks = readdirSync(units).filter(name => name.endsWith('.json')).map(name => JSON.parse(readFileSync(new URL(name, units)))).filter(spec => spec.kind === 'tank');
  assert.equal(tanks.length, 8);
  for (const spec of tanks) assert.ok(spec.size.calibre >= .1, spec.id);
});
