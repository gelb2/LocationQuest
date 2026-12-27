import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { grown, lowered } from './judge.mjs';

test('배포는 새로 구운 판을 세어 본 뒤에 main 으로 간다', () => {
  const release = readFileSync(new URL('../../.agents/team/release.sh', import.meta.url), 'utf8');
  const [built, counted, merged] = ['npm run -s build:cloudflare', 'npm run -s check:draw-budget', 'gh pr create --base main'].map(each => release.indexOf(each));
  assert.ok(built > 0 && counted > built && merged > counted, `${built} ${counted} ${merged}`);
});

const scene = (triangles, calls, more = {}) => ({ '벽': { triangles, calls }, ...more });

test('운영판과 같거나 적게 그리면 통과한다', () => {
  assert.deepEqual(grown({ a: scene(1000, 100) }, { a: scene(1000, 100) }), []);
  assert.deepEqual(grown({ a: scene(1000, 100) }, { a: scene(1015, 101) }), []);
  assert.deepEqual(grown({ a: scene(1000, 100) }, { a: scene(600, 40) }), []);
});

test('삼각형이나 드로우콜 가운데 하나만 늘어도 걸리고, 늘어난 종류를 적는다', () => {
  const [found] = grown({ a: scene(1000, 100) }, { a: scene(1000, 100, { '새 창틀': { triangles: 200, calls: 1 } }) });
  assert.deepEqual([found.view, found.over, found.kinds], ['a', ['triangles'], [{ kind: '새 창틀', more: 200 }]]);
  assert.deepEqual(grown({ a: scene(1000, 100) }, { a: scene(900, 120) })[0].over, ['calls']);
});

test('세지 못한 자리는 통과가 아니다', () => assert.deepEqual(grown({ a: scene(1, 1) }, {}), [{ view: 'a', missing: true }]));

test('기준은 내려가기만 한다', () => {
  assert.deepEqual(lowered({ a: scene(1000, 100) }, { a: scene(1010, 100) }), { a: scene(1000, 100) });
  assert.deepEqual(lowered({ a: scene(1000, 100) }, { a: scene(900, 100) }), { a: scene(900, 100) });
  assert.deepEqual(lowered({ a: scene(1000, 100) }, { a: scene(900, 130) }), { a: scene(1000, 100) });
  assert.deepEqual(lowered({ a: scene(1, 1) }, { b: scene(2, 2) }), { a: scene(1, 1), b: scene(2, 2) });
});
