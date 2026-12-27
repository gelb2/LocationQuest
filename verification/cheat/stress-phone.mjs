// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// USB로 이은 안드로이드 휴대폰의 크롬에서 극단시험을 돌린다. 시험용 탭 하나만 열고, 다른 탭의 주소와 제목은 읽지 않는다. 저장은 이 주소의 것만 지운다.
// node verification/cheat/stress-phone.mjs --name=gal-1 [--seconds=180] [--view=극단] [--parts=…] [--each=25] [--no-hide] [--cool=표면온도] [--port=4641] [--keep]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { battlePath, serveCheat } from './serve.mjs';
import { stressSheet } from './stress-sheet.mjs';

const args = process.argv.slice(2), value = name => args.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1];
const name = value('name') ?? 'phone', out = resolve('.local-data/stress'), wanted = { seconds: Number(value('seconds')) || 180, view: value('view') ?? '극단', parts: value('parts')?.split(',') ?? [], each: Number(value('each')) || 25, partView: value('partView') ?? '탑뷰', hide: !args.includes('--no-hide') };
const tool = process.env.ADB ?? join(process.env.HOME, 'Library/Android/sdk/platform-tools/adb'), adb = (...rest) => execFileSync(tool, rest, { encoding: 'utf8' });
const sleep = ms => new Promise(done => setTimeout(done, ms)), inspect = 9333;
mkdirSync(out, { recursive: true });
const { server, port } = await serveCheat({ port: Number(value('port')) || 4641 });
const missed = new Set(), files = new Set(), outside = [], heat = [];
server.prependListener('request', ({ url }, answer) => answer.on('finish', () => { if (answer.statusCode < 400) files.add(decodeURIComponent(url.split('?')[0])); else missed.add(answer.statusCode + ' ' + url); }));
adb('reverse', `tcp:${port}`, `tcp:${port}`); adb('forward', `tcp:${inspect}`, 'localabstract:chrome_devtools_remote');
const origin = `http://localhost:${port}`, chrome = 'com.android.chrome/com.google.android.apps.chrome.Main';
// 이 시험의 주소로 연 탭만 고른다.
const tabs = async () => { try { return (await (await fetch(`http://127.0.0.1:${inspect}/json`)).json()).filter(tab => tab.type === 'page' && tab.url.startsWith(origin + '/')); } catch { return []; } };
/** 배터리와 표면의 온도, 발열 단계, 발열로 묶인 클록의 상한(MHz). 읽을 수 없는 값은 비운다. */
function warmth(at = 0) {
  const text = adb('shell', "dumpsys battery | grep -E '^ *temperature:'; dumpsys thermalservice | grep -E 'Thermal Status|mName=SKIN'; for i in 0 1 2 3 4 5 6 7 8 9; do cat /sys/devices/system/cpu/cpu$i/cpufreq/scaling_max_freq 2>/dev/null | sed 's/^/cpu /'; done; cat /sys/kernel/gpu/gpu_max_clock 2>/dev/null | sed 's/^/gpu /'");
  const caps = [...text.matchAll(/^cpu (\d+)/gm)].map(([, khz]) => Math.round(khz / 1000)), skins = [...text.matchAll(/mValue=([\d.]+)[^\n]*mName=SKIN/g)].map(([, value]) => Number(value));
  return { at, battery: Number(/temperature: (\d+)/.exec(text)?.[1]) / 10, skin: skins.at(-1) ?? null, status: Number(/Thermal Status: (\d+)/.exec(text)?.[1] ?? NaN), cpuMax: caps.length ? Math.max(...caps) : null, cpuCaps: [...new Set(caps)], gpuMax: Math.round(Number(/^gpu (\d+)/m.exec(text)?.[1]) / 1000) || null };
}
const warm = each => `배터리 ${each.battery}도 표면 ${each.skin}도 단계 ${each.status} CPU ${each.cpuMax} GPU ${each.gpuMax}`;
const cool = Number(value('cool')) || 0;
if (cool) {
  // 홈 화면에서 식기를 기다린다. 화면을 끄면 잠길 수 있어 켜 둔다.
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  for (const end = Date.now() + (Number(value('cool-wait')) || 400) * 1000; Date.now() < end;) { const now = warmth(); if (now.skin <= cool) break; await sleep(10000); }
  console.log('식힌 뒤', warm(warmth()));
}

let [tab] = await tabs();
if (!tab) adb('shell', 'am', 'start', '-n', chrome, '-a', 'android.intent.action.VIEW', '-d', origin + '/game-map/cheat-wall.js');
for (let i = 0; i < 40 && !tab; i++) { await sleep(500); [tab] = await tabs(); }
if (!tab) throw new Error('시험용 탭을 찾지 못했습니다');
const socket = new WebSocket(tab.webSocketDebuggerUrl), waits = new Map();
await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
let id = 0;
const send = (method, params = {}) => new Promise(done => { waits.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
const read = async text => (await send('Runtime.evaluate', { expression: text, awaitPromise: true, returnByValue: true, userGesture: true })).result?.result?.value;
socket.onmessage = async ({ data }) => {
  const told = JSON.parse(data);
  if (told.id) { waits.get(told.id)?.(told); waits.delete(told.id); return; }
  if (told.method === 'Runtime.exceptionThrown') outside.push(String(told.params.exceptionDetails.exception?.description ?? told.params.exceptionDetails.text).slice(0, 400));
  if (told.method === 'Runtime.bindingCalled' && told.params.name === 'lqAway') {
    // 홈 화면으로 나갔다가 크롬으로 돌아온다. 화면은 찍지 않는다.
    adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(Number(told.params.payload) * 1000);
    adb('shell', 'am', 'start', '-n', chrome); await sleep(800);
    void read('window.lqBack?.()');
  }
};
const before = `(${() => {
  window.lqStressHide = seconds => new Promise(done => { window.lqBack = done; window.lqAway(String(seconds)); });
  const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get, quiet = new WeakMap();
  Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() { if (this instanceof OfflineAudioContext) return real.call(this); let gain = quiet.get(this); if (!gain) { quiet.set(this, gain = this.createGain()); gain.gain.value = 0; gain.connect(real.call(this)); } return gain; } });
  const awake = () => navigator.wakeLock?.request('screen').catch(() => {});
  awake(); document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
}})()`;
let told, identifier;
const write = problem => { const whole = { engine: 'android', name, problem, ...told, missed: [...missed], outside, heat }; writeFileSync(join(out, name + '.json'), JSON.stringify(whole, null, 1)); writeFileSync(join(out, name + '.md'), stressSheet(whole)); writeFileSync(join(out, name + '-files.json'), JSON.stringify([...files].sort())); return whole; };
async function close(code) {
  if (identifier) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  if (!args.includes('--keep')) await fetch(`http://127.0.0.1:${inspect}/json/close/${tab.id}`).catch(() => {});
  socket.close(); server.close();
  adb('reverse', '--remove', `tcp:${port}`);
  process.exit(code);
}
let code = 1;
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Runtime.addBinding', { name: 'lqAway' }); await send('Page.bringToFront');
  await send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage,indexeddb' });
  ({ result: { identifier } } = await send('Page.addScriptToEvaluateOnNewDocument', { source: before }));
  const began = Date.now();
  await send('Page.navigate', { url: `${origin}${battlePath}&region=yongsan&at=37.566344,126.990997&clock=14:00&seed=2` });
  let ready;
  while (!ready && Date.now() - began < 150000) { await sleep(1000); ready = await read("Boolean(window.__lqCheat && window.__lqCheat.state().clock > 1 && document.querySelector('#overlay').hidden)"); }
  if (!ready) throw new Error('전투가 150초 안에 열리지 않았습니다');
  heat.push(warmth());
  console.log('열림', Math.round((Date.now() - began) / 1000) + '초', warm(heat[0]));
  await read(`void window.__lqCheat.runStress(${JSON.stringify(wanted)})`);
  const from = Date.now(), limit = (wanted.seconds + 90 + wanted.parts.length * (wanted.each * 1.6 + 20)) * 1500;
  for (let seen = 0; ;) {
    await sleep(2000);
    const now = await read('JSON.stringify(window.__lqCheat?.stress ?? null)');
    if (now) told = JSON.parse(now) ?? told;
    const n = (told?.windows.length ?? 0) + (told?.parts.length ?? 0);
    if (n > seen) { seen = n; heat.push(warmth(Math.round((Date.now() - from) / 1000))); write('진행 중'); const last = told.parts.at(-1)?.frame ?? told.windows.at(-1); console.log(Math.round((Date.now() - from) / 1000) + '초', told.parts.at(-1)?.name ?? '극단', last.fps + '장', 'p95 ' + last.p95, '최대 ' + last.max, '그리기 부름 ' + last.draw, '드로우콜 ' + last.calls, warm(heat.at(-1))); }
    if (told?.complete) break;
    if (Date.now() - from > limit) throw new Error('제한 시간을 넘겼습니다');
  }
  const whole = write();
  console.log(stressSheet(whole));
  code = whole.passed && !missed.size && !outside.length ? 0 : 1;
} catch (error) { outside.push(String(error.message)); write('검사 실패'); console.error(error); }
await close(code);
