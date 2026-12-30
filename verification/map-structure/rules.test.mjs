// 정본: [지도·게임 코드의 층](../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
import assert from 'node:assert/strict';
import { posix } from 'node:path';
import test from 'node:test';
import { readSource } from './read.mjs';
import { backward, crossed, cycles, judge, longFunctions } from './rules.mjs';

const map = 'game-map/src/', mode = 'game-mode/src/';
/** 파일 이름과 본문으로 그래프를 만든다. */
const graphOf = sources => new Map(Object.entries(sources).map(([file, text]) => [file, readSource(file, text, path => path in sources)]));
const empty = { backward: [], modes: [], cycles: [], functions: {} };
const long = (name, lines) => `function ${name}() {\n${'  0;\n'.repeat(lines - 2)}}`;

test('안쪽 층이 바깥 층을 부르면 막는다', () => {
  const graph = graphOf({
    [map + 'mapped/a.js']: `import '../world-real/b.js';`,
    [map + 'world-real/b.js']: `const go = () => import('../battle/c.js');`,
    [map + 'battle/c.js']: `import '../world-real/d.js'; import '../../../game-mode/src/tank/e.js';`,
    [map + 'world-real/d.js']: '', [mode + 'tank/e.js']: `export * from '../../../game-map/src/mapped/f.js';`, [map + 'mapped/f.js']: '',
  });
  assert.deepEqual([...backward(graph).keys()], [
    `${map}mapped/a.js > ${map}world-real/b.js`, `${map}world-real/b.js > ${map}battle/c.js`, `${mode}tank/e.js > ${map}mapped/f.js`]);
});

test('작업자로 부르는 파일도 의존으로 센다', () => {
  const graph = graphOf({ [map + 'mapped/a.js']: `new Worker(new URL('../battle/w.js', import.meta.url));`, [map + 'battle/w.js']: '' });
  assert.equal(backward(graph).size, 1);
});

test('치트는 빌드 값으로 감싼 한 줄로만 들어간다', () => {
  const index = map + 'battle/index.js', cheat = map + 'cheat/index.js';
  const count = (file, text) => backward(graphOf({ [file]: text, [cheat]: '' })).size;
  assert.equal(count(index, `async function open() { if (__LQ_CHEAT__) (await import('../cheat/index.js')).openCheat(); }`), 0);
  assert.equal(count(index, `import '../cheat/index.js';`), 1);
  assert.equal(count(index, `if (debug) import('../cheat/index.js');`), 1);
  assert.equal(count(index, `if (__LQ_CHEAT__) 0; else import('../cheat/index.js');`), 1);
  assert.equal(count(map + 'battle/other.js', `if (__LQ_CHEAT__) import('../cheat/index.js');`), 1);
});

test('치트가 전투를 부르는 것은 맞는 방향이다', () => {
  assert.equal(backward(graphOf({ [map + 'cheat/gate.js']: `import '../battle/a.js';`, [map + 'battle/a.js']: '' })).size, 0);
});

test('공용 지도는 모드를 모르고 두 모드는 서로 부르지 않는다', () => {
  const tile = map + 'world-real/tile.js', walk = map + 'explore/walk.js', fight = map + 'battle/fight.js';
  const home = map + 'main.js', explore = map + 'explore-entry.js', battle = map + 'battle-entry.js';
  const uses = (from, ...to) => crossed(graphOf({
    [tile]: '', [walk]: '', [fight]: '', [home]: '', [explore]: '', [battle]: '',
    [from]: to.map(file => `import './${posix.relative(posix.dirname(from), file)}';`).join(''),
  })).size;
  assert.equal(uses(tile, walk, fight, home, explore, battle), 5);
  assert.equal(uses(walk, tile, fight), 1);
  assert.equal(uses(fight, tile, walk), 1);
  assert.equal(uses(home, tile, walk, fight), 2);
  assert.equal(uses(explore, tile, walk, fight), 1);
  assert.equal(uses(battle, tile, walk, fight), 1);
  const graph = graphOf({ [tile]: `import '../battle/fight.js';`, [fight]: '' }), pair = tile + ' > ' + fight;
  const known = { ...empty, backward: [pair] };
  assert.match(judge(graph, known).errors[0], /모드를 넘는 의존/);
  assert.deepEqual(judge(graph, { ...known, modes: [pair] }).errors, []);
  assert.match(judge(graph, { ...known, modes: [pair] }, { modes: [], functions: {} }).errors[0], /줄이기만/);
});

test('서로 부르는 묶음을 찾는다', () => {
  const graph = graphOf({
    [map + 'battle/a.js']: `import './b.js';`, [map + 'battle/b.js']: `import './c.js';`,
    [map + 'battle/c.js']: `const go = () => import('./a.js');`, [map + 'battle/d.js']: `import './a.js';`,
  });
  assert.deepEqual(cycles(graph), [['a', 'b', 'c'].map(name => `${map}battle/${name}.js`).join(' <> ')]);
});

test('긴 함수는 적어 둔 줄 수까지만 둔다', () => {
  const file = map + 'battle/a.js', key = file + ' # open';
  const at = (lines, most, base) => judge(graphOf({ [file]: long('open', lines) }), { ...empty, functions: most ? { [key]: most } : {} }, base);
  assert.deepEqual(at(250).errors, []);
  assert.match(at(251).errors[0], /251줄입니다/);
  assert.deepEqual(at(300, 300), { errors: [], shorter: [] });
  assert.match(at(301, 300).errors[0], /상한은 300줄/);
  assert.deepEqual(at(280, 300), { errors: [], shorter: [key] });
  assert.deepEqual(at(200, 300), { errors: [], shorter: [key] });
  assert.match(at(300, 300, { functions: { [key]: 290 } }).errors[0], /줄이기만/);
  assert.match(at(300, 300, { functions: {} }).errors[0], /develop 은 없음/);
});

test('함수 안의 함수는 바깥 이름까지 적는다', () => {
  const graph = graphOf({ [map + 'battle/a.js']: `function open() {\nlist.forEach(() => {\n${'0;\n'.repeat(260)}});\n}` });
  assert.deepEqual([...longFunctions(graph).keys()], ['open', 'open > list.forEach()'].map(name => `${map}battle/a.js # ${name}`));
});

test('고친 어긋남은 목록에서도 지워야 한다', () => {
  const { errors } = judge(graphOf({ [map + 'battle/a.js']: '' }), { backward: ['a > b'], modes: ['a > b'], cycles: ['a <> b'], functions: {} });
  assert.equal(errors.length, 3);
});

test('없는 파일을 부르면 알린다', () => {
  const { errors } = judge(graphOf({ [map + 'battle/a.js']: `import './gone.js';` }), empty);
  assert.match(errors[0], /찾을 수 없는 import/);
});
