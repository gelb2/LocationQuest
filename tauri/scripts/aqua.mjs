// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더)
// 명령 하나를 로그인한 화면의 세션(Aqua)에서 돌리고 끝코드와 기록을 돌려준다. 인증서로 서명하는 일에 쓴다. 맥 앱은 지금 임시 서명이라 부르지 않는다.
// 에이전트의 셸은 다른 세션(Background)일 때가 있다. 거기서는 로그인 키체인이 잠겨 있어 서명이 errSecInternalComponent 로 실패한다.
// 한 번 도는 일로 launchd 에 올리고 끝나면 내린다. 올릴 때 쓰는 파일은 .local-data/aqua 에만 두고 함께 지운다.
// node tauri/scripts/aqua.mjs <명령> [인자…]
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const home = fileURLToPath(new URL('../../.local-data/aqua', import.meta.url)), prefix = 'studio.sass.argos.once.';
export const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
/** 대본이 끝나거나 끊기면 `work` 를 한다. 돌려주는 함수를 부르면 그만둔다. */
export function atEnd(work) {
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'], stop = () => process.exit(130);
  process.once('exit', work);
  for (const signal of signals) process.once(signal, stop);
  return () => { process.off('exit', work); for (const signal of signals) process.off(signal, stop); };
}

/** 넘길 환경 변수. 이름을 적은 것과 부르는 쪽이 준 것만 넘긴다. 셸의 나머지 값에는 토큰이 있을 수 있다. */
export const chosen = (all, more = {}) => ({ ...Object.fromEntries(['PATH', 'LANG', 'DEVELOPER_DIR'].filter(name => all[name]).map(name => [name, all[name]])), ...more });
/** 서명 도구가 적는 인증서의 이름과 지문, 팀, 기기를 가린다. `hidden` 에는 더 가릴 글을 준다. */
export const hide = (text, hidden = []) => hidden.filter(Boolean).reduce((all, each) => all.replaceAll(each, '(가림)'), text
  .replace(/\b((?:Apple|iPhone|Mac|3rd Party Mac|Developer ID)[A-Za-z ]*: )[^"\n]*\([^()\n]{6,12}\)/g, '$1(가림)')
  .replace(/(--sign )[0-9A-F]{40}\b/gi, '$1(가림)')
  .replace(/\b(team |device )(["']).*?\2/gi, '$1$2(가림)$2')
  .replace(/\b[0-9A-F]{8}-[0-9A-F]{16}\b/gi, '(가림)')
  .replace(/\b(?=[A-Z]*[0-9])(?=[0-9]*[A-Z])[A-Z0-9]{10}\b/g, '(가림)'));

const safe = text => String(text).replace(/[&<>]/g, each => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[each]);
const node = value => value === true ? '<true/>' : Array.isArray(value) ? `<array>${value.map(node).join('')}</array>`
  : typeof value === 'object' ? `<dict>${Object.entries(value).map(([key, each]) => `<key>${safe(key)}</key>${node(each)}`).join('')}</dict>` : `<string>${safe(value)}</string>`;
export const plist = value => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">${node(value)}</plist>\n`;
/** 올린 일이 돌리는 글. 제 번호, 명령의 기록, 끝코드를 폴더에 적는다. 끝코드는 다 적은 뒤에 이름을 바꿔 반만 적힌 것을 읽지 않게 한다. */
const runner = 'd=$1; shift; echo $$ >"$d/pid"; "$@" >"$d/log" 2>&1 </dev/null; echo $? >"$d/part"; mv "$d/part" "$d/code"';
/** launchd 에 올릴 일. ProcessType 을 적지 않으면 launchd 가 계산과 디스크를 늦춘다. */
export const job = ({ label, folder, command, args, cwd, env }) => ({ Label: label, ProgramArguments: ['/bin/sh', '-c', runner, 'once', folder, command, ...args], WorkingDirectory: cwd, EnvironmentVariables: env, RunAtLoad: true, LimitLoadToSessionType: 'Aqua', ProcessType: 'Interactive' });

const control = (...args) => { const { status, stdout, stderr } = spawnSync('/bin/launchctl', args, { encoding: 'utf8', maxBuffer: 1 << 26 }); return { ok: status === 0, text: `${stdout ?? ''}${stderr ?? ''}`.trim() }; };
const here = (command, args, { cwd, env, seconds }) => new Promise((done, fail) => {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], timeout: seconds * 1000 });
  let text = '';
  for (const pipe of [child.stdout, child.stderr]) pipe.setEncoding('utf8').on('data', part => { text += part; });
  child.on('error', fail);
  child.on('close', (code, signal) => signal ? fail(new Error(`명령이 ${signal} 로 멈췄습니다.`)) : done({ code, text }));
});

/**
 * `command` 를 화면의 세션에서 돌리고 `{ code, text }` 를 준다. 끝코드가 0 이 아니어도 돌려준다. 돌리지 못했거나 `seconds` 를 넘기면 던진다.
 * 돌려주는 글에서는 인증서와 팀, `hidden` 을 가린다. `launchd` 와 `place`, `every` 는 시험이 바꿔 넣는다.
 */
export async function inAqua(command, args, { cwd = process.cwd(), env = {}, hidden = [], seconds = 1800, launchd = control, place = home, every = 500 } = {}) {
  if (launchd('managername').text === 'Aqua') { const { code, text } = await here(command, args, { cwd, env, seconds }); return { code, text: hide(text.trim(), hidden) }; }
  const domain = 'gui/' + process.getuid(), name = `${process.pid}-${randomBytes(4).toString('hex')}`, folder = join(place, name);
  if (!launchd('print', domain).ok) throw new Error('이 맥의 화면에 로그인한 세션이 없습니다. 맥의 화면에서 로그인한 뒤에 다시 하세요.');
  const lower = each => { launchd('bootout', `${domain}/${prefix}${each}`); rmSync(join(place, each), { recursive: true, force: true, maxRetries: 3 }); };
  // 강제로 꺼진 대본은 올린 일을 내리지 못한다. 폴더 이름의 앞쪽이 그 대본의 번호다.
  for (const each of existsSync(place) ? readdirSync(place) : []) if (/^\d+-[0-9a-f]{8}$/.test(each) && !alive(parseInt(each))) lower(each);

  const read = file => existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8').trim() : '', tail = () => '\n' + hide(read('log').split('\n').slice(-15).join('\n'), hidden), down = () => lower(name), off = atEnd(down);
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(join(folder, 'job.plist'), plist(job({ label: prefix + name, folder, command, args, cwd, env: chosen(process.env, env) })), { mode: 0o600 });
    const raised = launchd('bootstrap', domain, join(folder, 'job.plist')), began = Date.now();
    if (!raised.ok) throw new Error('화면의 세션에 명령을 올리지 못했습니다. ' + raised.text);
    for (;;) {
      await sleep(every);
      const pid = Number(read('pid')), ended = Boolean(pid) && !alive(pid), code = read('code'), past = (Date.now() - began) / 1000;
      if (code) return { code: Number(code), text: hide(read('log'), hidden) };
      if (ended) throw new Error('명령이 끝코드를 남기지 않고 꺼졌습니다.' + tail());
      if (!pid && past > 30) throw new Error('올린 명령이 30초 안에 시작되지 않았습니다.');
      if (past > seconds) throw new Error(`명령이 ${seconds}초 안에 끝나지 않아 멈췄습니다.` + tail());
    }
  } finally { off(); down(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [command, ...args] = process.argv.slice(2);
  if (!command) { console.error('쓰는 법: node tauri/scripts/aqua.mjs <명령> [인자…]'); process.exit(2); }
  const { code, text } = await inAqua(command, args);
  console.log(text);
  process.exitCode = code;
}
