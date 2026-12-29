import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { grown, lowered } from './judge.mjs';

test('출시는 빌드 뒤 develop에서 main으로만 가고 화면 검사는 수동으로 실행한다', () => {
  const release = readFileSync(new URL('../../.agents/team/release.sh', import.meta.url), 'utf8');
  const scripts = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts;
  const built = release.indexOf('npm run -s build:cloudflare');
  const merged = release.indexOf('gh pr create --base main --head develop');
  assert.ok(built > 0 && merged > built);
  assert.doesNotMatch(release, /check:draw-budget|verification\/regression|npm run (?:-s )?regression/);
  assert.equal(scripts['check:draw-budget'], 'node verification/check-draw-budget.mjs');
  assert.equal(scripts.regression, 'node verification/regression/run.mjs');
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
