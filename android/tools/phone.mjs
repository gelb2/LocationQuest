// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// USB로 이은 안드로이드 휴대폰의 크롬에 시험용 탭 하나를 열고, 기기의 온도와 메인 스레드가 돈 코어를 읽는다.
// 다른 탭의 주소와 제목은 읽지 않는다. 시험 주소(`origins`)로 연 탭만 고른다.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const tool = process.env.ADB ?? join(process.env.HOME, 'Library/Android/sdk/platform-tools/adb'), inspect = 9333, chrome = 'com.android.chrome/com.google.android.apps.chrome.Main';
export const adb = (...rest) => execFileSync(tool, rest, { encoding: 'utf8' });
export const sleep = ms => new Promise(done => setTimeout(done, ms));
/** 크롬을 앞으로 부른다. */
export const front = () => adb('shell', 'am', 'start', '-n', chrome);
export const home = () => adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');

/** 배터리와 표면의 온도, 발열 단계, 발열로 묶인 클록의 상한(MHz). 읽을 수 없는 값은 비운다. */
export function warmth(at = 0) {
  const text = adb('shell', "dumpsys battery | grep -E '^ *temperature:'; dumpsys thermalservice | grep -E 'Thermal Status|mName=SKIN'; for i in 0 1 2 3 4 5 6 7 8 9; do cat /sys/devices/system/cpu/cpu$i/cpufreq/scaling_max_freq 2>/dev/null | sed 's/^/cpu /'; done; cat /sys/kernel/gpu/gpu_max_clock 2>/dev/null | sed 's/^/gpu /'");
  const caps = [...text.matchAll(/^cpu (\d+)/gm)].map(([, khz]) => Math.round(khz / 1000)), skins = [...text.matchAll(/mValue=([\d.]+)[^\n]*mName=SKIN/g)].map(([, value]) => Number(value));
  return { at, battery: Number(/temperature: (\d+)/.exec(text)?.[1]) / 10, skin: skins.at(-1) ?? null, status: Number(/Thermal Status: (\d+)/.exec(text)?.[1] ?? NaN), cpuMax: caps.length ? Math.max(...caps) : null, cpuCaps: [...new Set(caps)], gpuMax: Math.round(Number(/^gpu (\d+)/m.exec(text)?.[1]) / 1000) || null };
}
/** 시험 탭의 [프로세스, 메인 스레드] 번호. 크롬의 메인 스레드는 프로세스의 첫 스레드가 아니라 CrRendererMain 이다.
 * 전투가 열린 뒤 2초 동안 가장 바빴던 것을 골라 끝까지 쓴다. */
let page;
export function findPage() {
  const threads = adb('shell', "for P in $(ps -A -o PID,NAME | grep 'com.android.chrome:sandboxed' | awk '{print $1}'); do ps -T -p $P -o PID,TID,CMD | grep CrRendererMain; done").split('\n').map(line => line.trim().split(/\s+/).slice(0, 2).map(Number)).filter(([pid, tid]) => pid && tid);
  if (!threads.length) return;
  const spent = () => new Map([...adb('shell', threads.map(([pid, tid]) => `echo ${tid} $(cat /proc/${pid}/task/${tid}/schedstat 2>/dev/null)`).join('; ')).matchAll(/^(\d+) (\d+)/gm)].map(([, tid, ran]) => [Number(tid), Number(ran)]));
  const first = spent(); adb('shell', 'sleep', '2'); const second = spent();
  const grew = tid => (second.get(tid) ?? 0) - (first.get(tid) ?? 0);
  page = threads.sort((a, b) => grew(b[1]) - grew(a[1]))[0];
}
/** 시험 탭의 메인 스레드가 1초 동안 돈 비율과 차례를 기다린 비율, 돈 코어와 그 코어의 클록(MHz)이다. */
export function running() {
  if (!page) return {};
  const text = adb('shell', `P=${page[0]}; T=${page[1]}; S=/proc/$P/task/$T/schedstat; echo "at $(cat /proc/uptime | cut -d' ' -f1) $(cat $S)"; for i in 1 2 3 4 5 6 7 8; do C=$(awk '{print $(NF-13)}' /proc/$P/task/$T/stat); echo "core $C $(cat /sys/devices/system/cpu/cpu$C/cpufreq/scaling_cur_freq)"; sleep 0.1; done; echo "at $(cat /proc/uptime | cut -d' ' -f1) $(cat $S)"; echo "group $(grep -E ':cpu:|:cpuset:' /proc/$P/cgroup | cut -d: -f3 | tr '\\n' ' ')"; echo "audio $(ps -T -p $P -o CMD | grep -c AudioOutput)"`);
  const cores = [...text.matchAll(/^core (\d+) (\d+)/gm)].map(([, core, khz]) => [Number(core), Math.round(khz / 1000)]), [from, to] = [...text.matchAll(/^at ([\d.]+) (\d+) (\d+)/gm)].map(([, ...all]) => all.map(Number));
  const share = i => from && to ? Math.round((to[i] - from[i]) / 1e7 / (to[0] - from[0])) : null;
  return { cores: cores.map(([core]) => core), mhz: cores.map(([, mhz]) => mhz).sort((a, b) => a - b)[cores.length >> 1] ?? null, ran: share(1), waited: share(2), group: /^group (.*)/m.exec(text)?.[1].trim(), audio: Number(/^audio (\d+)/m.exec(text)?.[1] ?? 0) };
}
export const warm = each => `배터리 ${each.battery}도 표면 ${each.skin}도 단계 ${each.status} CPU ${each.cpuMax} GPU ${each.gpuMax}${each.cores ? ` 코어 ${each.cores.join('')} ${each.mhz}MHz 돈 ${each.ran}% 기다린 ${each.waited}% ${each.group} 소리 ${each.audio}` : ''}`;
/** 홈 화면에서 표면이 `skin` 도로 식기를 기다린다. 화면을 끄면 잠길 수 있어 켜 둔다. */
export async function cool(skin, seconds = 400) {
  home();
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) { const now = warmth(); if (now.skin <= skin) break; await sleep(10000); }
  console.log('식힌 뒤', warm(warmth()));
}

/** 시험용 탭을 앞에 띄워 잇는다. `hear(method, params)` 는 탭이 먼저 보내는 알림을 받는다. */
export async function openTab(origins, hear = () => {}) {
  for (const origin of origins) { const { port } = new URL(origin); adb('reverse', `tcp:${port}`, `tcp:${port}`); }
  adb('forward', `tcp:${inspect}`, 'localabstract:chrome_devtools_remote');
  const tabs = async () => { try { return (await (await fetch(`http://127.0.0.1:${inspect}/json`, { signal: AbortSignal.timeout(3000) })).json()).filter(tab => tab.type === 'page' && origins.some(origin => tab.url.startsWith(origin + '/'))); } catch { return []; } };
  // 홈에서 식히는 동안 안드로이드가 크롬을 얼린다. 앞으로 부른 뒤에 탭을 찾는다.
  front();
  await sleep(1500);
  let [tab] = await tabs();
  if (!tab) adb('shell', 'am', 'start', '-n', chrome, '-a', 'android.intent.action.VIEW', '-d', origins[0] + '/game-map/battle-prefetch.json');
  for (let i = 0; i < 40 && !tab; i++) { await sleep(500); [tab] = await tabs(); }
  if (!tab) throw new Error('시험용 탭을 찾지 못했습니다');
  const waits = new Map();
  let id = 0, socket;
  /** 답이 `limit` 초 안에 없으면 던진다. 막 뜬 탭은 첫 연결에 답하지 않을 때가 있다. */
  const send = (method, params = {}, limit = 60) => new Promise((done, fail) => {
    const mine = ++id, end = setTimeout(() => { waits.delete(mine); fail(new Error(method + ' 답이 없습니다')); }, limit * 1000);
    waits.set(mine, told => { clearTimeout(end); done(told); });
    socket.send(JSON.stringify({ id: mine, method, params }));
  });
  for (let tries = 1; ; tries++) {
    try {
      [tab] = await tabs();
      socket = new WebSocket(tab.webSocketDebuggerUrl);
      socket.onmessage = ({ data }) => { const told = JSON.parse(data); if (told.id) { waits.get(told.id)?.(told); waits.delete(told.id); } else hear(told.method, told.params); };
      await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('탭에 잇지 못했습니다')); setTimeout(() => fail(new Error('탭이 답하지 않습니다')), 5000); });
      await send('Runtime.enable', {}, 5);
      break;
    } catch (error) { socket?.close(); console.error(error.message); if (tries === 5) throw error; await sleep(1500); }
  }
  const read = async text => { const { result } = await send('Runtime.evaluate', { expression: text, awaitPromise: true, returnByValue: true, userGesture: true }); if (result?.exceptionDetails) throw new Error(String(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text).slice(0, 600)); return result?.result?.value; };
  async function wake() {
    front(); await sleep(1000); await send('Page.bringToFront');
    for (let i = 0; await read('document.visibilityState') !== 'visible'; i++) { if (i === 10) throw new Error('시험용 탭이 화면에 나오지 않습니다'); await sleep(500); }
  }
  await send('Page.enable'); await wake();
  let first;
  return {
    send, read,
    /** 홈 화면에 나가 있던 크롬과 시험용 탭을 다시 앞으로 부른다. */
    wake,
    /** 다음에 여는 페이지에서 게임보다 먼저 도는 글. 앞의 것은 거둔다. */
    async before(source) { if (first) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: first }); first = source && (await send('Page.addScriptToEvaluateOnNewDocument', { source })).result.identifier; },
    async clear(origin) { await send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage,indexeddb' }); },
    /** 탭을 닫고 홈 화면으로 나간다. `keep` 이면 탭을 남긴다. */
    async close(keep) {
      if (!keep) await fetch(`http://127.0.0.1:${inspect}/json/close/${tab.id}`).catch(() => {});
      socket.close(); home();
      for (const origin of origins) { try { adb('reverse', '--remove', `tcp:${new URL(origin).port}`); } catch { /* 이미 없다. */ } }
    },
  };
}
/** 소리는 셈만 하고 내보내지 않고, 화면은 꺼지지 않게 한다. 페이지 안에서 돈다. */
export function quietly() {
  const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get, quiet = new WeakMap();
  Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() { if (this instanceof OfflineAudioContext) return real.call(this); let gain = quiet.get(this); if (!gain) { quiet.set(this, gain = this.createGain()); gain.gain.value = 0; gain.connect(real.call(this)); } return gain; } });
  const awake = () => navigator.wakeLock?.request('screen').catch(() => {});
  awake(); document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
}
