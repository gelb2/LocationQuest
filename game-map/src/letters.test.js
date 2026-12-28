// 정본: [GPU에 올리는 것](../../design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것)
import test from 'node:test';
import assert from 'node:assert/strict';
import { RedFormat, RepeatWrapping, RGFormat, ShaderLib } from 'three';
import { inkTables, letterShaders, paintedWords, signBoards, signKind, signPlan, signSheet } from './world-real/letters.js';
import { drain } from './world-real/steps.js';

const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
const encode = value => value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055;
const lightOf = color => .2126 * color[0] + .7152 * color[1] + .0722 * color[2];

test('a byte of the sign sheet gives back the board, the ink and the light of every mix the canvas makes', () => {
  signBoards.forEach((pair, kind) => {
    const [board, ink] = pair.map(rgb), { channel, table } = inkTables[kind];
    const ends = [board, ink].map(color => color.map(value => linear(value / 255)));
    let worst = 0;
    for (let coverage = 0; coverage <= 1; coverage += 1 / 255) {
      const painted = board.map((value, c) => Math.round(value + coverage * (ink[c] - value)));
      const share = table[painted[channel]] / 255, shown = ends[0].map((value, c) => value + share * (ends[1][c] - value));
      // The light of the letter's rim is what it was; only its hue follows the straight line between the two colours.
      assert.ok(Math.abs(encode(lightOf(shown)) - encode(lightOf(painted.map(value => linear(value / 255))))) * 255 < 3, `${pair} ${coverage}`);
      worst = Math.max(worst, ...shown.map((value, c) => Math.abs(encode(value) * 255 - painted[c])));
    }
    assert.ok(worst < 18, `${pair}: ${worst}`);
    assert.equal(table[board[channel]], 0);
    assert.equal(table[ink[channel]], 255);
  });
});

test('the sheet keeps one byte a texel with the canvas turned upside up for the GPU', t => {
  const size = { width: 4, height: 2 }, cells = [[0, 1], [2]].map(row => row.map((index, i) => ({ kind: 'board', index, left: i * 4, top: 0, ...size })));
  const plan = { width: 8, height: 4, blocks: cells.map((line, row) => ({ left: 0, top: row * 2, width: line.length * 4, height: 2, cells: line })) };
  let rows = 0;
  const context = {
    clearRect() {}, fillText() {}, fillRect() {},
    // The upper line of each cell is ink, the lower one board.
    getImageData(x, y, width, height) {
      const data = new Uint8ClampedArray(width * height * 4);
      const names = rows++ ? ['다'] : ['가', '나'];
      names.forEach((name, column) => {
        const [board, ink] = signBoards[signKind(name)].map(rgb);
        for (let line = 0; line < height; line++) for (let at = 0; at < size.width; at++) data.set([...(line ? board : ink), 255], (line * width + column * size.width + at) * 4);
      });
      return { data };
    },
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { delete globalThis.document; });
  const map = drain(signSheet(plan, ({ index }) => ['가', '나', '다'][index], () => {}));
  assert.equal(map.format, RedFormat);
  assert.equal(map.wrapS, RepeatWrapping);
  assert.deepEqual([map.image.width, map.image.height, map.image.data.length], [8, 4, 32]);
  const line = at => [...map.image.data.subarray(at * 8, at * 8 + 8)];
  // The last line of the texture is the top line of the canvas.
  assert.deepEqual(line(3), Array(8).fill(255));
  assert.deepEqual(line(2), Array(8).fill(0));
  assert.deepEqual(line(1), [255, 255, 255, 255, 0, 0, 0, 0]);
  map.onUpdate(map);
  assert.equal(map.image.data, null);
});

test('가게 간판과 돌출 간판은 한 장에서 서로 겹치지 않고, 돌출 간판의 띠에 남는 폭을 가게 간판이 채운다', () => {
  for (const [boards, blades] of [[0, 1], [1, 0], [23, 0], [24, 0], [300, 20], [1472, 125], [40, 102], [5, 103]]) {
    const plan = signPlan(boards, blades), taken = new Set(), seen = { board: 0, blade: 0 };
    for (const block of plan.blocks) {
      for (const { kind, index, left, top, width, height } of block.cells) {
        assert.equal(index, seen[kind]++);
        assert.ok(left + width <= block.width && top + height <= block.height);
        const [x, y] = [block.left + left, block.top + top];
        assert.ok(x + width <= plan.width && y + height <= plan.height, `${boards} ${blades}`);
        for (let u = x; u < x + width; u += 8) for (let v = y; v < y + height; v += 4) { const key = u + ' ' + v; assert.ok(!taken.has(key), `${boards} ${blades} ${key}`); taken.add(key); }
      }
    }
    assert.deepEqual(seen, { board: boards, blade: blades });
    assert.equal(plan.height % 16, 0, '반으로 줄인 그림도 네 화소씩 압축된다');
  }
  assert.equal(signPlan(100, 20).height, 208, '스무 개의 옆에 가게 간판 백 개가 든다');
});

test('painted words keep the paint and its cover of each texel', () => {
  const pixels = new Uint8ClampedArray([255, 255, 255, 120, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 3]);
  const map = paintedWords(pixels, 2);
  assert.equal(map.format, RGFormat);
  assert.deepEqual([...map.image.data], [255, 255, 255, 3, 255, 120, 0, 0]);
});

test('the sign and road word shaders find their places in the three.js shader', () => {
  const [sign, road] = letterShaders().children;
  for (const mesh of [sign, road]) {
    const shader = { uniforms: {}, fragmentShader: ShaderLib.standard.fragmentShader, vertexShader: ShaderLib.standard.vertexShader };
    mesh.material.onBeforeCompile(shader);
    assert.ok(!shader.fragmentShader.includes('#include <map_fragment>'));
    if (mesh === sign) {
      assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance *= signColour;') && !shader.fragmentShader.includes('#include <emissivemap_fragment>'));
      assert.equal(shader.uniforms.signBoard.value.length, signBoards.length);
    }
  }
});
