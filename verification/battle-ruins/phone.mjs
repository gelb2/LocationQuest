// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 감독이 연결한 갤럭시에서 이번에 만든 탭 하나만 쓴다. 화면과 시스템 음량은 그대로 둔다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { skipOpening } from '../skip-opening.mjs';

function mute() {
  const { connect, disconnect } = AudioNode.prototype, gains = new WeakMap();
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
    if (!gains.has(to)) {
      const gain = to.context.createGain();
      gain.gain.value = 0;
      connect.call(gain, to);
      gains.set(to, gain);
    }
    connect.call(this, gains.get(to), ...rest);
    return to;
  };
  AudioNode.prototype.disconnect = function (...args) {
    if (gains.has(args[0])) args[0] = gains.get(args[0]);
    return disconnect.apply(this, args);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };
}

export function phonePage(send) {
  async function evaluate(f, arg, userGesture = false) {
    const answer = await send('Runtime.evaluate', {
      expression: '(' + f + ')(' + JSON.stringify(arg) + ')', returnByValue: true, awaitPromise: true, userGesture,
    });
    if (answer.exceptionDetails) throw Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text);
    return answer.result.value;
  }
  return {
    evaluate,
    addInitScript: f => send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + f + ')()' }),
    async enter(url, timeout) {
      const { errorText } = await send('Page.navigate', { url });
      if (errorText) throw Error(errorText);
      const end = Date.now() + timeout;
      do {
        try {
          if (await evaluate(() => {
            const button = document.querySelector('.argos-operation[open] [data-go]:enabled');
            if (button && !window.__started) { window.__started = true; button.click(); }
            return !!window.__battle?.game && document.getElementById('boot')?.hidden !== false;
          }, undefined, true)) return;
        } catch (error) {
          if (!/context was destroyed|Cannot find context|navigated/i.test(error.message)) throw error;
        }
        await pause(200);
      } while (Date.now() < end);
      throw Error('갤럭시 전투 시작 시간 초과');
    },
  };
}

async function open(url) {
  const socket = new WebSocket(url), requests = new Map();
  let id = 0;
  const close = () => {
    for (const request of requests.values()) request.fail(Error('갤럭시 시험 탭 연결 종료'));
    socket.close();
  };
  await new Promise((resolve, reject) => {
    const alarm = setTimeout(() => { close(); reject(Error('갤럭시 연결 시간 초과')); }, 10000);
    socket.onopen = () => { clearTimeout(alarm); resolve(); };
    socket.onerror = () => { clearTimeout(alarm); reject(Error('갤럭시 연결 실패')); };
  });
  socket.onclose = () => { for (const r of requests.values()) r.fail(Error('시험 탭 닫힘')); };
  socket.onmessage = e => {
    const message = JSON.parse(e.data), r = requests.get(message.id);
    if (message.error) r?.fail(Error(r.method + ' ' + message.error.message));
    else r?.done(message.result);
  };
  function send(method, params = {}) {
    const number = ++id;
    return new Promise((resolve, reject) => {
      const alarm = setTimeout(() => fail(Error(method + ' 응답 시간 초과')), 75000);
      const clear = () => { clearTimeout(alarm); requests.delete(number); };
      function fail(e) { clear(); reject(e); }
      requests.set(number, { method, fail, done(data) { clear(); resolve(data); } });
      socket.send(JSON.stringify({ id: number, method, params }));
    });
  }
  return { send, close };
}

const fetchLocal = async (port, path) => {
  const reply = await fetch('http://127.0.0.1:' + port + '/json' + path, { signal: AbortSignal.timeout(5000) });
  assert.ok(reply.ok, '갤럭시 Chrome 응답 ' + reply.status);
  return reply;
};
export const galaxy = {
  adb(...args) {
    const file = process.env.ADB || join(homedir(), 'Library/Android/sdk/platform-tools/adb');
    return execFileSync(file, args, { encoding: 'utf8', timeout: 20000 }).trim();
  },
  list: port => fetchLocal(port, '/list').then(r => r.json()),
  remove: (port, id) => fetchLocal(port, '/close/' + encodeURIComponent(id)),
  open,
};

export async function inTab(device, port, work, signal) {
  const mark = 'http://localhost:' + port + '/ready-' + Date.now();
  let dev, tab, connection;
  device.adb('reverse', '--no-rebind', 'tcp:' + port, 'tcp:' + port);
  try {
    dev = Number(device.adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote'));
    assert.ok(Number.isInteger(dev) && dev > 0 && dev <= 65535);
    device.adb('shell', 'am', 'start', '-W', '-n', 'com.android.chrome/com.google.android.apps.chrome.Main',
      '-a', 'android.intent.action.VIEW', '-d', mark);
    for (let i = 0; i < 40 && !tab; i++) {
      const tabs = await device.list(dev).catch(() => []);
      tab = tabs.find(t => t.type === 'page' && t.url === mark);
      if (!tab) await pause(300);
    }
    assert.ok(tab, '갤럭시에서 새로 연 시험 탭을 찾지 못함');
    signal?.throwIfAborted();
    const url = new URL(tab.webSocketDebuggerUrl);
    assert.ok(url.protocol === 'ws:' && ['localhost', '127.0.0.1'].includes(url.hostname) && +url.port === dev);
    connection = await device.open(url.href);
    signal?.addEventListener('abort', connection.close, { once: true });
    const page = phonePage(connection.send);
    await page.addInitScript(mute);
    await page.addInitScript(skipOpening);
    return await work(page, new URL(mark).origin);
  } finally {
    try {
      if (connection) {
        signal?.removeEventListener('abort', connection.close);
        connection.close();
      }
      if (tab) {
        const live = (await device.list(dev)).find(t => t.id === tab.id);
        if (live && new URL(live.url).origin === new URL(mark).origin) {
          await device.remove(dev, tab.id);
          for (let i = 0; i < 25; i++) {
            if (!(await device.list(dev)).some(t => t.id === tab.id)) break;
            if (i === 24) throw Error('시험 탭이 닫히지 않음');
            await pause(200);
          }
        }
      }
    } finally {
      try { if (dev) device.adb('forward', '--remove', 'tcp:' + dev); }
      finally { device.adb('reverse', '--remove', 'tcp:' + port); }
    }
  }
}
