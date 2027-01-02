// 검사 대본을 타우리 앱, 창 없는 WebKit, 창 없는 Chrome 가운데 하나에서 한 번 돌리고 결과를 적는다.
// node scripts/play.mjs <app|webkit|chrome> <대본 이름> <결과 폴더> [--cheat] [--full] [--keep] [--size=1600x900] [--seconds=285] [--app=앱 경로] [--chrome=크롬 경로]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { desktop } from '../../../scripts/app-name.mjs';
import { launchGameChrome } from '../../../verification/cheat/chrome.mjs';
import { nativeFrame } from '../../../verification/cheat/native-frame.mjs';
import { cleanAfter } from '../../../scripts/clean-builds/after.mjs';
import { sample } from './watch.mjs';
import { checkDesktop } from './desktop.mjs';
import { firstPage, pageText } from './entry.mjs';
import { checkViewport } from './viewport.mjs';
import { sandboxPicture } from './sandbox.mjs';
import { snapshots } from './snapshots.mjs';

const [engine, script, folder, ...options] = process.argv.slice(2), value = name => options.find(each => each.startsWith('--' + name + '='))?.split('=')[1];
if (!['app', 'webkit', 'chrome'].includes(engine) || !/^[a-z]+$/.test(script ?? '') || !folder) throw new Error('play.mjs <app|webkit|chrome> <대본> <폴더>');
const root = fileURLToPath(new URL('../../../', import.meta.url)), work = join(root, '.local-data/tauri'), cheat = options.includes('--cheat');
if (engine === 'app' && existsSync(join(work, 'no-windows'))) { console.error('지금은 앱 창을 띄우지 않는다: .local-data/tauri/no-windows 가 지워진 뒤에 다시 한다.'); process.exit(75); }
const sandbox = script === 'sandbox';
if (sandbox && (engine !== 'app' || cheat)) throw new Error('샌드박스용 측정판을 사용하세요.');
// 전투 대본은 `__battle` 을 읽는다. 측정판에는 없다. 샌드박스 대본은 치트판으로 바꿀 수 없어 다시 써야 한다(TODO.md).
if (!cheat && script !== 'explore') throw new Error(sandbox ? 'sandbox 대본이 읽던 __battle 이 측정판에 없습니다. TODO.md 의 대본 수정 항목을 먼저 하세요.' : `${script} 대본은 __battle 이 있는 치트판에서만 돕니다. --cheat 를 붙이세요.`);
const picture = sandbox ? sandboxPicture() : null;
const size = value('size') ?? '1600x900', [width, height] = size.split('x').map(Number), limit = Math.min(290, Number(value('seconds') ?? 285)) * 1000;
const out = resolve(folder, script + '-' + engine); mkdirSync(out, { recursive: true });
const code = name => readFileSync(new URL(`../probe/${name}.js`, import.meta.url), 'utf8');
const ground = script === 'explore' ? (await import('../../../verification/explore-page.mjs')).bareGround : null;
const text = pageText(script, code, ground), first = firstPage(script, options.includes('--poses'));

const events = [], samples = [], marks = {}, began = Date.now();
let pid, mine, timer, busy = false, finished, close = async () => {};
const done = new Promise(ready => { finished = ready; });
async function measure(full, label) {
  if (!pid) return;
  try { const taken = await sample(pid, { full, mine }); if (label) marks[label] = taken; samples.push(taken); } catch (error) { events.push({ event: 'unmeasured', message: String(error).slice(0, 200) }); }
}
let queue = Promise.resolve();
/** 셰이더를 기계어로 옮기는 운영체제 도우미가 지금까지 쓴 CPU 시간(초). */
const compilers = async () => spawnSync('ps', ['-axo', 'time=,comm='], { encoding: 'utf8' }).stdout.split('\n').filter(line => /MTLCompilerService/.test(line)).reduce((sum, line) => sum + line.trim().split(/\s+/)[0].split(':').reduce((all, part) => all * 60 + Number(part), 0), 0);
function heard(line) {
  let event; try { event = JSON.parse(line); } catch { return; }
  if (picture && event.event === 'pixels') {
    try { picture.take(event); } catch (error) { events.push({ event: 'failed', message: error.message }); finished(); }
    return;
  }
  events.push({ ...event, seconds: +((Date.now() - began) / 1000).toFixed(2) });
  if (event.event === 'started' && !pid && Number.isSafeInteger(event.pid) && event.pid > 1) pid = event.pid;
  if (!['open'].includes(event.event)) console.log(engine, ((Date.now() - began) / 1000).toFixed(1), JSON.stringify(event).slice(0, 260));
  if (event.event === 'ready' || event.event === 'speed') compilers().then(seconds => events.push({ event: 'compiler', at: event.event, seconds }));
  if (/^(minute-start|minute-end|battle|aged)$/.test(event.event)) queue = queue.then(() => measure(true, event.event));
  if (event.event === 'done') finished();
}
const stopped = setTimeout(() => { events.push({ event: 'failed', message: '제한 시간' }); finished(); }, limit);
for (const signal of ['SIGTERM', 'SIGINT', 'SIGALRM']) process.once(signal, () => { events.push({ event: 'failed', message: signal }); finished(); });

const save = join(out, 'script.js'); writeFileSync(save, text);
if (engine === 'app') {
  const app = value('app') ? resolve(value('app')) : join(work, 'target/release/bundle/macos', desktop({ sandbox, cheat, measure: !cheat }).name + '.app'), log = join(out, 'events.ndjson');
  if (!existsSync(app)) throw new Error('앱이 없습니다. ' + app);
  for (const part of ['game-map/home.html', 'game-map/index.html', 'game-mode/audio/sounds.json', ...cheat ? ['game-map/cheat-wall.js'] : []]) {
    if (!existsSync(join(app, 'Contents/Resources/web', part))) throw new Error('앱에 파일이 없습니다. ' + part);
  }
  rmSync(log, { force: true }); writeFileSync(log, '');
  const env = { ...!sandbox && { LQ_APP_SCRIPT: save, LQ_APP_OUT: out }, LQ_APP_PATH: first, LQ_APP_SIZE: size,
     ...options.includes('--full') && { LQ_APP_FULL: '1' }, ...options.includes('--keep') && { LQ_APP_KEEP: '1' } };
  // open 으로 켜야 WebKit 도우미의 주인이 이 앱으로 적힌다.
  const open = spawn('open', ['-n', '-W', '--stdout', log, '--stderr', join(out, 'stderr.txt'), ...Object.entries(env).flatMap(([key, text]) => ['--env', key + '=' + text]), app], { stdio: 'inherit' });
  let ended = false; const gone = new Promise(ready => open.once('exit', () => { ended = true; ready(); }));
  void gone.then(() => { if (!events.some(({ event }) => event === 'done')) { events.push({ event: 'failed', message: '앱이 먼저 꺼졌다' }); finished(); } });
  let read = 0;
  const follow = setInterval(() => { const lines = readFileSync(log, 'utf8').split('\n').slice(0, -1); for (; read < lines.length; read++) heard(lines[read]); }, 100);
  close = async () => { clearInterval(follow); if (!ended && pid) process.kill(pid, 'SIGTERM'); await Promise.race([gone, new Promise(ready => setTimeout(ready, 5000))]); };
} else {
  const web = join(work, cheat ? 'web-validation' : 'web');
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
  const answers = { '/': 'game-map/home.html', '/api/map/argos-copy': 'api/argos-copy.json', '/api/map/tours': 'api/unpublished.json', '/api/map/sights': 'api/unpublished.json', '/api/map/argos-course': 'api/unpublished.json', '/api/map/buildings/seoul/edits': 'api/building-edits.json' };
  let page;
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://a'), parts = []; for await (const part of request) parts.push(part);
    const body = Buffer.concat(parts), end = (status, head = {}, bytes) => response.writeHead(status, head).end(bytes);
    try {
      if (pathname === '/__probe') { heard(body.toString()); return end(204); }
      if (pathname.startsWith('/__probe/picture/')) { writeFileSync(join(out, pathname.split('/').at(-1).replace(/[^\w-]/g, '') + '.png'), body); return end(204); }
      if (pathname.startsWith('/__probe/snapshot/')) { writeFileSync(join(out, pathname.split('/').at(-1).replace(/[^\w-]/g, '') + '-window.jpg'), engine === 'webkit' ? await nativeFrame(page) : await page.screenshot({ type: 'jpeg', quality: 90 })); return end(204); }
      if (request.method === 'POST') return end(204);
      const name = answers[pathname] ?? (pathname.startsWith('/api/me/') ? 'api/visitor.json' : decodeURIComponent(pathname).slice(1)), file = resolve(web, name);
      if (!file.startsWith(web + '/') || !existsSync(file)) { heard(JSON.stringify({ event: 'missing', status: 404, path: pathname })); return end(404); }
      const bytes = readFileSync(file), head = { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
      if (!range) return end(200, head, bytes);
      const from = +range[1], to = Math.min(range[2] ? +range[2] : Infinity, bytes.length - 1);
      return end(206, { ...head, 'Content-Range': `bytes ${from}-${to}/${bytes.length}` }, bytes.subarray(from, to + 1));
    } catch (error) { events.push({ event: 'unserved', path: pathname, message: String(error).slice(0, 200) }); end(500); }
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  const { webkit } = await import('playwright-core'), ps = () => new Set(spawnSync('ps', ['-axo', 'pid='], { encoding: 'utf8' }).stdout.trim().split('\n').map(Number)), before = ps();
  const place = webkit.executablePath().replace(/\/[^/]+$/, '/');
  const browser = engine === 'webkit' ? await webkit.launch({ headless: true }) : value('chrome') ? await (await import('playwright-core')).chromium.launch({ executablePath: value('chrome'), headless: true, args: ['--use-angle=metal', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }) : await launchGameChrome({ audible: false, report: {}, args: ['--autoplay-policy=no-user-gesture-required'] });
  pid = process.pid; // 브라우저는 이 과정의 자식이다. 아래에서 이 과정 자신은 뺀다.
  mine = row => engine === 'webkit' && !before.has(row.pid) && row.name.startsWith(place);
  close = async () => { await browser.close(); server.close(); };
  page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'ko-KR', serviceWorkers: 'block' })).newPage();
  page.on('crash', () => { events.push({ event: 'failed', message: '탭이 죽음' }); finished(); });
  await page.addInitScript({ content: text });
  heard(JSON.stringify({ event: 'started', pid }));
  await page.goto(`http://127.0.0.1:${server.address().port}/${first}`, { waitUntil: 'commit' });
}
timer = setInterval(async () => { if (busy) return; busy = true; await measure(false); busy = false; }, 2000);
await done;
clearInterval(timer); clearTimeout(stopped); await queue; await close();
if (engine === 'app') {
  try {
    if (script === 'viewport') checkViewport(events, [width, height], options.includes('--full'));
    if (script === 'desktop') checkDesktop(events, JSON.parse(readFileSync(join(root, 'game-mode/src/ui/music-tracks.json'))), options.includes('--full'));
    if (picture) await picture.write(events, out);
    await snapshots(events, out, began);
  } catch (error) { events.push({ event: 'failed', message: error.message }); }
}

const mb = bytes => bytes == null ? null : Math.round(bytes / 1048576), own = ({ rows }) => rows.filter(row => !(engine !== 'app' && (row.pid === process.pid || /\/(node|ps|python3|ioreg|sysctl)$|^\(|Python$/.test(row.name))));
const memory = taken => { const sum = {}; for (const row of own(taken)) sum[row.role] = (sum[row.role] ?? 0) + (row.footprintBytes ?? 0); return { ...Object.fromEntries(Object.entries(sum).map(([role, bytes]) => [role, mb(bytes)])), all: mb(Object.values(sum).reduce((a, b) => a + b, 0)) }; };
const when = name => events.find(({ event }) => event === name)?.seconds, start = when('started');
const result = { engine, script, size, started: start, opened: { ready: when('home') ?? when('ready'), plan: when('plan'), battle: when('battle') }, marks: Object.fromEntries(Object.entries(marks).map(([name, taken]) => [name, memory(taken)])) };
const battleAt = events.find(({ event }) => event === 'battle')?.at ?? Infinity, series = samples.map(taken => ({ s: +((taken.at - began) / 1000).toFixed(1), before: taken.at <= battleAt, ...memory(taken) }));
const most = rows => rows.reduce((top, row) => row.all > (top?.all ?? 0) ? row : top, undefined);
result.loadingPeak = most(series.filter(row => row.before)); result.peak = most(series); result.last = series.at(-1);
if (marks['minute-start'] && marks['minute-end']) {
  const from = marks['minute-start'], to = marks['minute-end'], wide = (to.at - from.at) / 1000, use = {};
  for (const row of own(to)) { const old = own(from).find(({ pid }) => pid === row.pid); const of = use[row.role] ??= { cpu: 0, gpu: 0 }; of.cpu += row.cpuSeconds - (old?.cpuSeconds ?? 0); of.gpu += (row.gpuSeconds ?? 0) - (old?.gpuSeconds ?? 0); }
  result.minute = { seconds: +wide.toFixed(1), cpuPercent: Object.fromEntries(Object.entries(use).map(([role, { cpu }]) => [role, +(cpu / wide * 100).toFixed(1)])), gpuPercent: Object.fromEntries(Object.entries(use).map(([role, { gpu }]) => [role, +(gpu / wide * 100).toFixed(1)])) };
}
const failed = events.filter(({ event }) => event === 'failed'), missing = [...new Set(events.filter(({ event }) => event === 'missing').map(({ path }) => path))], ended = events.find(({ event }) => event === 'done');
Object.assign(result, { missing, errors: ended?.errors ?? [], lost: ended?.lost, failed: failed.map(({ message }) => message), events, series });
writeFileSync(join(out, (value('name') ?? 'result') + '.json'), JSON.stringify(result, null, 1));
const { events: _e, series: _s, ...short } = result; console.log(JSON.stringify(short, null, 1));
const passed = !failed.length && ended && !result.errors.length && !result.lost && !missing.length;
// 새 앱이 돌아간 것을 확인했으므로 앞선 빌드를 치운다. 정본: [빌드 정리](../../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
if (engine === 'app' && passed) cleanAfter(value('app') ? resolve(value('app')) : join(work, 'target/release/bundle/macos'), '맥 앱 실행 확인');
process.exit(passed ? 0 : 1);
