// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 기기용 앱을 맥에서 iPad 앱으로 켜고 결과를 받는다. 다른 앱의 저장 자리는 macOS 가 막으므로 앱이 이 맥의 루프백 주소로 결과를 보낸다(ios/host/validation/report.rs).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { over, own } from './local.mjs';
import { lastState, runOnMac, stopOnMac } from './xcode.mjs';

const port = Number(process.env.LQ_IOS_PORT ?? 4644), runs = join(own, 'runs');

/** 앱이 보내는 것을 받는다. `/line` 은 말 한 줄, `/told` 는 잰 결과, `/app` 은 앱의 기록이다. */
export function receiver({ line, file }) {
  return createServer(async (request, answer) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString('utf8'), kind = request.url.slice(1);
    if (kind === 'line') line(text);
    else if (kind === 'told' || kind === 'app') file(kind, text);
    else answer.statusCode = 404;
    answer.end();
  });
}
export async function launchOnMac(given, { wait = 420, hear = () => {} } = {}) {
  const label = given.name ?? 'run', lines = [], out = {}, names = { told: join(runs, `mac-${label}.json`), app: join(runs, `mac-${label}-app.json`) };
  mkdirSync(runs, { recursive: true });
  for (const path of Object.values(names)) rmSync(path, { force: true });
  let end, watch;
  const told = {
    line(text) { lines.push(new Date().toTimeString().slice(0, 8) + ' ' + text); hear(text); if (over(text)) setTimeout(() => told.done(), 1500); },
    file(kind, text) { writeFileSync(names[kind], text); out[kind] = names[kind]; },
  };
  const server = receiver(told);
  try {
    await new Promise((done, fail) => {
      told.done = done;
      end = setTimeout(() => { console.error('제한 시간을 넘김'); done(); }, wait * 1000);
      server.on('error', fail);
      server.listen(port, '127.0.0.1', () => {
        try { runOnMac([...Object.entries(given).map(([key, value]) => `--${key}=${value}`), `--tell=http://127.0.0.1:${port}/`]); } catch (error) { fail(error); return; }
        // 굽다가 실패하면 앱은 말이 없다. 첫 말이 올 때까지 Xcode 의 상태를 본다.
        watch = setInterval(() => { if (lines.length) { clearInterval(watch); return; } const state = lastState(); if (/^(?:failed|error occurred|cancelled)/.test(state)) fail(new Error('Xcode ' + state)); }, 10000);
      });
    });
  } finally { clearTimeout(end); clearInterval(watch); stopOnMac(); server.close(); server.closeAllConnections(); }
  writeFileSync(join(runs, `mac-${label}.log`), lines.join('\n'));
  return out;
}
