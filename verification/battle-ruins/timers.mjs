// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// GPU 질의와 시점은 부분별 비교와 변경 전후 비교에 같은 것을 쓴다.
import assert from 'node:assert/strict';
import { read, save } from './browser.mjs';
import { showFps } from '../fps-meter.mjs';

/** 재는 판에는 게임의 FPS 표시도 함께 켠다. */
export async function timers(page) {
  await page.addInitScript(showFps);
  await page.addInitScript(() => {
    const log = window.__still = { rows: undefined, wait: [], allocated: {}, last: 0 };
    const proto = WebGL2RenderingContext.prototype;
    let now;
    for (const method of ['createBuffer', 'createProgram', 'createShader', 'linkProgram']) {
      const original = proto[method];
      proto[method] = function (...args) {
        if (this === log.gl) {
          if (log.watch) log.allocated[method] = (log.allocated[method] || 0) + 1;
          if (now && method === 'linkProgram') now.p++;
        }
        return original.apply(this, args);
      };
    }
    function count(object, method, triangles) {
      const original = object[method];
      object[method] = function (...args) {
        if (now && (this === log.gl || this === log.multi)) {
          now.d++;
          if (args[0] === 4) now.t += triangles(args);
        }
        return original.apply(this, args);
      };
    }
    count(proto, 'drawElements', a => a[1] / 3);
    count(proto, 'drawArrays', a => a[2] / 3);
    count(proto, 'drawElementsInstanced', a => a[1] / 3 * a[4]);
    count(proto, 'drawArraysInstanced', a => a[2] / 3 * a[3]);
    count(proto, 'drawRangeElements', a => a[3] / 3);
    // 하나의 호출로 보낸 각 하위 목록의 삼각형은 모두 더한다.
    const multi = i => a => {
      let sum = 0;
      for (let j = 0; j < a.at(-1); j++) sum += a[i][a[i + 1] + j];
      return sum / 3;
    };
    const extension = proto.getExtension;
    const seen = new WeakSet();
    proto.getExtension = function (name) {
      const e = extension.call(this, name);
      if (name === 'WEBGL_multi_draw' && e && !seen.has(e)) {
        seen.add(e);
        try {
          count(e, 'multiDrawElementsWEBGL', multi(1));
          count(e, 'multiDrawArraysWEBGL', multi(3));
        } catch (error) { log.md = String(error); }
      }
      return e;
    };
    function drain(gl) {
      while (log.wait.length && gl.getQueryParameter(log.wait[0][0], gl.QUERY_RESULT_AVAILABLE)) {
        const [q, row] = log.wait.shift();
        if (gl.getParameter(log.ext.GPU_DISJOINT_EXT)) log.disjoint = true;
        row.gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(q);
      }
    }
    const frame = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => frame.call(window, time => {
      const gl = log.gl;
      drain(gl);
      if (!log.rows) return callback(time);
      const row = { d: 0, t: 0, p: 0 }, query = log.cpuOnly ? null : gl.createQuery();
      if (!query && !log.cpuOnly) throw Error('GPU 질의를 만들 수 없음');
      const start = performance.now();
      now = row;
      log.track?.begin(row, start);
      if (query) gl.beginQuery(log.ext.TIME_ELAPSED_EXT, query);
      try { return callback(time); }
      finally {
        if (query) gl.endQuery(log.ext.TIME_ELAPSED_EXT);
        now = undefined;
        row.w = performance.now() - start;
        log.track?.end();
        if (row.d) {
          row.gap = start - log.last;
          log.last = start;
          log.pose?.(row);
          log.rows.push(row);
          if (query) log.wait.push([query, row]);
        } else if (query) gl.deleteQuery(query);
      }
    });
  });
}

export async function sample({ skip, take }) {
  const metered = when => { if (document.querySelector('#battle-meter')?.hidden !== false) throw Error('FPS 표시가 꺼져 있음: ' + when); };
  metered('재기 전');
  const L = window.__still, end = performance.now() + (window.__still.phone ? 35000 : 10000);
  if ((!L.ext && !L.cpuOnly) || L.md) throw Error('GPU 시간 또는 일괄 그리기를 읽지 못함 ' + L.md);
  L.disjoint = false;
  L.rows = [];
  while (L.rows.length < skip + take && performance.now() < end) await new Promise(resolve => setTimeout(resolve, 25));
  const rows = L.rows;
  L.rows = undefined;
  while (L.wait.length && performance.now() < end) await new Promise(resolve => setTimeout(resolve, 20));
  if (L.disjoint || L.wait.length) throw Error('GPU 표본을 신뢰할 수 없음');
  metered('재는 동안');
  return rows.slice(skip, skip + take);
}

export function viewpoints(initial, head) {
  const base = read(head) || initial;
  if (!read(head)) save(head, initial);
  assert.deepEqual(initial.canvas, base.canvas);
  assert.equal(initial.gpu, base.gpu);
  assert.ok(Math.hypot(...initial.t.map((v, i) => v - base.t[i])) < .1, '전차 시작 위치가 다름');
  const far = Math.hypot(base.o[0], base.o[2]);
  return Array.from({ length: 6 }, (_, k) => {
    const a = k * Math.PI / 3;
    return [[base.t[0] + Math.sin(a) * far, base.t[1] + base.o[1], base.t[2] + Math.cos(a) * far], [base.t[0], base.t[1] + 6, base.t[2]]];
  });
}
