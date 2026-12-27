// Public map only. No accounts or saved browser profiles.
// node verification/check-web-instruments.mjs --engine=webkit --route=manual --seconds=1200 --music --out=<new-directory>
// After a drive, repeat with --replay=<directory> and with/without --baseline
// for matched movement. The baseline omits wrappers, CDP and pixel snapshots.
// --seconds=122 --replay-seconds=120 selects just the first 120 seconds of
// keys and leaves two more seconds to observe late input and frame changes.
// --route=home waits for the development entry gate. --route=argos opens the direct plan selector.
// --route=singil follows the tank from the public battle link, without steering.
// Repeat with --timelapse to run the map clock at 10 minutes/s. The battle stays at 1x.
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { webkit } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { watchSurface } from './cheat/route-surface.mjs';
import { fpsShown, dark, showFps } from './fps-meter.mjs';
import { instrumentPage } from './web-instruments/preload.mjs';
import { song } from './web-instruments/song.mjs';
import { devTools, macMonitor } from './web-instruments/system.mjs';
import { recorder, watch } from './web-instruments/observe.mjs';
import { production, driver, enter, inputSequence, play, retryMusic, wait } from './web-instruments/route.mjs';
import { eventsOf, summarizeDirectory } from './web-instruments/summary.mjs';

export function options(args) {
  const string = { type: 'string' }, flag = { type: 'boolean' };
  const { values } = parseArgs({ args, options: {
    engine: string, origin: string, seconds: string, out: string, route: string, plan: string,
    music: flag, baseline: flag, gc: flag, replay: string, 'replay-seconds': string, timelapse: flag
  } });
  const engine = values.engine ?? 'webkit', route = values.route ?? 'manual';
  const seconds = Number(values.seconds ?? 1200), url = new URL(values.origin ?? production);
  if (!['chrome','webkit'].includes(engine) || !['manual','argos','home','singil'].includes(route)) throw Error('Invalid engine or route');
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 14400 || !values.out) throw Error('Specify --out and a positive duration up to 14400 seconds');
  if ((url.origin !== production && !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash || !/^https?:$/u.test(url.protocol))
    throw Error('Use the public production or a local map origin');
  if (values.plan && (!['argos', 'home'].includes(route) || !['short', 'middle', 'long'].includes(values.plan))) throw Error('Invalid plan');
  if (values.replay && route !== 'manual') throw Error('Only manual trips accept recorded movement');
  const replaySeconds = Number(values['replay-seconds'] ?? seconds);
  if (values['replay-seconds'] != null && (!values.replay || !Number.isInteger(replaySeconds) ||
      replaySeconds < 1 || replaySeconds > seconds)) throw Error('Replay duration requires --replay and must fit within --seconds');
  if (values.gc && (engine !== 'chrome' || values.baseline)) throw Error('Post-run GC requires instrumented Chrome');
  return { engine, origin: url.origin, seconds, route, plan: values.plan, music: !!values.music,
    gc: !!values.gc, full: !values.baseline, timelapse: !!values.timelapse, output: resolve(values.out), replay: values.replay,
    replaySeconds: values.replay ? replaySeconds : undefined };
}

export async function run(config) {
  const sequence = config.replay ? inputSequence(eventsOf(readFileSync(join(config.replay, 'events.ndjson'), 'utf8')),
    (config.replaySeconds ?? config.seconds) * 1000) : undefined;
  await takeSlot(console.log, { handleSignals: false });
  const store = recorder(config.output);
  const { log, elapsed } = store;
  const monitor = await macMonitor(config.engine);
  const description = { ...config, output: undefined, replay: !!sequence, at: new Date().toISOString() };
  log('ready', description);
  let browser, observer, control, cdp, interrupt, timedOut, timeout, aborted = false, closed;
  const cancel = new Promise((_, reject) => { interrupt = reject; });
  const abort = reason => {
    if (aborted) return;
    aborted = true;
    log('interrupted', { reason });
    interrupt(Error(reason));
  };
  const onSignal = () => abort('signal');
  process.prependOnceListener('SIGTERM', onSignal);
  process.prependOnceListener('SIGINT', onSignal);
  process.prependOnceListener('SIGHUP', onSignal);
  const work = async () => {
    // The shared Chrome runner installs exit handlers for its own browsers.
    // Never load them in a WebKit process, where they cannot perform cleanup.
    const signals = { handleSIGTERM: false, handleSIGINT: false, handleSIGHUP: false };
    if (config.engine === 'webkit') browser = await webkit.launch(signals);
    else {
      const { launchBrowser } = await import('./browser.mjs');
      browser = await launchBrowser({ gpu: true, ...signals, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
    }
    if (aborted) return browser.close();
    browser.on('disconnected', () => { if (!closed) abort('browser-disconnected'); });
    description.browserVersion = browser.version();
    log('browser', { version: description.browserVersion, engine: config.engine, isSafari: false });
    const page = await browser.newPage({ viewport: { width: 1920, height: 960 }, deviceScaleFactor: 2,
      locale: 'ko-KR', permissions: [], acceptDownloads: false });
    page.on('crash', () => abort('page-crashed'));
    page.setDefaultTimeout(10000);
    if (config.engine === 'chrome' && config.full) cdp = await devTools(page);
    observer = await watch(page, config, store, monitor, cdp);
    await page.addInitScript(instrumentPage, { full: config.full, origin: config.origin, videoId: song.videoId });
    await page.addInitScript(showFps);
    await enter(page, config, log);
    if (!await page.evaluate(fpsShown)) throw Error(dark);
    if (config.music) {
      try { await play(page, log); }
      catch (error) { log('warning', { action: 'music-selection', error: error.name }); }
    }
    const surface = config.full && config.route === 'singil';
    if (surface) {
      await page.evaluate(() => { window.lapTrail = {}; });
      await page.evaluate(watchSurface);
    }
    const begin = elapsed(), until = begin + config.seconds * 1000;
    if (config.route === 'manual') control = driver(page, log, sequence, {
      now: () => elapsed() - begin, clipMs: (config.replaySeconds ?? config.seconds) * 1000, durationMs: until - begin
    });
    observer.start();
    log('start', { ms: begin, until, duration: config.seconds });
    timeout = setTimeout(() => { timedOut = true; abort('driver-unresponsive'); }, config.seconds * 1000 + 10000);
    let moving, retry = 0, nextRetry = begin + 16000, progress = begin;
    while (!aborted && elapsed() < until) {
      const t = elapsed();
      if (control && !moving) {
        moving = control.move().catch(e => {
          if (!closed) log('input-error', { error: e.name });
        }).finally(() => { moving = undefined; });
      }
      if (config.music && retry < 4 && t >= nextRetry) {
        const state = observer.lastMusic();
        if (state?.machinery && !state.playing) {
          try { if (await retryMusic(page, retry + 1, log)) retry++; }
          catch (e) { retry++; log('warning', { action: 'music-retry', error: e.name }); }
          nextRetry = t + 30000;
        } else {
          nextRetry = t + 3000;
        }
      }
      if (t - progress > 60000) {
        log('route', { ...control?.state(), wallMs: t - begin });
        progress = t;
      }
      const cadence = sequence ? Math.min(20, control.nextDelay()) : control ? 250 : 1000;
      await wait(Math.max(1, Math.min(cadence, until - elapsed())));
    }
    await moving;
    if (aborted) return;
    await control?.stop();
    if (surface) log('surface', await page.evaluate(() => window.lapTrail?.surface ?? {}));
    log('finish', { wallMs: elapsed() - begin, ...control?.state() });
    await observer.stop();
    if (config.gc) log('post-gc', await cdp.collect());
  };
  let failed;
  try {
    await Promise.race([work(), cancel]);
  } catch (error) {
    failed = true;
    log('fatal', { name: error.name, reason: String(error.message).split('\n')[0].replace(/https?:\/\/\S+/gu, '[URL]').slice(0, 180) });
  } finally {
    closed = true;
    clearTimeout(timeout);
    const summary = observer?.summary();
    await observer?.stop();
    await browser?.close().catch(() => { failed = true; });
    let remaining = null;
    if (monitor) {
      for (let i = 0; i < 10; i++) {
        await wait(400);
        remaining = await monitor.remaining();
        if (!remaining.length) break;
      }
    }
    log('cleanup', { remaining });
    const report = summarizeDirectory(config.output);
    store.save({ ...description, timedOut: !!timedOut, routeProgress: control?.state(), remaining, ...summary, ...report });
    console.log(JSON.stringify({ execution: report.execution, verification: report.verification }));
    process.removeListener('SIGTERM', onSignal);
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGHUP', onSignal);
    if (failed || report.exitCode) process.exitCode = failed ? 1 : report.exitCode;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run(options(process.argv.slice(2)));
}
