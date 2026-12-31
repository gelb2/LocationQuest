// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 기기용 앱을 맥에서 iPad 앱으로 켜고 결과를 받는다. 다른 앱의 저장 자리는 macOS 가 막으므로 앱이 이 맥의 루프백 주소로 결과를 보낸다(ios/host/validation/report.rs).
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { alive, atEnd } from '../../tauri/scripts/aqua.mjs';
import { over, own, run, trial } from './local.mjs';
import { built } from './xcode.mjs';

const port = Number(process.env.LQ_IOS_PORT ?? 4644), runs = join(own, 'runs'), register = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';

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
/** macOS 는 기기용 앱을 그대로 켜지 않고, App Store 가 까는 iPad 앱의 모양(Wrapper 폴더와 WrappedBundle 링크)이어야 켠다. 안의 앱은 링크가 아니라 사본이어야 한다. */
export function wrap(app, to) {
  const inside = join('Wrapper', basename(app));
  rmSync(to, { recursive: true, force: true });
  mkdirSync(join(to, 'Wrapper'), { recursive: true });
  // -c 는 디스크를 더 쓰지 않는 복제다. 서명이 덮는 링크와 확장 속성도 그대로 옮긴다.
  run('cp', ['-cRp', app, join(to, inside)]);
  symlinkSync(inside, join(to, 'WrappedBundle'));
  return to;
}

function manualLaunch({ work, target }) {
  const token = createHash('sha256').update(work).digest('hex');
  return { shell: join(work, 'mac-open', target + '.app'), mark: `--lq-open=${token}` };
}

export async function openOnMac(edition, command = run) {
  const app = built('mac', edition), { shell, mark } = manualLaunch(edition);
  await stopOnMac(edition, command);
  try {
    wrap(app, shell);
    command(register, ['-f', shell]);
    command('open', ['-n', shell, '--args', mark]);
  } catch (error) {
    rmSync(shell, { recursive: true, force: true });
    throw error;
  }
}

export async function stopOnMac(edition, command = run) {
  const { shell, mark } = manualLaunch(edition);
  if (!existsSync(shell)) return;
  // The argument identifies this work folder, including its product and channel.
  const pattern = ['-f', '--', ` ${mark}( |$)`];
  const match = (tool, args) => {
    try { command(tool, args); return true; }
    catch (error) { if (error.status !== 1) throw error; return false; }
  };
  match('pkill', ['-TERM', ...pattern]);
  const deadline = Date.now() + 5000;
  while (match('pgrep', pattern)) {
    if (Date.now() >= deadline) throw new Error(`${edition.name} 앱이 종료되지 않았습니다.`);
    await delay(100);
  }
  rmSync(shell, { recursive: true, force: true });
}

/** 시험판을 켠다. 돌려주는 `pid()` 는 이번에 켠 앱의 번호이고, `stop()` 은 그 번호만 끄고 사본을 지운다. */
function start(args) {
  const mark = '--run=' + randomUUID(), shell = join(trial.work, 'mac', trial.target + '.app');
  let found;
  const pid = () => found ??= Number(spawnSync('pgrep', ['-f', '--', mark], { encoding: 'utf8' }).stdout.split('\n')[0]) || undefined;
  const stop = () => { off(); if (pid() && alive(found)) process.kill(found, 'SIGKILL'); rmSync(shell, { recursive: true, force: true }); }, off = atEnd(stop);
  try {
    wrap(built('mac'), shell);
    // 다시 구운 앱을 켤 때 macOS 가 앞의 서명을 기억하고 막는 일이 있어 새 사본을 먼저 알린다. 켜지는지는 다음 줄이 판정한다.
    spawnSync(register, ['-f', shell]);
    run('open', ['-n', shell, '--args', ...args, mark]);
  } catch (error) { stop(); throw error; }
  return { pid, stop };
}
export async function launchOnMac(given, { wait = 420, hear = () => {} } = {}) {
  const label = given.name ?? 'run', lines = [], out = {}, names = { told: join(runs, `mac-${label}.json`), app: join(runs, `mac-${label}-app.json`) };
  mkdirSync(runs, { recursive: true });
  for (const path of Object.values(names)) rmSync(path, { force: true });
  let end, watch, app, finished = false;
  const told = {
    line(text) { lines.push(new Date().toTimeString().slice(0, 8) + ' ' + text); hear(text); if (over(text)) { finished = true; setTimeout(() => told.done(), 1500); } },
    file(kind, text) { writeFileSync(names[kind], text); out[kind] = names[kind]; },
  };
  const server = receiver(told);
  try {
    await new Promise((done, fail) => {
      told.done = done;
      end = setTimeout(() => { console.error('제한 시간을 넘김'); done(); }, wait * 1000);
      server.on('error', fail);
      server.listen(port, '127.0.0.1', () => {
        try { app = start([...Object.entries(given).map(([key, value]) => `--${key}=${value}`), `--tell=http://127.0.0.1:${port}/`]); } catch (error) { fail(error); return; }
        const began = Date.now();
        watch = setInterval(() => {
          const pid = app.pid();
          if (!finished && (pid ? !alive(pid) : Date.now() - began > 30000)) fail(new Error(pid ? '앱이 끝나기 전에 꺼졌습니다. 맥의 콘솔 앱에서 까닭을 볼 수 있습니다.' : '앱이 켜지지 않았습니다. build.mjs --for=mac 으로 다시 구우세요.'));
        }, 2000);
      });
    });
  } finally { clearTimeout(end); clearInterval(watch); app?.stop(); server.close(); server.closeAllConnections(); writeFileSync(join(runs, `mac-${label}.log`), lines.join('\n')); }
  return out;
}
