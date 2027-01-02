// 타우리 앱, WebKit, Chrome 에 똑같이 들어가는 검사 대본의 앞부분. 화면이 열리기 전에 돈다.
(() => {
  const begun = Date.now();
  async function post(body, path = '/__probe') {
    const response = await fetch(path, { method: 'POST', body });
    if (!response.ok) throw new Error(path + ' 응답 ' + response.status);
  }
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const probe = window.__probe = {
    errors: [], lost: 0, frames: undefined, mark: '', draws: 0, links: 0, wait, drawn: undefined,
    tell: (event, facts = {}) => post(JSON.stringify({ event, at: Date.now(), ...facts })),
    async ask(command, body = '') {
      await post(body, '/__probe/' + command);
      if (command.startsWith('snapshot/')) await probe.tell('snapshot', { name: command.slice(9), width: innerWidth, height: innerHeight, scale: devicePixelRatio });
    },
    async until(name, test, seconds = 90) {
      for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(50)) { const found = await test(); if (found) return found; }
      throw new Error('기다리다 멈춤: ' + name);
    },
    async run(work) {
      await probe.tell('open', { begun, path: location.pathname + location.search });
      try { await work(probe); } catch (error) { await probe.tell('failed', { message: (String(error) + '\n' + (error?.stack ?? '')).slice(0, 800) }); }
      await probe.tell('done', { errors: probe.errors, lost: probe.lost });
    },
  };
  addEventListener('error', event => { if (event.message && !/^ResizeObserver loop/.test(event.message)) probe.errors.push(event.message.slice(0, 300)); });
  addEventListener('unhandledrejection', event => probe.errors.push('거절 ' + String(event.reason?.stack ?? event.reason).slice(0, 300)));
  addEventListener('securitypolicyviolation', event => probe.errors.push('정책 ' + event.violatedDirective + ' ' + event.blockedURI));
  addEventListener('webglcontextlost', () => probe.lost++, true);
  const { error } = console;
  console.error = (...words) => { probe.errors.push(words.map(String).join(' ').slice(0, 300)); error(...words); };

  // 스피커로 나가는 마지막 길에만 0을 곱한다. 소리를 푸는 일과 섞는 일은 그대로 돈다.
  const { connect, disconnect } = AudioNode.prototype, silent = new WeakMap();
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
    if (!silent.has(to)) { const gain = to.context.createGain(); gain.gain.value = 0; connect.call(gain, to); silent.set(to, gain); }
    connect.call(this, silent.get(to), ...rest);
    return to;
  };
  AudioNode.prototype.disconnect = function (...args) { if (silent.has(args[0])) args[0] = silent.get(args[0]); return disconnect.apply(this, args); };
  const { play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };

  const GL = WebGL2RenderingContext.prototype;
  for (const name of ['drawElements', 'drawArrays', 'drawRangeElements', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const draw = GL[name];
    GL[name] = function (...args) { probe.draws++; return draw.apply(this, args); };
  }
  const { linkProgram } = GL, { mark } = performance, linked = {};
  performance.mark = (name, ...rest) => { linked[name] ??= probe.links; return mark.call(performance, name, ...rest); };
  GL.linkProgram = function (program) { probe.links++; return linkProgram.call(this, program); };

  // 한 장마다 [간격, 일한 시간, 그리기 수, 새로 엮은 셰이더 수, 구간]
  const raf = window.requestAnimationFrame;
  let shown, row, last;
  window.requestAnimationFrame = work => raf.call(window, time => {
    if (time !== shown) {
      shown = time;
      row = probe.frames && last !== undefined ? [time - last, 0, 0, 0, probe.mark] : undefined;
      if (row) probe.frames.push(row);
      last = time;
    }
    const mine = row, from = performance.now(), { draws, links } = probe;
    try { return work(time); } finally {
      if (mine) { mine[1] += performance.now() - from; mine[2] += probe.draws - draws; mine[3] += probe.links - links; }
      if (probe.drawn && probe.draws > draws) probe.drawn();
    }
  });
  document.addEventListener('visibilitychange', () => { last = undefined; });

  const at = (list, part) => +list[Math.min(list.length - 1, Math.floor(list.length * part))].toFixed(2);
  /** 구간 하나의 값. 그리기가 없는 장과, 셰이더를 엮은 장과 그 뒤 30장은 뺀다. */
  probe.summary = mark => {
    const all = probe.frames.filter(row => row[4] === mark), kept = [];
    let skip = 0, linked = 0;
    for (const row of all) { if (row[3]) { skip = 31; linked++; } if (skip) { skip--; continue; } if (row[2]) kept.push(row); }
    if (!kept.length) return { mark, frames: all.length, kept: 0, linked };
    const gaps = kept.map(row => row[0]).sort((a, b) => a - b), works = kept.map(row => row[1]).sort((a, b) => a - b);
    return { mark, frames: all.length, kept: kept.length, linked, gap: at(gaps, .5), gap95: at(gaps, .95), gap99: at(gaps, .99), worst: at(gaps, 1),
      over17: gaps.filter(gap => gap > 17.7).length, over25: gaps.filter(gap => gap > 25).length,
      work: at(works, .5), work95: at(works, .95), work99: at(works, .99), draws: at(kept.map(row => row[2]).sort((a, b) => a - b), .5) };
  };
  /** 전투를 그리는 화면. */
  probe.canvas = () => document.getElementById('gl');
  /** 다음에 그린 그림. 그린 바로 그 일 안에서 읽어야 화면이 비지 않는다. */
  probe.picture = async name => {
    const blob = await new Promise(done => { probe.drawn = () => { probe.drawn = undefined; probe.canvas().toBlob(done, 'image/png'); }; });
    await post(await blob.arrayBuffer(), '/__probe/picture/' + name); // WKWebView 는 앱 안 주소로 가는 Blob 본문을 비워 보낸다
  };
  /** 자바스크립트 셈 한 벌의 가장 빠른 시간(ms). 가속이 꺼지면 수십 배 는다. */
  probe.speed = () => {
    const data = new Float64Array(4096), turn = () => { let sum = 0; for (let k = 0; k < 400; k++) for (let i = 0; i < data.length; i++) { data[i] = data[i] * .5 + (i ^ k); sum += data[i]; } return sum; };
    let best = Infinity;
    for (let i = 0; i < 6; i++) { const from = performance.now(); for (let k = 0; k < 20; k++) turn(); best = Math.min(best, (performance.now() - from) / 20); } // WebKit 의 시계는 1ms 단위다
    return best;
  };
  probe.facts = () => {
    const gl = document.createElement('canvas').getContext('webgl2', { antialias: true }), info = gl.getExtension('WEBGL_debug_renderer_info');
    const video = document.createElement('video'), facts = { agent: navigator.userAgent, secure: isSecureContext, subtle: Boolean(crypto.subtle), uuid: Boolean(crypto.randomUUID), worker: typeof Worker, offscreen: typeof OffscreenCanvas,
      inside: [innerWidth, innerHeight], ratio: devicePixelRatio, cores: navigator.hardwareConcurrency, wasm: typeof WebAssembly, isolated: self.crossOriginIsolated, gpu: Boolean(navigator.gpu),
      sound: Object.fromEntries(['audio/ogg; codecs=vorbis', 'audio/ogg; codecs=opus', 'audio/mp4; codecs=mp4a.40.2', 'audio/mpeg'].map(type => [type, video.canPlayType(type)])),
      renderer: gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), version: gl.getParameter(gl.VERSION), extensions: gl.getSupportedExtensions().sort(),
      texture: gl.getParameter(gl.MAX_TEXTURE_SIZE), layers: gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS), units: gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS), samples: gl.getParameter(gl.MAX_SAMPLES), antialias: gl.getParameter(gl.SAMPLES), speed: +probe.speed().toFixed(2) };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return facts;
  };
  /** 여는 동안의 표식과, 받은 파일의 수·크기·걸린 시간. */
  const asked = { count: 0, bytes: 0, waited: 0, open: 0, most: 0, busy: 0, since: 0 }, { fetch: get } = window;
  window.fetch = async (...args) => {
    if (String(args[0]).includes('/__probe')) return get(...args);
    const from = performance.now();
    if (!asked.open++) asked.since = from;
    asked.count++; asked.most = Math.max(asked.most, asked.open);
    try { const response = await get(...args); asked.bytes += Number(response.headers.get('content-length')) || 0; return response; } finally { const now = performance.now(); asked.waited += now - from; if (!--asked.open) asked.busy += now - asked.since; }
  };
  probe.loading = () => ({ links: probe.links, linked, now: Math.round(performance.now()), files: { count: asked.count, mb: Math.round(asked.bytes / 1e6), most: asked.most, meanMs: +(asked.waited / asked.count).toFixed(1), busyMs: Math.round(asked.busy) }, marks: Object.fromEntries(performance.getEntriesByType('mark').map(({ name, startTime }) => [name, Math.round(startTime)])) });
  /** 투입을 눌러 전투가 보일 때까지. 단계마다 시각을 알리고 고른 길의 이름을 돌려준다. 게임이 화면에 보이는 것만 읽는다.
   * 앱은 투입을 누르면 새 창에서 전투 페이지를 열고 이 창을 닫으며, 대본은 새 창에서 처음부터 다시 돈다. */
  probe.enter = async (trace = false) => {
    const look = selector => document.querySelector(selector), mark = 'probe-entered';
    const page = await probe.until('화면', () => document.body?.dataset.page, 120);
    if (page !== 'battle') {
      if (sessionStorage.getItem(mark)) throw new Error('전투가 첫 화면으로 돌아왔습니다.');
      const button = await probe.until('투입 단추', () => look('#boot:not([hidden]):not([data-loading]) [data-entry=battle]'), 120);
      await probe.tell('ready', probe.loading());
      if (trace && (location.protocol === 'tauri:' || location.hostname === 'tauri.localhost')) await probe.ask('trace');
      sessionStorage.setItem(mark, '1');
      button.click();
      await probe.until('전투 창', () => false, 60); // 새 창이 열리면 이 창은 닫힌다.
    }
    const go = await probe.until('출발 단추', () => look('.argos-operation[open] [data-go]:enabled'), 90);
    const plan = look('.argos-operation[open] [data-plan][aria-pressed=true]')?.dataset.plan;
    await probe.tell('plan', { plan });
    go.click();
    await probe.until('전투', () => {
      if (look('#overlay[data-error]')) throw new Error('전투가 열리지 않았습니다: ' + look('#overlay').textContent.slice(0, 200));
      return document.body.hasAttribute('data-battle') && look('#boot')?.hidden !== false && look('#overlay')?.hidden &&
        look('#battle-hud')?.hidden === false && look('#battle-pause:enabled') && !look('.argos-operation[open]');
    }, 150);
    const canvas = probe.canvas(), gl = canvas.getContext('webgl2');
    await probe.tell('battle', { canvas: [canvas.width, canvas.height], buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], samples: gl.getParameter(gl.SAMPLES) });
    return plan;
  };
  /** 화면을 끌어 시선을 돌린다. 게임이 받는 포인터 사건을 그대로 보낸다. `yaw()` 는 부르는 대본이 읽는 시선의 방위다. */
  probe.swing = async (times, rise, yaw) => {
    const canvas = probe.canvas(), x = innerWidth / 2, y = innerHeight * .52, reach = innerWidth * .18;
    const send = (type, clientX, clientY) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX, clientY }));
    let side = 1, turned = 0;
    for (let i = 0; i < times; i++) {
      const from = yaw();
      send('pointermove', x - side * reach, y); send('pointerdown', x - side * reach, y);
      for (let k = 1; k <= 8; k++) { await wait(8); send('pointermove', x - side * reach + side * k * reach / 4, y + (i ? 0 : rise * k / 8)); }
      send('pointerup', x + side * reach, y);
      if (i % 3 === 2) side = -side;
      await wait(1100);
      turned += Math.abs(Math.atan2(Math.sin(yaw() - from), Math.cos(yaw() - from)));
    }
    return +turned.toFixed(2);
  };
})();
