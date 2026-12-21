import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import sharp from 'sharp';
import { monitorLimits, musicStep } from './assess.mjs';
import tracks from '../../game-mode/src/ui/music-tracks.json' with { type: 'json' };

const track = tracks.find(item => item.title.startsWith('Machinery Force'));
export function isMusicFrame(url) {
  try {
    const { origin, pathname } = new URL(url);
    return !!track && origin === 'https://www.youtube.com' && pathname === '/embed/' + track.videoId;
  } catch { return false; }
}

export function errorType(error) {
  if (/permission policy .*fullscreen/iu.test(error.message)) return 'fullscreen-policy';
  return /^[a-z]{1,40}Error$/iu.test(error.name) ? error.name : 'Error';
}

// Keep only fixed WebGL tokens and counts. Console messages may also contain
// URLs, source labels, driver identifiers and arbitrary page text.
const glMethods = new Map([
  'drawElements', 'drawArrays', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced',
  'drawArraysInstancedANGLE', 'drawElementsInstancedANGLE', 'bindBuffer', 'bufferData', 'bufferSubData',
  'copyBufferSubData', 'getBufferSubData', 'vertexAttribPointer', 'vertexAttribIPointer', 'vertexAttribDivisor',
  'bindVertexArray', 'bindTexture', 'texImage2D', 'texImage3D', 'texSubImage2D', 'texSubImage3D',
  'framebufferTexture2D', 'blitFramebuffer', 'readPixels', 'useProgram', 'linkProgram', 'compileShader',
  'glCreateAndTexStorage2DSharedImageCHROMIUM', 'glBeginSharedImageAccessDirectCHROMIUM',
  'glEndSharedImageAccessDirectCHROMIUM', 'glCopyTextureCHROMIUM', 'glCopySubTextureCHROMIUM'
].map(name => [name.replace(/^gl/u, '').toLowerCase(), name]));

export function graphicsError(text) {
  const code = /\b(?:GL_|WebGL:\s*)(INVALID_(?:OPERATION|VALUE|ENUM|FRAMEBUFFER_OPERATION))\b/iu.exec(text);
  // Chromium can emit a shared-image message without a GL error prefix.
  // Never record the mailbox, texture handle, driver identifier or URL.
  const texture = /\binvalid mailbox name\b/iu.test(text) ? 'invalid-mailbox-name'
    : /\btexture is not a shared image\b/iu.test(text) ? 'texture-not-shared-image'
    : /\bsource texture is not a valid texture object\b/iu.test(text) ? 'invalid-source-texture' : null;
  const failure = code ? 'GL_' + code[1].toUpperCase()
    : /\b(?:CONTEXT_LOST_WEBGL|context lost|lost context)\b/iu.test(text) ? 'CONTEXT_LOST_WEBGL'
    : /\b(?:GL_OUT_OF_MEMORY|out of memory)\b/iu.test(text) ? 'out-of-memory'
    : /\bbuffer is not big\b/iu.test(text) ? 'buffer-too-small'
    : /\b(?:GL_|WebGL:\s*)INVALID_/iu.test(text) ? 'GL_INVALID' : texture ? 'texture-error' : null;
  if (!failure) return null;
  const result = { code: failure };
  if (texture) result.reason = texture;
  // Match the method following the error, not a substring of a URL or user text.
  const detail = code ? text.slice(code.index + code[0].length, code.index + code[0].length + 512) : '';
  const api = /^\s*:\s*(?:gl)?([a-z0-9]{1,64})\s*(?:\(\))?\s*:/iu.exec(detail);
  if (!api && texture) {
    const extension = /(?:^|[\s:])gl([a-z0-9]{1,48}CHROMIUM)\b/iu.exec(text);
    const name = extension && glMethods.get(extension[1].toLowerCase());
    if (name) result.method = name;
  }
  const method = api && glMethods.get(api[1].toLowerCase());
  if (!method) return result;
  result.method = method;
  const reason = detail.slice(api[0].length).trimStart();
  if (/^vertex buffer is (?:not big enough|too small)/iu.test(reason)) result.reason = 'vertex-buffer-too-small';
  else if (/^(?:index|element array) buffer is (?:not big enough|too small)/iu.test(reason)) result.reason = 'index-buffer-too-small';
  else if (/^no (?:valid )?program/iu.test(reason)) result.reason = 'no-program';
  else if (/^no (?:element array |array )?buffer/iu.test(reason)) result.reason = 'no-buffer';
  else if (/^(?:framebuffer is incomplete|incomplete framebuffer)/iu.test(reason)) result.reason = 'incomplete-framebuffer';
  else if (/^(?:attempt to access out of bounds|range out of bounds|buffer overflow)/iu.test(reason)) result.reason = 'out-of-bounds';
  const fetch = /^vertex fetch requires (\d{1,10}), but attribs only supply (\d{1,10})(?=[., ]|$)/iu.exec(reason);
  if (fetch && +fetch[1] <= 0xffffffff && +fetch[2] <= 0xffffffff) {
    result.reason = 'vertex-fetch';
    result.required = +fetch[1];
    result.available = +fetch[2];
  }
  // Only a complete parenthesized list after a known buffer error is eligible.
  const fields = /^(?:vertex|index|element array) buffer is (?:not big enough|too small)(?: for the draw call)?\.?\s*\(([^()]{1,160})\)\.?$/iu.exec(reason);
  if (fields) {
    const parts = fields[1].split(',').map(s => /^\s*(attribute|count|offset|stride|required|available|size)\s*[:=]\s*(\d{1,10})\s*$/iu.exec(s));
    if (parts.every(m => m && +m[2] <= 0xffffffff)) {
      for (const [, name, value] of parts) result[name.toLowerCase()] = +value;
    }
  }
  return result;
}

// Cap individual records, but keep totals and the time range of each
// operation. A burst of console errors must not hide later page exceptions.
export function graphicsCounter(log, elapsed) {
  const groups = new Map();
  let total = 0, overflow = 0;
  return {
    record(text) {
      const event = graphicsError(text);
      if (!event) return false;
      total++;
      const { code, method, reason } = event;
      const key = [code, method, reason].join('/');
      const ms = elapsed();
      let group = groups.get(key);
      if (!group && groups.size < 32) {
        group = { code, method, reason, firstMs: ms, count: 0 };
        groups.set(key, group);
      }
      if (group) { group.count++; group.lastMs = ms; }
      else overflow++;
      if (total <= 35 || group?.count === 1) log('graphics-error', { ...event, ordinal: total });
      return true;
    },
    flush() {
      if (total) log('graphics-counts', { total, overflow, groups: [...groups.values()] });
    }
  };
}

export function distribution(values) {
  if (!values.length) return { count: 0, p95: null, max: null };
  const sorted = [...values].sort((a, b) => a - b);
  return { count: sorted.length, p95: sorted[Math.ceil(sorted.length * .95) - 1], max: sorted.at(-1),
    over250: sorted.filter(x => x > 250).length, over1000: sorted.filter(x => x > 1000).length };
}

export function pixelChange(previous, next) {
  if (!previous || previous.length !== next.length) return null;
  let diff = 0, changed = 0;
  for (let i = 0; i < next.length; i++) {
    const delta = Math.abs(next[i] - previous[i]);
    diff += delta;
    if (delta >= 5) changed++;
  }
  return { mean: diff / next.length, fraction: changed / next.length };
}

export function recorder(output) {
  // Refuse to truncate another run, even after a failed navigation.
  mkdirSync(output);
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const log = (kind, data = {}) => {
    const record = { ms: elapsed(), ...data, kind };
    appendFileSync(join(output, 'events.ndjson'), JSON.stringify(record) + '\n');
    if (['entry','track-chosen','start','fatal','freeze','crash','finish','cleanup','warning','waypoint','ready','interrupted'].includes(kind))
      console.log(JSON.stringify(record));
  };
  const save = report => writeFileSync(join(output, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  return { elapsed, log, save };
}

export async function watch(page, config, store, monitor, cdp) {
  const { elapsed, log } = store;
  let last, lastAt, frameAt, renderAt, changeAt, snapshotAt, hidden, began, previous, stalled, ended = false;
  let previousSample, musicAt, prevNote = 0, failures = 0, samples = 0, changes = 0, musicMoves = 0, contextLoss = 0;
  let imageSince, pageFailures = 0;
  const graphics = graphicsCounter(log, elapsed);
  const failedRequests = new Map();
  const mediaFrames = new WeakMap();
  let mediaSequence = 0;
  const gaps = [], tiles = new Set(), timers = [], running = new Set();
  const screen = async () => {
    // Restrict comparison to the game image. The HUD, clock and player can
    // keep changing on top of a frozen WebGL canvas. Discard the pixels.
    const started = elapsed();
    const bytes = await page.screenshot({ type: 'png', scale: 'css', timeout: 4200,
      clip: { x: 560, y: 312, width: 800, height: 320 } });
    const pixels = await sharp(bytes).resize(96, 40, { fit: 'fill' }).greyscale().raw().toBuffer();
    if (snapshotAt != null && elapsed() - snapshotAt > monitorLimits.pixel) {
      previous = imageSince = undefined;
    }
    const change = pixelChange(previous, pixels);
    previous = pixels;
    snapshotAt = elapsed();
    imageSince ??= snapshotAt;
    if (change?.fraction > .02) { imageSince = changeAt = snapshotAt; changes++; }
    log('pixels', { cost: snapshotAt - started, change, changeAt, lastFrame: last?.lastFrame });
  };
  const poll = (name, every, action, immediate = true) => {
    let busy = false;
    const run = () => {
      if (busy || ended) return;
      busy = true;
      const pending = action().catch(error => {
        if (name === 'pixels') previous = imageSince = undefined;
        if (!ended) log('unavailable', { name, error: error.name });
      }).finally(() => { busy = false; running.delete(pending); });
      running.add(pending);
    };
    if (immediate) run();
    timers.push(setInterval(run, every));
  };
  await page.exposeBinding('__lqObserve', ({ frame }, data) => {
    if (frame !== page.mainFrame() || ended) return;
    const { kind, ...value } = data;
    if (kind === 'context' && value.event === 'webglcontextlost') contextLoss++;
    if (kind === 'visibility') {
      hidden = value.hidden;
      previous = imageSince = previousSample = undefined;
      if (!hidden) frameAt = renderAt = elapsed();
    }
    if (kind === 'sample') {
      const t = elapsed();
      lastAt = t;
      hidden = value.hidden;
      if (last?.frames !== value.frames) frameAt = t;
      if (last?.rendererFrame !== value.rendererFrame) renderAt = t;
      const currentSample = { ms: t, t: value.t, hidden, music: value.music };
      if (musicStep(previousSample, currentSample) === 'advanced') {
        musicAt = t;
        if (began != null) musicMoves++;
      }
      previousSample = currentSample;
      last = value;
      if (began != null) {
        samples++;
        if (value.motion?.tile) tiles.add(value.motion.tile);
        // A batch straddling the boundary is excluded from the drive statistics.
        if (samples > 1 && !value.hidden) gaps.push(...value.gaps);
      }
      if (t - prevNote >= 30000) {
        console.log(JSON.stringify({ ms: t, frame: value.rendererFrame, motion: value.motion, music: value.music,
          clock: value.clock, gaps: distribution(value.gaps) }));
        prevNote = t;
      }
    }
    log(kind, value);
  });
  page.on('crash', () => log('crash', { lastAt, frameAt, renderAt, changeAt }));
  page.on('pageerror', error => {
    failures++;
    if (++pageFailures <= 35) log('page-error', { name: errorType(error), lastAt, renderAt,
      source: error.stack?.match(/[a-z0-9._-]+\.js:\d+:\d+/iu)?.[0] });
  });
  page.on('console', message => {
    if (!ended && graphics.record(message.text())) failures++;
  });
  page.on('response', response => {
    const u = new URL(response.url());
    if (u.origin === config.origin && response.status() >= 400 && u.pathname.startsWith('/game-map/'))
      log('http-error', { type: response.request().resourceType(), status: response.status() });
  });
  page.on('requestfailed', request => {
    const url = new URL(request.url());
    const target = url.origin === config.origin && url.pathname.startsWith('/game-map/') ? 'map' :
      /(^|\.)(youtube\.com|googlevideo\.com)$/u.test(url.hostname) && request.resourceType() === 'media' ? 'media' : null;
    if (!target) return;
    const n = (failedRequests.get(target) ?? 0) + 1;
    failedRequests.set(target, n);
    if (n <= 16) log('request-incomplete', { target, type: request.resourceType() });
  });
  if (monitor) poll('system', 5000, async () => log('system', await monitor.sample()));
  if (cdp) poll('cdp', 5000, async () => log('cdp', await cdp.metrics()));
  // Observe the public embed separately from the map's main thread. The
  // element can contain a pre-roll, so only the game's own matching provider
  // messages count as proof of progress through the requested track.
  if (config.full && config.music) poll('media-clock', 2000, async () => {
    const frame = page.frames().find(f => f.parentFrame() === page.mainFrame() && isMusicFrame(f.url()));
    if (!frame) return;
    if (!mediaFrames.has(frame)) mediaFrames.set(frame, ++mediaSequence);
    const started = elapsed();
    const result = await frame.evaluate(() => {
      const media = document.querySelector('video, audio');
      return media ? { seconds: media.currentTime, paused: media.paused, muted: media.muted,
        ready: media.readyState, ended: media.ended, hidden: document.hidden } : null;
    });
    if (!ended) log('media-clock', { frame: mediaFrames.get(frame), started, age: elapsed() - started, result });
  });
  // This watchdog waits for no browser promise. It continues even when the page,
  // the renderer, screenshots or CDP commands have stopped responding.
  timers.push(setInterval(() => {
    const t = elapsed(), ages = { lastAt, frameAt, renderAt, snapshotAt, changeAt, musicAt, hidden };
    const reason = hidden ? 'hidden' : t - (lastAt ?? 0) > monitorLimits.heartbeat ? 'no-heartbeat'
      : t - (frameAt ?? 0) > monitorLimits.heartbeat ? 'no-raf'
      : renderAt != null && t - renderAt > monitorLimits.heartbeat ? 'no-render'
      : imageSince != null && t - snapshotAt < monitorLimits.pixel && snapshotAt - imageSince >= monitorLimits.still
        ? 'unchanged-samples' : null;
    if (began != null && reason !== stalled) {
      if (reason || stalled) log(reason ? 'freeze' : 'recovered', { reason, ...ages });
      stalled = reason;
    }
    log('watch', ages);
  }, 1000));
  return {
    lastMusic: () => last?.hidden ? undefined : last?.music,
    start() {
      began = elapsed();
      if (config.full) poll('pixels', 10000, screen);
      if (cdp && config.gc) poll('gc-window', 60000, async () => {
        const start = elapsed();
        if (start - began + 10000 >= config.seconds * 1000) return;
        const result = await cdp.trace();
        if (!ended) log('gc-window', { start, ...result });
      });
    },
    summary() {
      return { durationMs: began == null ? 0 : elapsed() - began, samples, frameGapsMs: distribution(gaps),
        lastAt, frameAt, renderAt, snapshotAt, changeAt, musicAt, musicMoves, failures, contextLoss, changes,
        tiles: [...tiles], incomplete: Object.fromEntries(failedRequests), last };
    },
    async stop() {
      if (ended) return;
      ended = true;
      graphics.flush();
      for (const t of timers) clearInterval(t);
      if (running.size) await Promise.race([Promise.allSettled(running), new Promise(resolve => setTimeout(resolve, 1200))]);
    }
  };
}
