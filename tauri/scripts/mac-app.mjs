// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더)
// 맥의 타우리 치트 앱을 켜 대본 하나를 돌리고, 앱의 말을 시험판(ios/host)과 같은 줄로 바꿔 준다. 재는 회차(ios/scripts/round.mjs)가 부른다.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { alive } from './aqua.mjs';

const owner = fileURLToPath(new URL('./owner.py', import.meta.url));
/** 아이폰의 시험판에 넣는 글을 그대로 쓰고, 그 글이 앱에 하는 말만 이 앱의 주소로 돌린다. 말의 차례를 지키려고 하나씩 보낸다. FPS 표시는 게임보다 먼저 켠다. */
export const pageScript = (given, start) => `(() => {
  const send = window.fetch; let sent = Promise.resolve();
  window.lqRun = ${JSON.stringify(given)};
  localStorage.setItem('lq-battle-fps', '1');
  window.fetch = (path, options) => path === '/__app/tell' ? sent = sent.catch(() => {}).then(() => send.call(window, '/__probe', { method: 'POST', body: JSON.stringify({ event: 'tell', told: JSON.parse(options.body) }) })) : send.call(window, path, options);
  try {
${start}
  } finally { window.fetch = send; }
})();
`;
/** 도우미 프로세스 가운데 주인이 이 앱인 것의 번호. 사용자의 사파리와 다른 앱의 것은 주인이 달라 빠진다. `rows` 는 ps 의 [번호, 이름], `owners` 는 번호 → 주인이다. */
export function helpersOf(app, rows, owners) {
  const mine = name => rows.find(([pid, path]) => path.endsWith('/com.apple.WebKit.' + name) && owners[pid] === app)?.[0];
  return { app, web: mine('WebContent'), gpu: mine('GPU') };
}
function look(app) {
  const rows = execFileSync('ps', ['-axo', 'pid=,comm='], { encoding: 'utf8' }).split('\n').map(line => /^\s*(\d+)\s+(.*com\.apple\.WebKit\.(?:WebContent|GPU))$/.exec(line)).filter(Boolean).map(([, pid, path]) => [Number(pid), path]);
  return helpersOf(app, rows, rows.length ? JSON.parse(execFileSync('python3', ['-I', owner, ...rows.map(([pid]) => String(pid))], { encoding: 'utf8' })) : {});
}
/** 앱이 적은 한 줄을 시험판의 말로 바꾼다. `report` 는 잰 결과, `end` 는 끝났는가이다. */
export function heard(line) {
  let event; try { event = JSON.parse(line); } catch { return {}; }
  if (event.event === 'failed') return { line: '[열기 실패] ' + event.message, end: true };
  if (event.event !== 'tell') return {};
  const [kind, text] = event.told;
  if (kind !== 'report') return { line: `[${kind}] ${text}` };
  return { report: text, line: '[보고] ' + text.slice(0, 120), end: JSON.parse(text).complete === true };
}
/**
 * `app` 은 치트 앱의 자리, `out` 은 기록을 둘 폴더, `name` 은 결과 파일의 이름, `path` 는 처음 열 주소, `start` 는 시험판의 대본이다.
 * 돌려주는 것은 결과 두 파일의 자리다. 켠 앱은 번호로 끈다. 부른 대본이 먼저 끝나도 끈다.
 */
export async function runMacApp({ app, out, name, path, given, start, size = '1600x900' }, { wait = 900, hear = () => {} } = {}) {
  if (!existsSync(app)) throw new Error('맥 치트 앱이 없습니다. ' + app);
  mkdirSync(out, { recursive: true });
  const mark = '--run=' + randomUUID(), script = join(out, name + '-script.js'), log = join(out, name + '-events.ndjson'), files = { told: join(out, name + '.json'), app: join(out, name + '-app.log') }, lines = [];
  writeFileSync(script, pageScript(given, start)); writeFileSync(log, '');
  let pid, gone = false, told, known = '', read = 0, over = false;
  const find = () => pid ??= Number(spawnSync('pgrep', ['-f', '--', `MacOS/.*${mark}`], { encoding: 'utf8' }).stdout.split('\n')[0]) || undefined, kill = () => { if (find() && alive(pid)) process.kill(pid, 'SIGTERM'); };
  process.once('exit', kill);
  const say = line => { lines.push(new Date().toTimeString().slice(0, 8) + ' ' + line); hear(line); };
  // open 으로 켜야 WebKit 도우미의 주인이 이 앱으로 적힌다.
  const open = spawn('open', ['-n', '-W', '--stdout', log, '--stderr', join(out, name + '-stderr.txt'), ...Object.entries({ LQ_APP_SCRIPT: script, LQ_APP_OUT: out, LQ_APP_PATH: path, LQ_APP_SIZE: size }).flatMap(([key, text]) => ['--env', key + '=' + text]), app, '--args', mark], { stdio: 'ignore' });
  open.once('error', () => { gone = true; }); open.once('exit', () => { gone = true; });
  try {
    for (const until = Date.now() + wait * 1000; !over; await sleep(200)) {
      const all = readFileSync(log, 'utf8').split('\n').slice(0, -1);
      for (; read < all.length && !over; read++) {
        const { line, report, end } = heard(all[read]);
        // 기록은 바퀴를 떠나는 줄에서 시작한다. 그 앞에 프로세스 번호를 먼저 말한다.
        if (line?.startsWith('[구간]') && find()) { const now = look(pid), text = Object.entries(now).filter(([, each]) => each).map(([role, each]) => `${role}=${each}`).join(' '); if (text !== known) { known = text; say('[프로세스] ' + text); } }
        if (report) { told = report; writeFileSync(files.told, report); }
        if (line) say(line);
        over = Boolean(end);
      }
      if (over) say('[끝]');
      else if (gone) throw new Error('앱이 끝나기 전에 꺼졌습니다. ' + (lines.at(-1) ?? ''));
      else if (Date.now() > until) throw new Error('제한 시간을 넘김');
    }
  } finally {
    for (let i = 0; !gone && !find() && i < 60; i++) await sleep(500);
    kill();
    for (let i = 0; !gone && i < 25; i++) await sleep(200);
    process.off('exit', kill);
    writeFileSync(files.app, lines.join('\n'));
  }
  return told ? files : { app: files.app };
}
