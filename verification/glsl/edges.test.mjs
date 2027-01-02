// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 셰이더의 smoothstep 은 작은 경계를 앞에 두고, 길이가 없는 여울 칸은 나누기 전에 멈춘다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { rapidCount, waterFragment } from '../../game-map/src/world-real/water-shader.js';
import { compile } from './compile.mjs';
import { runtime } from './runtime.mjs';

const root = join(import.meta.dirname, '../..');
const math = { abs: Math.abs, min: Math.min, max: Math.max, clamp: (value, low, high) => Math.min(Math.max(value, low), high) };

function edgesAt(text, from) {
  const edges = [];
  let depth = 0, start = from;
  for (let i = from; i < text.length && edges.length < 2; i++) {
    if ('([{'.includes(text[i])) depth++;
    else if (')]}'.includes(text[i])) { if (!depth--) break; }
    else if (text[i] === ',' && !depth) { edges.push(text.slice(start, i).trim()); start = i + 1; }
  }
  return edges;
}
/** 이름을 모두 `sample` 로 바꿔 셈한다. 셈할 수 없는 식은 NaN 이다. */
function valueOf(text, sample) {
  const code = text.replace(/(?<![\w.])[A-Za-z_]\w*(?:\.[xyzwrgba]+\b)?/g, name => Object.hasOwn(math, name) ? `math.${name}` : `(${sample})`);
  try { return Function('math', `return ${code}`)(math); } catch { return NaN; }
}
/** 글 안의 셰이더만 본다. 자바스크립트의 smoothstep(x, low, high) 는 차례가 다르다. */
function reversed(text) {
  const words = [], found = [];
  (function walk(node) {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) words.push([node.getStart(), node.end]);
    ts.forEachChild(node, walk);
  })(ts.createSourceFile('shader.js', text, ts.ScriptTarget.Latest, true));
  for (const call of text.matchAll(/\bsmoothstep\s*\(/g)) {
    if (!words.some(([from, to]) => call.index >= from && call.index < to)) continue;
    const [low, high] = edgesAt(text, call.index + call[0].length);
    if (high === undefined) continue;
    if (low === high || [.5, 1].every(sample => valueOf(low, sample) > valueOf(high, sample))) found.push(`${text.slice(0, call.index).split('\n').length}: ${low}, ${high}`);
  }
  return found;
}

test('검사는 뒤집힌 경계를 잡고 바른 경계와 자바스크립트 함수는 지나간다', () => {
  for (const wrong of ['1., .1, x', '.5, .5, x', '-.16, -.46, x', 'span * 4., span, x', '1. - .75 * abs(p.x), .0, x']) assert.equal(reversed(`const a = \`smoothstep(${wrong})\`;`).length, 1, wrong);
  for (const right of ['.1, 1., x', '-soft, soft, x', 'reach.x, reach.y, x']) assert.deepEqual(reversed(`const a = \`smoothstep(${right})\`;`), [], right);
  assert.deepEqual(reversed('smoothstep(x, -3, 38);'), []);
});

test('게임 셰이더의 smoothstep 은 모두 작은 경계를 앞에 둔다', () => {
  const files = execFileSync('git', ['-C', root, 'ls-files', '-z', '--', 'game-map/src/*.js', 'game-mode/src/*.js'], { encoding: 'utf8' }).split('\0').filter(file => file && !/\.(test|fixture)\./.test(file));
  const found = files.flatMap(file => { const text = readFileSync(join(root, file), 'utf8'); return text.includes('smoothstep') ? reversed(text).map(row => `${file}:${row}`) : []; });
  assert.deepEqual(found, []);
});

test('길이가 없는 여울 칸은 거품을 만들지 않고 NaN 도 내지 않는다', () => {
  for (const mirror of [true, false]) {
    const loop = waterFragment(mirror).match(new RegExp(`for \\(int i = 0; i < ${rapidCount}; i\\+\\+\\) \\{\\s*vec2 a = rapids[\\s\\S]*?\\n        \\}`))?.[0];
    assert.ok(loop);
    const foam = (text, slot) => {
      const all = { slot, position: [1, 2], run: [1, 0], broken: 0 };
      compile(`uniform vec4 slot; uniform vec2 position, run; varying float broken; void main() { broken = 0.; ${text.replaceAll('rapids[i]', 'slot').replace('break;', 'return;')} }`).run(runtime)(all);
      return all.broken;
    };
    assert.equal(foam(loop, [9e4, 9e4, 9e4, 9e4]), 0);
    assert.ok(foam(loop, [0, 0, 0, 10]) > .8);
    assert.ok(Number.isNaN(foam(loop.replace('if (span == 0.) break;', ''), [9e4, 9e4, 9e4, 9e4])), '막는 줄이 없으면 NaN 이 난다');
  }
});
