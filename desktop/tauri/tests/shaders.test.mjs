import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shaderSummary, span } from '../scripts/shaders.mjs';

test('겹친 대기와 옆 구간을 따로 센다', () => {
  assert.equal(span([[3, 12], [6, 14], [2, 3], [17, 33], [8, 10], [null, 15], [15, null]], 5, 20), 12);
});

test('첫 준비까지 같은 쌍과 이름만 다른 쌍을 가리고, 뒤의 엮기와 첫 그리기를 분리한다', () => {
  const marks = { '작전 지도 준비 완료': 1, '전투 물체 준비': 2, '전투 셰이더 준비': 20, '전투 평면도 준비 완료': 50, '서울 비행 화면 제출': 55 };
  const events = [{ event: 'ready', marks, now: 60 }, { event: 'timing', sources: 3, made: 3, now: 100 },
    { event: 'codes', rows: [{ id: 1, shape: 1 }, { id: 2, shape: 2, name: '가' }, { id: 3, shape: 2, name: '나' }] },
    { event: 'programs', rows: [3, 5, 70].map((start, i) => ({ start, ms: 1, vertex: { source: 1 }, fragment: { source: i === 1 ? 3 : 2 },
      pending: start, ready: start + 10, first: [start + 19, 2] })) },
    { event: 'waits', rows: [{ start: 16, end: 24 }] }, { event: 'slow', rows: [[22, 'getParameter', 7]] }];
  const { stages, programs, used, pairs, shapes, names } = shaderSummary(events);
  assert.deepEqual([programs, used, pairs, shapes, names], [2, 2, 2, 1, { 가: 1, 나: 1 }]);
  assert.equal(stages[2].pendingMs, 12);
  assert.equal(stages[2].fenceMs, 4);
  assert.equal(stages[3].firstDraws, 2);
  assert.equal(stages[3].held.getParameter, 7);
  assert.equal(stages.at(-1).linked, 1);
  assert.throws(() => shaderSummary(events.slice(0, 3)), /기록/);
});

test('대본은 게임이 보낸 완료 확인과 첫 그리기만 세고 모든 함수를 복구한다', async () => {
  const { readFileSync } = await import('node:fs');
  const { runInNewContext } = await import('node:vm');
  let time = 0, checked = 0, done;
  const events = [];
  class GL {
    createShader() { return {}; }
    shaderSource() {}
    compileShader() { time++; }
    createProgram() { return {}; }
    attachShader() {}
    linkProgram() { time++; }
    getProgramParameter() { time += 5; return ++checked > 1; }
    useProgram() {}
    drawArrays() { time += 6; }
  }
  GL.prototype.VERTEX_SHADER = 1;
  const original = GL.prototype.linkProgram, fetch = () => {};
  const globals = {
    WebGL2RenderingContext: GL, performance: { now: () => time, getEntriesByName: () => [{ startTime: 5 }] },
    URL, location: { href: 'tauri://localhost/game-map/index.html' }, window: { fetch },
    __battle: { rate: 1, renderer: { info: { programs: [], render: {} } } },
    __probe: {
      run(work) { done = work(this); },
      async tell(event, data) { events.push(JSON.parse(JSON.stringify({ event, ...data }))); },
      wait() {}, until() {}, ask() {}, loading: () => ({ now: time }),
      enter() {
        const gl = new GL(), program = gl.createProgram();
        for (const type of [1, 2]) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, '#define SHADER_TYPE Mesh\n#define SHADER_NAME Road\n#define USE_FOG\n' + type);
          gl.compileShader(shader);
          gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        gl.getProgramParameter(program, 0x91b1);
        gl.getProgramParameter(program, 0x91b1);
        gl.useProgram(program);
        gl.drawArrays();
        globals.window.fetch('/game-map/check.bin');
      },
    },
  };
  runInNewContext(readFileSync(new URL('../probe/shaders.js', import.meta.url), 'utf8'), globals);
  await done;
  assert.equal(checked, 2);
  assert.equal(GL.prototype.linkProgram, original);
  assert.equal(globals.window.fetch, fetch);
  const row = type => events.find(entry => entry.event === type)?.rows[0];
  assert.equal(row('codes').name, 'Road');
  assert.equal(row('programs').ready, 13);
  assert.equal(row('programs').checked, 3);
  assert.equal(row('programs').pollMs, 10);
  assert.deepEqual(row('slow').slice(4), [1, null, [1, 3]]);
  assert.deepEqual(row('programs').first, [13, 6, false]);
  assert.equal(row('programs').draws, 1);
  assert.equal(row('programs').vertex.source, 1);
  assert.deepEqual(row('late'), [19, '/game-map/check.bin']);
});
