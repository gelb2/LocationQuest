// The thresholds come from the probe cadence, not from a product specification.
// Heartbeats run every second, images every ten seconds. A missing observation
// cannot establish that an image or a song was stationary.
export const monitorLimits = Object.freeze({ sample: 2500, heartbeat: 4000, pixel: 15000, still: 35000 });

export function musicStep(a, b) {
  if (!a || !b || a.hidden || b.hidden || !(b.ms > a.ms) || b.ms - a.ms > monitorLimits.sample) return 'unmeasured';
  for (const value of [a, b]) {
    const m = value.music;
    if (!m || typeof m.playing !== 'boolean' || typeof m.iframe !== 'boolean') return 'unmeasured';
    if (!m.iframe || !m.playing) return 'stopped';
    if (m.machinery !== true) return 'other-track';
    const p = m.player;
    if (!p || ![p.seconds, p.measuredAt, p.state, value.t].every(Number.isFinite)
        || value.t < p.measuredAt || value.t - p.measuredAt > monitorLimits.sample) return 'unmeasured';
    if (p.state !== 1 || p.muted === true) return 'stopped';
  }
  const before = a.music.player, after = b.music.player;
  if (a.music.generation !== b.music.generation || a.music.seek !== b.music.seek) return 'transition';
  const dt = (after.measuredAt - before.measuredAt) / 1000;
  const delta = after.seconds - before.seconds;
  if (!(dt > 0) || dt > monitorLimits.sample / 1000) return 'unmeasured';
  if (delta < 0) return 'rewind';
  if (delta === 0) return 'still';
  // The app asks for normal 1x playback. A seek can jump more than one
  // observed interval, even though the UI still says "playing".
  if (delta > dt * 1.2 + .15) return 'jump';
  return 'advanced';
}

export function assessMusic(samples) {
  const intervals = {};
  let advancedSeconds = 0, firstMs, lastMs, stalledAt, longestStoppedMs = 0, missingAfterStart = false;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i], state = musicStep(a, b);
    intervals[state] = (intervals[state] ?? 0) + 1;
    if (state === 'advanced') {
      firstMs ??= a.ms;
      lastMs = b.ms;
      advancedSeconds += b.music.player.seconds - a.music.player.seconds;
      stalledAt = undefined;
    } else if (firstMs != null) {
      if (state === 'unmeasured') missingAfterStart = true;
      if (state === 'stopped' || state === 'still' || state === 'other-track') {
        stalledAt ??= a.ms;
        longestStoppedMs = Math.max(longestStoppedMs, b.ms - stalledAt);
      } else stalledAt = undefined;
    }
  }
  return { intervals, advancedSeconds, firstMs, lastMs, longestStoppedMs, missingAfterStart };
}

export function assessPictures(rows, start, finish) {
  let previous, reference, changedAt, changes = 0, comparisons = 0, longestStillMs = 0, misses = 0;
  for (const r of rows) {
    if (r.kind === 'unavailable' && r.name === 'pixels') {
      previous = r.ms;
      reference = undefined;
      misses++;
      continue;
    }
    if (r.kind !== 'pixels') continue;
    if (r.ms - (previous ?? start) > monitorLimits.pixel) {
      reference = undefined;
      misses++;
    }
    if (reference == null) {
      reference = r.ms;
    } else if (!Number.isFinite(r.change?.fraction)) {
      misses++;
      reference = r.ms;
    } else {
      comparisons++;
      if (r.change.fraction > .02) {
        reference = changedAt = r.ms;
        changes++;
      } else longestStillMs = Math.max(longestStillMs, r.ms - reference);
    }
    previous = r.ms;
  }
  if (previous == null || finish - previous > monitorLimits.pixel) misses++;
  return { comparisons, changes, changedAt, longestStillMs, misses };
}

export function assess(events) {
  const first = name => events.find(e => e.kind === name);
  const has = name => events.some(e => e.kind === name);
  const config = first('ready'), start = first('start')?.ms, finish = first('finish')?.ms;
  const last = finish ?? events.at(-1)?.ms;
  const rows = events.filter(e => e.ms >= start && e.ms <= last);
  const samples = rows.filter(e => e.kind === 'sample');
  const interrupted = ['interrupted', 'crash', 'fatal'].some(has);
  const wallMs = start == null || last == null ? 0 : last - start;
  const requested = config?.seconds * 1000;
  const completed = !interrupted && finish != null && start != null && wallMs >= requested;
  const failures = [], unmeasured = [];
  if (!completed) failures.push(interrupted ? 'interrupted' : 'incomplete-duration');
  if (!Array.isArray(first('cleanup')?.remaining)) unmeasured.push('browser-cleanup');
  else if (first('cleanup').remaining?.length) failures.push('browser-process-left');
  if (has('graphics-error') || has('context') || samples.some(e => e.lost || e.renderer?.lost)) failures.push('graphics');
  if (has('exception') || has('page-error')) failures.push('page-exception');
  if (has('input-error')) failures.push('input-dispatch');
  if (config?.replay) {
    const result = first('finish');
    if (!Number.isInteger(result?.expected) || result.expected < 1 || !Number.isInteger(result?.sent))
      unmeasured.push('replay-coverage');
    else if (result.sent !== result.expected) failures.push('incomplete-replay');
    if (result?.confirmed?.after > 0) failures.push('late-replay');
  }
  if (samples.some(e => e.rate !== 1)) failures.push('altered-clock');
  if (has('sample-error') || samples.length < 2) unmeasured.push('page-samples');
  if (rows.some(e => e.hidden)) unmeasured.push('foreground');
  if (rows.some(e => e.kind === 'freeze' && ['no-heartbeat','no-raf','no-render'].includes(e.reason)) ||
      samples.some(e => e.gaps?.some(ms => ms > monitorLimits.heartbeat))) failures.push('frame-stall');
  const unique = field => new Set(samples.map(e => e[field]).filter(Number.isFinite)).size;
  if (unique('rendererFrame') < 2 || unique('clock') < 2) unmeasured.push('render-clock');
  if (config?.route === 'manual') {
    if (!samples.some(e => e.manual)) unmeasured.push('manual-input');
    if (requested >= 1200000 && !rows.some(e => e.kind === 'waypoint' && e.index === 0) &&
        !samples.some(e => e.motion && Math.hypot(e.motion.x + 6317, e.motion.z - 2623) <= 48))
      unmeasured.push('reported-area');
  }
  const singil = config?.route === 'singil';
  if (config?.route === 'argos' || config?.route === 'home' || singil) {
    if (!singil && !has('plan')) unmeasured.push('route-selection');
    const auto = samples.filter(e => !e.hidden && e.manual === false &&
      Number.isFinite(e.motion?.x) && Number.isFinite(e.motion?.z));
    if (!auto.some(e => Math.hypot(e.motion.x - auto[0].motion.x, e.motion.z - auto[0].motion.z) > 1))
      unmeasured.push('automatic-travel');
    if (config.full && !auto.some(e => e.destination && e.nextStop && Number.isFinite(e.remainingKm)))
      unmeasured.push('route-display');
  }
  if (singil || config?.timelapse) {
    const moving = !!config.timelapse;
    const clocks = new Set(samples.map(s => s.sunTime));
    if (samples.length < 2 || samples.some(s => !/^([01]\d|2[0-3]):[0-5]\d$/u.test(s.sunTime) ||
      !['true','false'].includes(s.sunMoving) || !s.sunSpeed)) unmeasured.push('timeline-samples');
    else if (samples.some(s => s.sunMoving !== String(moving) || moving && s.sunSpeed !== '10분/초') ||
        (moving ? clocks.size < 2 : clocks.size !== 1 || !clocks.has('16:27'))) failures.push('timeline');
  }
  if (singil) {
    if (samples.some(s => s.manual === true)) failures.push('manual-intervention');
    if (samples[0]?.motion?.tile !== '-19_5') unmeasured.push('singil-origin');
    if (config.full) {
      const surface = first('surface');
      for (const key of ['under', 'near']) {
        const observed = surface?.[key];
        if (!(observed?.checked > 0) || observed.unknown !== 0 || !Number.isInteger(observed.missing))
          unmeasured.push('surface-' + key);
        if (observed?.missing > 0) failures.push('surface-' + key);
      }
    }
  }
  const pictures = config?.full ? assessPictures(rows, start, last) : null;
  if (pictures) {
    if (pictures.misses || !pictures.comparisons) unmeasured.push('visual-change');
    if (pictures.longestStillMs >= monitorLimits.still) failures.push('unchanged-images');
    if (!samples.some(e => e.resources?.glBuffer && e.renderer)) unmeasured.push('gl-resources');
    if (config.engine === 'chrome' && !rows.some(e => e.kind === 'cdp')) unmeasured.push('cdp');
    if (config.gc && !has('post-gc')) unmeasured.push('post-gc');
    if (config.gc && !rows.some(e => e.kind === 'gc-window' && e.measured)) unmeasured.push('sampled-gc');
    if (!rows.some(e => e.kind === 'system' && e.pids?.length)) unmeasured.push('process-rss');
  }
  const music = config?.music ? assessMusic(samples) : null;
  if (music) {
    if (has('player-error')) failures.push('player-error');
    if (!music.advancedSeconds && (music.intervals.stopped || music.intervals.still || music.intervals['other-track']))
      failures.push('track-no-progress');
    if ((!music.advancedSeconds && !failures.includes('track-no-progress')) || music.intervals.unmeasured)
      unmeasured.push('track-progress');
    if (music.longestStoppedMs > monitorLimits.heartbeat ||
        (music.lastMs != null && last - music.lastMs > monitorLimits.heartbeat)) failures.push('track-stopped');
  }
  const status = failures.length ? 'failed' : unmeasured.length ? 'unmeasured' : 'passed';
  return { execution: { completed, interrupted, wallMs, requestedMs: requested },
    verification: { status, failures, unmeasured, pictures, music }, exitCode: status === 'passed' ? 0 : status === 'failed' ? 1 : 2 };
}
