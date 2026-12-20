// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const { values } = parseArgs({ options: {
  root: { type: 'string', default: 'public' }, out: { type: 'string' },
  seconds: { type: 'string', default: '60' }, seed: { type: 'string', default: '1221' },
  places: { type: 'string', default: 'sejong,gangnam,seongsu,jamsil,gwangju' },
  video: { type: 'boolean' }, inspect: { type: 'boolean' }, chrome: { type: 'string', default: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
} });
const seconds = Number(values.seconds);
if (!values.out || !Number.isFinite(seconds) || seconds <= 0) throw new Error('--out과 양수인 --seconds가 필요합니다.');
const places = {
  sejong: ['seoul', 'jongno', [126.9769, 37.5727], 0], gangnam: ['seoul', 'gangnam'],
  seongsu: ['seoul', 'seongdong', [127.0557, 37.5422], 1.45], jamsil: ['seoul', 'jamsil'], gwangju: ['gwangju', 'gyeongan'],
};
const wanted = values.places.split(',');
if (wanted.some(name => !places[name])) throw new Error('시험 장소 이름을 확인하세요.');
const out = resolve(values.out), root = resolve(values.root);
const mime = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
await mkdir(out, { recursive: true });
const app = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ service: true, places: [], spots: [] }));
    return;
  }
  const path = resolve(root, '.' + url.pathname);
  if (!path.startsWith(root + sep)) return response.writeHead(404).end();
  try {
    const file = await stat(path);
    if (!file.isFile()) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': mime[extname(path)] ?? 'application/octet-stream', 'content-length': file.size });
    createReadStream(path).pipe(response);
  } catch { response.writeHead(404).end(); }
});

const profile = await mkdtemp(join(out, 'chrome-'));
const stop = new AbortController();
const interrupt = () => stop.abort(new Error('측정을 중단했습니다.'));
process.once('SIGINT', interrupt);
process.once('SIGTERM', interrupt);
function untilStopped(work) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(stop.signal.reason);
    if (stop.signal.aborted) abort();
    else stop.signal.addEventListener('abort', abort, { once: true });
    work.then(resolve, reject).finally(() => stop.signal.removeEventListener('abort', abort));
  });
}
let browser;
try {
  await new Promise(done => app.listen(0, '127.0.0.1', done));
  const origin = 'http://127.0.0.1:' + app.address().port;
  browser = await chromium.launchPersistentContext(profile, {
    executablePath: values.chrome, args: ['--use-angle=metal', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist'],
    viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2,
  });
  stop.signal.throwIfAborted();
  const page = browser.pages()[0], errors = [];
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /Shader Error|WebGL|TypeError|ReferenceError/.test(message.text()) && errors.length < 30) errors.push(message.text());
  });
  for (const name of wanted) {
    const [city, region, position, yaw] = places[name];
    const query = new URLSearchParams({ city, region, view: '3d', battle: '1', light: 'day', debug: '1', seed: values.seed });
    if (position) query.set('at', position.slice().reverse().join(','));
    await untilStopped(page.goto(origin + '/game-map/index.html?' + query, { waitUntil: 'domcontentloaded' }));
    await untilStopped(page.waitForFunction(() => window.__battle?.field.ready && document.querySelector('#overlay').hidden, null, { timeout: 150_000 }));
    const record = values.video && ['sejong', 'gangnam'].includes(name);
    const results = await untilStopped(page.evaluate(async ({ seconds, position, yaw, record, inspect }) => {
      const b = window.__battle, { renderer, world, camera, target, field } = b;
      if (position) b.position({ at: world.frame.point(...position), yaw });
      const width = 128, height = 72, count = width * height * 4, small = document.createElement('canvas');
      small.width = width; small.height = height;
      const pixels = small.getContext('2d', { willReadFrequently: true });
      const frames = [], cameraTrace = [], timing = [], flashesAt = [], ratios = [], seen = new Map(), flickers = {}, samples = {}, names = new Map(), parts = new Map(), images = [];
      const byType = /building|ruin|wall|roof|tree|woods|car|coach|lamp|street|pole|civic|debris/i;
      const film = world.film.render, blast = field.blast, started = performance.now();
      const strips = [];
      let impact = 0;
      if (inspect && blast) field.blast = function(...args) { impact++; return blast.apply(this, args); };
      let previous, distance, peaks = 0, zoom = 0, flashes = 0, shotTotal = 0, shotsThisFrame = 0;
      let active = true, recorder, recording, chunks, stream;
      if (record) {
        chunks = [];
        stream = renderer.domElement.captureStream(60);
        recorder = new MediaRecorder(stream, { videoBitsPerSecond: 9_000_000 });
        recording = new Promise(resolve => { recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType })); });
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.start();
      }
      const delta = (a, b) => {
        let sum = 0;
        for (let i = 0; i < count; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]);
        return sum / (width * height * 3);
      };
      function walk(node, visible, unit, named, now, frame) {
        const shown = visible && node.visible, model = unit || node.userData.unit;
        const label = node.name || named;
        if (node.isMesh && (model || byType.test(label))) {
          const state = shown && camera.layers.test(node.layers) ? (node.isInstancedMesh ? node.count : node.geometry.instanceCount ?? 1) : 0;
          if (!names.has(node.id)) {
            names.set(node.id, node.name === 'Navigation strobe' ? node.name : model ? 'Unit' : label);
            parts.set(node.id, { name: node.name || label, geometry: node.geometry.type, use: node.material?.name });
          }
          change(node.id, state, now, frame);
        }
        for (const child of node.children) walk(child, shown, model, label, now, frame);
      }
      function change(id, state, now, frame) {
        const history = seen.get(id);
        if (!history) { if (state) seen.set(id, { state, at: -Infinity, prior: null, frame }); return; }
        if (history.state !== state) {
          if (now - history.at < 1000 && history.prior === state && state > history.state) {
            const label = names.get(id);
            flickers[label] = (flickers[label] ?? 0) + 1;
            if (flickers[label] <= 8) (samples[label] ??= []).push({ id, ...parts.get(id), seconds: (now - started) / 1000, from: state, via: history.state });
          }
          history.prior = history.state;
          history.state = state;
          history.at = now;
        }
        history.frame = frame;
      }
      world.film.render = function(scene, view, time, aim, buffer) {
        film.call(this, scene, view, time, aim, buffer);
        if (!active || view !== camera || buffer) return;
        const now = performance.now(), frame = frames.length, reach = camera.position.distanceTo(target);
        if (previous !== undefined) {
          const gap = now - previous;
          frames.push(gap);
          const speed = Math.abs(reach - distance) / Math.max(.01, distance) * 1000 / Math.max(1, gap);
          peaks = Math.max(peaks, speed);
          if (speed > .05) zoom++;
        } else frames.push(0);
        cameraTrace.push([now - started, reach]);
        timing.push([time, b.cost.update, b.cost.show]);
        distance = reach; previous = now;
        const ratio = renderer.getPixelRatio();
        if (ratios.at(-1)?.value !== ratio) ratios.push({ seconds: (now - started) / 1000, value: ratio });
        walk(scene, true, false, '', now, frame);
        for (const [id, part] of seen) if (part.frame !== frame) change(id, 0, now, frame);
        const stats = field.stats, total = Object.values(stats.shots).reduce((sum, n) => sum + n, 0) + stats.buildings + stats.decks;
        shotsThisFrame = total - shotTotal; shotTotal = total;
        pixels.drawImage(renderer.domElement, 0, 0, width, height);
        images.push({ data: pixels.getImageData(0, 0, width, height).data, intentional: shotsThisFrame > 0, impact });
        if (images.length === 3) {
          const [a, mid, c] = images, neighbors = delta(a.data, c.data), interruption = Math.min(delta(a.data, mid.data), delta(mid.data, c.data));
          if (!a.intentional && !mid.intentional && !c.intentional && neighbors < 3 && interruption > Math.max(6, neighbors * 2.5)) {
            flashes++;
            flashesAt.push({ seconds: (now - started) / 1000, neighbors, interruption, explosion: a.impact !== c.impact });
            if (inspect && strips.length < 12) {
              const strip = document.createElement('canvas');
              strip.width = width * 3; strip.height = height;
              const context = strip.getContext('2d');
              for (let i = 0; i < 3; i++) context.putImageData(new ImageData(images[i].data, width, height), i * width, 0);
              strips.push(strip.toDataURL('image/png').split(',')[1]);
            }
          }
          images.shift();
        }
      };
      await new Promise(done => setTimeout(done, seconds * 1000));
      active = false;
      world.film.render = film;
      if (inspect && blast) field.blast = blast;
      if (recorder) {
        recorder.stop();
        const video = await recording;
        stream.getTracks().forEach(track => track.stop());
        window.__battleVideo = new Uint8Array(await video.arrayBuffer());
      }
      const sorted = frames.slice(1).sort((a,b)=>a-b);
      return { frames: sorted.length, duration: (previous-started)/1000, p95: sorted[Math.ceil(sorted.length*.95)-1],
        flickers, samples, flashes, flashesAt, zoom, peaks, ratios, cameraTrace, timing, strips, field: field.report() };
    }, { seconds, position, yaw, record, inspect: values.inspect ?? values.video }));
    const { strips } = results;
    delete results.strips;
    for (const [index, strip] of strips.entries()) await writeFile(join(out, name + '-flash-' + (index + 1) + '.png'), Buffer.from(strip, 'base64'));
    results.pageErrors = errors.splice(0);
    if (results.pageErrors.length || results.field.errors.length || results.duration < seconds - 1) process.exitCode = 1;
    await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 });
    await writeFile(join(out, name + '.json'), JSON.stringify(results, null, 2) + '\n');
    if (record) {
      const length = await page.evaluate(()=>window.__battleVideo.length), chunks = [];
      for (let at = 0; at < length; at += 256 * 1024) chunks.push(Buffer.from(await page.evaluate(at => {
        const bytes = window.__battleVideo.subarray(at, at + 256 * 1024);
        let raw = ''; for (const byte of bytes) raw += String.fromCharCode(byte);
        return btoa(raw);
      }, at), 'base64'));
      await writeFile(join(out, name + '.webm'), Buffer.concat(chunks));
    }
    console.log(name, JSON.stringify({ p95: results.p95, frames: results.frames, flickers: results.flickers, flashes: results.flashes, zoom: results.zoom, ratios: results.ratios, errors: results.pageErrors }));
  }
} finally {
  try { await browser?.close(); } finally {
    await new Promise(done => app.close(done));
    await rm(profile, { recursive: true });
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
  }
}
