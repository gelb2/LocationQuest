// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
// 문서가 시작되기 전에 설치한다. 초기화와 전투를 분리하고 전투 시간에는 계측기를 다시 끄지 않는다.
export function installMeter() {
  let run, warm = 0, stopped = false;
  const contexts = new Set(), playing = new Set();
  function hit(label) {
    if (run) run.events[label] = (run.events[label] ?? 0) + 1;
  }
  window.__lqAllocation = (location, kind) => {
    if (run) hit(kind + ' ' + location);
    else if (!stopped) warm++;
  };
  function wrap(proto, method, start) {
    const original = proto[method];
    proto[method] = function(...args) {
      start.call(this, ...args);
      return Reflect.apply(original, this, args);
    };
  }
  for (const method of ['setItem', 'removeItem', 'clear']) wrap(Storage.prototype, method, function(key) {
    hit((this === localStorage ? 'localStorage.' : 'sessionStorage.') + method + ' ' + (key ?? ''));
  });
  if (window.IDBFactory) for (const key of ['open', 'deleteDatabase']) wrap(IDBFactory.prototype, key, () => hit('indexedDB.' + key));
  const traced = new Map();
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const C = window[name];
    if (!C) continue;
    if (!traced.has(C)) {
      wrap(C.prototype, 'close', function() { hit('context.close'); contexts.delete(this); });
      traced.set(C, new Proxy(C, {
        construct(target, args, ctor) {
          const ctx = Reflect.construct(target, args, ctor);
          contexts.add(ctx);
          hit('context.new');
          return ctx;
        },
      }));
    }
    window[name] = traced.get(C);
  }
  function ended(e) { playing.delete(e.currentTarget); }
  for (const C of [window.AudioBufferSourceNode, window.OscillatorNode, window.ConstantSourceNode]) {
    if (!C) continue;
    wrap(C.prototype, 'start', function() {
      playing.add(this);
      this.addEventListener('ended', ended, { once: true });
      if (run) { run.starts++; run.maximum = Math.max(run.maximum, playing.size); }
    });
  }
  function snapshot() {
    const { renderer, scene, world, field, audioInventory } = window.__battle;
    const { geometries, textures } = renderer.info.memory;
    return { ms: performance.now(), tick: field.tick, clock: field.clock, geometries, textures,
      battleChildren: scene.children.length, worldChildren: world.scene.children.length,
      audioContexts: contexts.size, audioState: [...contexts].map(c => c.state),
      nodes: playing.size, sound: audioInventory() };
  }
  function pools() {
    const b = window.__battle, f = b.field;
    return { projectiles: b.projectileInventory(), ordnance: b.ordnanceInventory(), effects: b.effectInventory(),
      wrecks: b.wreckInventory(), stock: b.units.inventory(), roads: f.streetPoolCounts(),
      cuts: f.cutCounts(), points: f.cutPointCounts(), batches: b.batches.inventory(), queue: f.queue.counts() };
  }
  function texturesInUse() {
    const { renderer, world, scene } = window.__battle;
    const seen = new Set(), result = {};
    function read(m, name) {
      if (!m || seen.has(m)) return;
      seen.add(m);
      for (const key in m) {
        const t = m[key]?.value ?? m[key];
        if (!t?.isTexture || !renderer.properties.has(t)) continue;
        if (renderer.properties.get(t).__webglTexture) result[t.id] = [name, key, t.name, t.image?.width, t.image?.height];
      }
    }
    function visit(o) {
      const m = o.material;
      if (m) {
        read(m, o.name || m.name || m.type);
        read(m.uniforms, o.name || m.name || m.type);
      }
    }
    world.scene.traverse(visit);
    scene.traverse(visit);
    return result;
  }
  function sample() {
    if (!run) return;
    const { renderer, scene, world, field } = window.__battle;
    const { geometries, textures } = renderer.info.memory;
    if (run.lastGeo !== geometries || run.lastTex !== textures || run.lastBattle !== scene.children.length ||
      run.lastWorld !== world.scene.children.length || field.clock >= run.next) {
      run.chart.push([Math.round(performance.now() - run.from.ms), field.tick, geometries, textures, scene.children.length, world.scene.children.length, playing.size]);
      run.next = field.clock + 1;
      run.lastGeo = geometries;
      run.lastTex = textures;
      run.lastBattle = scene.children.length;
      run.lastWorld = world.scene.children.length;
    }
    requestAnimationFrame(sample);
  }
  window.hotpathMeter = {
    snapshot,
    begin() {
      if (run || !warm || stopped) throw Error('계측 빌드 누락 또는 전투 중 측정 구간 변경');
      const { scene, world } = window.__battle;
      let root = scene;
      while (root && !Object.hasOwn(root, 'removeFromParent')) root = Object.getPrototypeOf(root);
      if (!root) throw Error('Object3D 검사 미설치');
      for (const method of ['add', 'remove']) {
        wrap(root, method, function(item) {
          if (run) {
            const tag = 'graph.' + method + ' ' + (this.name || this.type) + '/' + (item?.name || item?.type);
            if (!run.events[tag] && Object.keys(run.traces).length < 32) run.traces[tag] = new Error().stack.slice(0,600);
            hit(tag);
          }
        });
        for (const [key, target] of [['battle', scene], ['world', world.scene]]) {
          wrap(target, method, () => hit('scene.' + method + ' ' + key));
        }
      }
      const b = window.__battle;
      const gl = b.renderer.getContext();
      const gpu = [];
      wrap(gl, 'createTexture', function() {
        if (run && gpu.length < 10) gpu.push([b.field.tick, new Error().stack?.slice(0, 760)]);
      });
      const present = texturesInUse();
      run = { present, poolsBefore: pools(), gpu, from: snapshot(), warm, chart: [], events: {}, traces: {}, maximum: playing.size, starts: 0 };
      sample();
      return run.from;
    },
    finish() {
      if (!run) throw Error('전투 측정이 시작되지 않았습니다.');
      const result = { ...run, to: snapshot() };
      run = undefined;
      result.poolsAfter = pools();
      result.addedImages = Object.entries(texturesInUse()).filter(([id]) => !result.present[id]);
      delete result.present;
      stopped = true;
      return result;
    },
  };
}

export function changes(report) {
  const { from, to, events } = report;
  const count = re => Object.entries(events).reduce((s, [k,v]) => s + (re.test(k) ? v : 0), 0);
  const deltas = Object.fromEntries(['geometries','textures','battleChildren','worldChildren'].map(k => [k, to[k] - from[k]]));
  return { seconds: (to.ms - from.ms) / 1000, ticks: to.tick - from.tick,
    new: count(/^new /), clone: count(/^clone /),
    sceneAdd: count(/^scene\.add /), sceneRemove: count(/^scene\.remove /),
    graphAdd: count(/^graph\.add /), graphRemove: count(/^graph\.remove /),
    ...deltas, setItem: count(/^localStorage\.setItem /), storage: count(/^(?:localStorage|sessionStorage|indexedDB)\./),
    newContext: count(/^context\.new/), closeContext: count(/^context\.close/),
    audioStarts: report.starts, peak: report.maximum, limit: to.sound.limit, cooldownMs: to.sound.cooldownMs };
}
