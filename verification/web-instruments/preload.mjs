// Playwright serializes this function. Keep the game and provider frames independent.
export function instrumentPage({ full, origin }) {
  if (window.top !== window || location.origin !== origin) return;
  const now = () => performance.now();
  const report = (kind, data) => {
    try { window.__lqObserve({ kind, t: now(), hidden: document.hidden, ...data }).catch(() => {}); }
    catch { /* Navigation may have disposed the binding. */ }
  };
  let previous, lastFrame, renderedAt, rendererFrame, frames = 0, gaps = [], hiddenAt;
  function animate() {
    const at = now();
    if (!document.hidden) {
      if (previous !== undefined && gaps.length < 2048) gaps.push(Math.round((at - previous) * 100) / 100);
      frames++;
      previous = lastFrame = at;
      if (full) {
        const frame = window.__battle?.renderer?.info?.render?.frame;
        if (frame !== rendererFrame) {
          rendererFrame = frame;
          renderedAt = at;
          if (window.lapSurface) {
            try { window.lapSurface(at); }
            catch (e) {
              report('sample-error', { name: e.name });
              window.lapSurface = undefined;
            }
          }
        }
      }
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
  for (const name of ['visibilitychange', 'pagehide', 'pageshow', 'freeze', 'resume']) {
    (name === 'visibilitychange' || name === 'freeze' || name === 'resume' ? document : window).addEventListener(name, e => {
      previous = undefined;
      if (document.hidden && hiddenAt == null) hiddenAt = now();
      report('visibility', { event: name, persisted: e.persisted, frames, lastFrame, renderedAt, hiddenAt });
      if (!document.hidden) hiddenAt = undefined;
    });
  }
  const resources = {}, contexts = [], unsupported = [];
  let audio = null, player, playerFrame, lost = 0, restored = 0, longTasks = 0, longestTask = 0;
  if (full) {
    const errors = new Set();
    const exception = (event, error) => {
      const name = /^[A-Za-z]{1,40}Error$/u.test(error?.name) ? error.name : 'Error';
      if (errors.has(name) || errors.size > 24) return;
      errors.add(name);
      report('exception', { event, name, lastFrame, renderedAt });
    };
    window.addEventListener('error', e => exception('error', e.error));
    window.addEventListener('unhandledrejection', e => exception('rejection', e.reason));
    for (const event of ['webglcontextlost', 'webglcontextrestored']) document.addEventListener(event, () => {
      if (event === 'webglcontextlost') lost++; else restored++;
      report('context', { event, lost, restored, lastFrame, renderedAt });
    }, true);
    try {
      if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) throw Error();
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          longTasks++;
          longestTask = Math.max(longestTask, entry.duration);
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch { unsupported.push('longtask'); }

    // Only weak keys and scalar counts. An API delete, a disconnected edge and a
    // reclaimed JS wrapper have different meanings. None measures driver bytes.
    const registry = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(counter => counter.collected++) : null;
    if (!registry) unsupported.push('FinalizationRegistry');
    const owned = new WeakMap(), wrapped = new WeakSet();
    function created(object, type) {
      if (!object || owned.has(object)) return;
      const counter = resources[type] ??= { created: 0, released: 0, collected: 0, peak: 0 };
      counter.created++;
      counter.peak = Math.max(counter.peak, counter.created - counter.released - counter.collected);
      owned.set(object, counter);
      registry?.register(object, counter, object);
    }
    function released(object) {
      const counter = owned.get(object);
      if (!counter) return;
      owned.delete(object);
      registry?.unregister(object);
      counter.released++;
    }
    function hook(proto, name, after) {
      if (!proto || typeof proto[name] !== 'function' || wrapped.has(proto[name])) return;
      try {
        const original = proto[name];
        const wrapper = function (...args) {
          const result = Reflect.apply(original, this, args);
          try { after(this, result, args); } catch { /* Never change the native result. */ }
          return result;
        };
        proto[name] = wrapper;
        wrapped.add(wrapper);
      } catch { unsupported.push(name); }
    }
    for (const Class of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      for (const type of ['Buffer','Texture','Program','Framebuffer','Renderbuffer','Shader','VertexArray','Query']) {
        hook(Class?.prototype, 'create' + type, (_, result) => created(result, 'gl' + type));
        hook(Class?.prototype, 'delete' + type, (_, result, args) => released(args[0]));
      }
      hook(Class?.prototype, 'fenceSync', (_, result) => created(result, 'glSync'));
      hook(Class?.prototype, 'deleteSync', (_, result, args) => released(args[0]));
    }

    const count = audio = { connected: 0, disconnected: 0, started: 0, stopped: 0, ended: 0, plays: 0, pauses: 0, emptied: 0 };
    const base = window.BaseAudioContext?.prototype;
    for (const proto of [base, window.AudioContext?.prototype, window.OfflineAudioContext?.prototype]) {
      if (!proto) continue;
      for (const name of Object.getOwnPropertyNames(proto).filter(n => n.startsWith('create'))) {
        hook(proto, name, (_, result) => created(result, 'audio' + name.slice(6)));
      }
    }
    hook(window.AudioNode?.prototype, 'connect', () => count.connected++);
    hook(window.AudioNode?.prototype, 'disconnect', () => count.disconnected++);
    for (const proto of [window.AudioScheduledSourceNode, window.AudioBufferSourceNode, window.OscillatorNode, window.ConstantSourceNode]) {
      hook(proto?.prototype, 'start', source => {
        count.started++;
        source.addEventListener('ended', () => { count.ended++; }, { once: true });
      });
      hook(proto?.prototype, 'stop', () => count.stopped++);
    }
    function trackContext(ctx, type) {
      created(ctx, type);
      if (typeof WeakRef === 'function') contexts.push(new WeakRef(ctx));
      ctx.addEventListener('statechange', () => {
        if (ctx.state === 'closed') released(ctx);
        report('audio-state', { type, state: ctx.state, time: ctx.currentTime });
      });
    }
    function construct(name, handler) {
      const Native = window[name];
      if (!Native) return;
      try {
        window[name] = new Proxy(Native, {
          construct(target, args, newTarget) {
            const result = Reflect.construct(target, args, newTarget);
            try { handler(result, name); } catch { /* Keep construction transparent. */ }
            return result;
          }
        });
      } catch { unsupported.push(name); }
    }
    for (const name of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) construct(name, trackContext);
    for (const name of ['AudioWorkletNode', 'GainNode', 'AudioBufferSourceNode', 'OscillatorNode']) construct(name, created);
    const media = element => created(element, 'mediaElement');
    construct('Audio', media);
    hook(Document.prototype, 'createElement', (_, element, args) => {
      if (args[0] === 'audio' || args[0] === 'video') media(element);
    });
    for (const [name, key] of [['play','plays'], ['pause','pauses'], ['emptied','emptied']]) {
      document.addEventListener(name, e => {
        if (e.target instanceof HTMLMediaElement) { media(e.target); count[key]++; }
      }, true);
    }
  }
  let generation = 0, seek = 0;
  function observePlayer() {
    document.addEventListener('input', e => {
      if (e.target?.matches?.('.music-timeline input')) seek++;
    }, true);
    document.addEventListener('click', e => {
      if (e.target?.closest?.('.music-player [data-do=restart], .music-list button, .music-player [data-do=next]')) seek++;
    }, true);
    // Source validation mirrors the public player's own message handler.
    // Store only playback numbers, not the provider payload or identifiers.
    window.addEventListener('message', e => {
      if (e.origin !== 'https://www.youtube.com' || typeof e.data !== 'string') return;
      const frame = document.querySelector('.music-engine iframe');
      if (!frame || e.source !== frame.contentWindow) return;
      try {
        const data = JSON.parse(e.data);
        const info = data.event === 'onStateChange' ? { playerState: data.info } : data.info;
        if (playerFrame !== frame.contentWindow) {
          generation++;
          playerFrame = frame.contentWindow;
          player = undefined;
        }
        if (data.event === 'onError') report('player-error', { code: Number(data.info), lastTime: player?.seconds });
        if (!info || typeof info !== 'object') return;
        player ??= {};
        if (Number.isFinite(info.currentTime)) {
          player.seconds = info.currentTime;
          player.measuredAt = now();
        }
        if (Number.isFinite(info.playerState)) player.state = info.playerState;
        if (typeof info.muted === 'boolean') player.muted = info.muted;
      } catch { /* Not a player update. */ }
    });
  }
  observePlayer();

  function sample() {
    const b = window.__battle, r = b?.renderer, dock = document.querySelector('.music-player');
    const range = dock?.querySelector('.music-timeline input');
    const iframe = dock?.querySelector('.music-engine iframe');
    if (!iframe || iframe.contentWindow !== playerFrame) player = playerFrame = undefined;
    const music = {
      playing: dock?.dataset.playing === 'true', iframe: !!iframe,
      machinery: dock?.querySelector('.music-title')?.textContent?.includes('Machinery Force'),
      seconds: range ? Number(range.value) : null, generation, seek, player
    };
    const batch = gaps;
    gaps = [];
    const m = { frames, lastFrame, rendererFrame: r?.info?.render?.frame, renderedAt,
      clock: b?.field?.clock, tick: b?.field?.tick, rate: b?.rate ?? 1, gaps: batch, music,
      manual: b?.field?.driven?.(), inputBlocked: !!document.querySelector('#battle-command[data-paused]'),
      sunTime: document.querySelector('#timeline .time-now span')?.textContent,
      sunSpeed: document.querySelector('#timeline .time-speed')?.textContent,
      sunMoving: document.querySelector('#timeline')?.dataset.playing };
    if (full) {
      const devices = [];
      for (let i = contexts.length - 1; i >= 0; i--) {
        const c = contexts[i].deref();
        if (!c) contexts.splice(i, 1);
        else devices.push({ state: c.state, seconds: c.currentTime, rate: c.sampleRate });
      }
      Object.assign(m, { audio, devices, resources, lost, restored, longTasks, longestTask,
        renderer: r && { ...r.info.memory, programs: r.info.programs?.length, calls: r.info.render.calls,
          lost: r.getContext().isContextLost(), width: r.domElement.width, height: r.domElement.height },
        tiles: b?.field?.tiles?.size,
        mediaElements: document.querySelectorAll('video,audio').length });
      // The HUD keeps the previous label during a crossfade. Its entire
      // textContent joins the old and new names and can omit the next stop.
      const place = document.querySelector('#battle-destination:not([hidden])');
      const next = place?.querySelector('.battle-next:not([hidden])');
      const rangeText = next?.querySelector('.battle-range')?.textContent?.trim();
      m.destination = place?.querySelector('.battle-here')?.textContent?.trim().slice(0, 32);
      m.nextStop = next?.querySelector('.battle-goal')?.textContent?.trim().slice(0, 32);
      if (/^\d{1,4}\.\dkm$/u.test(rangeText)) m.remainingKm = Number(rangeText.slice(0, -2));
    }
    const value = b?.view?.tank;
    if (value && b.world?.frame?.at) {
      const tile = b.world.frame.at(value.x, value.z);
      const entry = b.field.tiles.get(tile);
      // Game-local motion only. Compare routes even in the minimal baseline.
      m.motion = { tile, x: Math.round(value.x), z: Math.round(value.z), built: entry?.state === 'built',
        state: entry?.state, arriving: !!entry?.arriving, warmed: !!entry?.flightWarmed,
        children: entry?.group?.children?.length, pending: entry?.tasks?.length,
        displayed: entry?.group?.visible, targetBuilt: b.field.tiles.get('-19_7')?.state === 'built',
        heading: b.tankRoot?.rotation?.y };
      if (full) {
        if (window.lapTrail?.surface) m.surface = window.lapTrail.surface;
        if (entry?.group) {
          let visible = 0;
          for (const child of entry.group.children) if (child.visible) visible++;
          m.motion.visibleChildren = visible;
        }
        // CPU-side uniform values only. Never force a GPU readback here.
        const far = b.world.scene?.getObjectByName('Far buildings');
        if (far && r?.properties?.has?.(far.material)) {
          const uniforms = r.properties.get(far.material).uniforms;
          const corner = uniforms?.farCellCorner?.value, mask = uniforms?.farCells?.value;
          const cellSize = uniforms?.farCellSize?.value;
          if (corner && Number.isInteger(mask) && Number.isFinite(cellSize) && cellSize > 0) {
            const i = Math.floor((value.x - corner.x) / cellSize), j = Math.floor((value.z - corner.y) / cellSize);
            m.far = { enabled: far.visible && far.parent?.visible, mask, cellSize,
              centerCovered: i >= 0 && i < 5 && j >= 0 && j < 5 ? !!(mask & (1 << (5 * j + i))) : null };
          }
        }
      }
    }
    report('sample', m);
  }
  report('init', { unsupported, timeOrigin: performance.timeOrigin });
  setInterval(() => {
    try { sample(); } catch (e) { report('sample-error', { name: e.name }); }
  }, 1000);
}
