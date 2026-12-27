// 첫 준비의 WebGL 호출만 잰다. 완료를 알아내려고 따로 기다리거나 그리기를 강제로 끝내지 않는다.
(() => {
  const gl = WebGL2RenderingContext.prototype, restore = [], now = () => performance.now();
  const shaders = new WeakMap(), programs = new WeakMap(), fences = new WeakMap(), contexts = new WeakMap();
  const sources = new Map(), rows = [], waits = [], slow = [], calls = {}, modern = [];
  const requests = [], originalFetch = window.fetch;
  window.fetch = function (resource, ...args) {
    const url = new URL(resource?.url ?? resource, location.href);
    if (!url.pathname.startsWith('/__probe')) requests.push([now(), url.pathname]);
    return originalFetch.call(this, resource, ...args);
  };
  let ids = 0;
  const use = api => {
    if (!contexts.has(api)) contexts.set(api, { id: ++ids });
    return contexts.get(api);
  };
  function time(name, record, subject) {
    const original = gl[name];
    if (!original) return;
    restore.push(() => { gl[name] = original; });
    const stats = calls[name] = { count: 0, ms: 0, peak: 0 };
    gl[name] = function (...args) {
      const start = now(), value = original.apply(this, args), elapsed = now() - start;
      stats.count++;
      stats.ms += elapsed;
      if (stats.peak < elapsed) stats.peak = elapsed;
      const ctx = use(this), { lastDraw, lastLink } = ctx;
      record?.(args, value, start, elapsed, ctx);
      if (elapsed >= 5) slow.push([start, name, elapsed, (subject ? programs.get(args[0]) : ctx.current)?.id, ctx.id, lastDraw, lastLink]);
      return value;
    };
  }
  time('getExtension', ([name], supported, start, ms, ctx) => {
    if (name === 'KHR_parallel_shader_compile') modern.push([ctx.id, Boolean(supported)]);
  });
  time('createShader', ([type], shader) => { if (shader) shaders.set(shader, { stage: type === gl.VERTEX_SHADER ? 'vertex' : 'fragment' }); });
  time('shaderSource', ([shader, text]) => {
    if (!sources.has(text)) sources.set(text, sources.size + 1);
    const entry = shaders.get(shader);
    if (entry) entry.source = sources.get(text);
  });
  time('compileShader', ([shader], _, start, ms) => {
    const entry = shaders.get(shader);
    if (entry) Object.assign(entry, { start, ms });
  });
  time('createProgram', (_, program, start, ms, ctx) => {
    if (program) programs.set(program, { context: ctx.id });
  });
  time('attachShader', ([program, shader]) => {
    const row = programs.get(program), code = shaders.get(shader);
    if (row && code) row[code.stage] = code;
  }, true);
  time('bindAttribLocation', ([program, index, name]) => {
    const row = programs.get(program);
    if (row) (row.bindings ??= []).push([index, name]);
  }, true);
  time('linkProgram', ([program], _, start, ms, ctx) => {
    const row = programs.get(program);
    if (!row) return;
    Object.assign(row, { id: rows.length + 1, start, ms, polls: 0, draws: 0 });
    rows.push(row);
    ctx.lastLink = [row.id, start + ms];
  }, true);
  time('getProgramParameter', ([program, key], result, start, ms) => {
    const row = programs.get(program);
    if (!row) return;
    if (key === 0x91b1) { // COMPLETION_STATUS_KHR
      row.polls++;
      row.pollMs = (row.pollMs ?? 0) + ms;
      row.checked ??= start;
      if (result) row.ready ??= start + ms;
      else row.pending ??= start;
    } else if (key === gl.LINK_STATUS) row.status ??= [start, ms, result];
  }, true);
  time('useProgram', ([program], _, start, ms, ctx) => {
    ctx.current = programs.get(program);
    if (ctx.current) ctx.current.used ??= [start, ms];
  }, true);
  time('bindFramebuffer', ([key, frame], _, start, ms, ctx) => {
    if (key !== gl.READ_FRAMEBUFFER) ctx.offscreen = Boolean(frame);
  });
  for (const name of ['drawElements', 'drawArrays', 'drawRangeElements', 'drawElementsInstanced', 'drawArraysInstanced']) {
    time(name, (_, value, start, ms, ctx) => {
      const row = ctx.current;
      if (!row) return;
      const first = !row.first;
      row.first ??= [start, ms, Boolean(ctx.offscreen)];
      row.draws++;
      if (first) ctx.lastDraw = [row.id, start + ms];
    });
  }
  time('fenceSync', (_, fence, start, ms, ctx) => {
    if (!fence) return;
    const row = { context: ctx.id, start, polls: 0 };
    waits.push(row);
    fences.set(fence, row);
  });
  time('clientWaitSync', ([fence], result, start, ms) => {
    const row = fences.get(fence);
    if (!row) return;
    row.polls++;
    if (result !== gl.TIMEOUT_EXPIRED) { row.end = start + ms; row.result = result; }
  });
  for (const name of ['getActiveAttrib', 'getActiveUniform', 'getAttribLocation', 'getUniformLocation',
    'getUniformBlockIndex', 'getProgramInfoLog']) time(name, null, true);
  for (const name of ['flush', 'finish', 'isContextLost', 'getError', 'getParameter', 'getShaderParameter', 'readPixels',
    'getShaderInfoLog', 'getBufferSubData', 'checkFramebufferStatus', 'bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D',
    'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'compressedTexSubImage2D', 'generateMipmap',
    'blitFramebuffer', 'clear', 'bindVertexArray', 'bindBuffer', 'bindTexture']) time(name);

  __probe.run(async probe => {
    try {
      await probe.enter(true);
      await probe.until('전투 3초', () => __battle.field.clock >= 3);
    } finally {
      window.fetch = originalFetch;
      for (const drop of restore) drop();
      const ready = performance.getEntriesByName('첫 화면 준비 완료', 'mark')[0]?.startTime;
      const late = requests.filter(([at]) => at >= ready);
      const finish = probe.loading();
      const shapes = new Map();
      const codes = Array.from(sources, ([text, id]) => {
        const value = key => text.match(new RegExp('^#define ' + key + '[ \\t]+([^\\r\\n]*)', 'm'))?.[1]?.trim();
        const shape = text.replace(/^#define SHADER_NAME[^\n]*$/gm, '');
        if (!shapes.has(shape)) shapes.set(shape, shapes.size + 1);
        return { id, shape: shapes.get(shape), size: text.length, name: value('SHADER_NAME'), type: value('SHADER_TYPE'),
          flags: [...text.matchAll(/^#define ((?:USE_|NUM_|SHADOWMAP_TYPE_)[^\n]+)/gm)].map(found => found[1]) };
      });
      await probe.tell('timing', { ...finish, calls, modern, made: rows.length, sources: codes.length, shapes: shapes.size, late: late.length });
      for (const [event, list] of Object.entries({ codes, programs: rows, waits, slow, late })) {
        for (let i = 0; i < list.length; i += 32) await probe.tell(event, { rows: list.slice(i, i + 32) });
      }
    }
    __battle.rate = -1;
    await probe.wait(1000);
    const { info } = __battle.renderer;
    await probe.tell('scene', { memory: info.memory, programs: info.programs.length, calls: info.render.calls, triangles: info.render.triangles });
    await probe.ask('snapshot/shaders');
    __battle.rate = 1;
  });
})();
