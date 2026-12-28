// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 이 맥에서 지금 도는 프로그램과 열어 둔 파일을 한 번에 읽고, 빌드마다 쓰는 것이 있는지 본다. 프로그램을 끄지 않는다.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { inside } from './find.mjs';

const call = (command, args) => spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 });

/** 돌고 있는 프로그램마다 명령, 현재 폴더, 연 파일, 포트를 듣는지. 읽지 못하면 던진다. 비어 있는 결과를 `쓰는 것이 없음` 으로 보면 열린 빌드를 지운다. */
export function inventory() {
  const processes = new Map(), user = String(process.getuid());
  for (const line of call('ps', ['-axww', '-o', 'pid=,ppid=,command=']).stdout.split('\n')) {
    const [, pid, parent, command] = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line) ?? [];
    if (pid) processes.set(Number(pid), { pid: Number(pid), parent: Number(parent), command, files: [] });
  }
  const listed = call('lsof', ['-nP', '-u', user, '-Fpfn']).stdout;
  let mine, field;
  for (const line of listed.split('\n')) {
    const rest = line.slice(1);
    if (line[0] === 'p') { mine = processes.get(Number(rest)); field = ''; }
    else if (line[0] === 'f') field = rest;
    else if (line[0] === 'n' && mine && rest.startsWith('/')) { if (field === 'cwd') mine.cwd = rest; else mine.files.push(rest); }
  }
  if (!processes.get(process.pid)?.cwd) throw new Error('열린 파일의 목록을 읽지 못함(lsof)');
  for (const line of call('lsof', ['-nP', '-a', '-u', user, '-iTCP', '-sTCP:LISTEN', '-Fp']).stdout.split('\n')) if (line[0] === 'p' && processes.has(Number(line.slice(1)))) processes.get(Number(line.slice(1))).listens = true;
  // 이 정리와, 이 정리를 부른 빌드·배포 대본은 쓰는 프로그램으로 치지 않는다. 연 파일은 그대로 본다.
  for (let pid = process.pid; processes.has(pid) && pid > 1; pid = processes.get(pid).parent) processes.get(pid).caller = true;
  return [...processes.values()];
}

// 다른 곳에서 이미 도는 빌드를 알아보기 위한 이름이다. 이 도구들을 실행하지 않는다.
const programs = new Set(JSON.parse(readFileSync(new URL('./builders.json', import.meta.url), 'utf8')));
const builder = /\b(?:vite(?:\.js)? build|cargo(?: \S+)? (?:build|rustc)|tauri(?:\.js)? build|next build)\b|(?:cheat|cloudflare|ios\/scripts)\/build\.mjs|tauri\/scripts\/app\.mjs|build:(?:cheat|map|cloudflare)\b/;
/** `text` 에 `path` 가 다른 이름의 일부가 아닌 채로 있는지. n4 를 찾을 때 n4b 는 아니다. */
export function names(text, path) {
  for (let at = text.indexOf(path); at >= 0; at = text.indexOf(path, at + 1)) {
    if (!/[\w./-]/.test(text[at - 1] ?? ' ') && !/[\w-]|\.\w/.test(text.slice(at + path.length, at + path.length + 2).replace(/^([^.]).*/, '$1'))) return true;
  }
  return false;
}
const title = ({ pid, command }) => `${command.split(' ')[0].split('/').at(-1)} ${pid}`;
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
const holder = lock => { try { const pid = Number(readFileSync(lock, 'utf8')); return pid > 0 && alive(pid) ? pid : undefined; } catch { return undefined; } };

/** 프로그램 목록으로 물을 것 둘. `building` 은 그 작업 사본에서 빌드가 도는지, `using` 은 그 빌드를 쓰는 것이 있는지. */
export function watcher(processes, trees) {
  // 작업 사본은 본체 폴더 안에 있어 가장 긴 경로가 주인이다.
  const home = path => trees.filter(tree => inside(path, tree)).sort((a, b) => b.length - a.length)[0];
  // 에이전트의 명령에는 지시문이 통째로 들어 있어 경로나 빌드 이름이 적혀 있어도 쓰는 것이 아니다. 에이전트가 부른 셸은 따로 보인다.
  const others = processes.filter(each => !each.caller && !/(?:^|\/)(?:claude|codex)(?:\s|$)/.test(each.command)), builds = new Map();
  for (const each of others) if (builder.test(each.command) || each.command.split(/\W+/).some(word => programs.has(word))) {
    const said = trees.filter(tree => names(each.command, tree) || each.command.includes(tree + '/')).sort((a, b) => b.length - a.length)[0];
    for (const tree of [each.cwd && home(each.cwd), said]) if (tree && !builds.has(tree)) builds.set(tree, title(each));
  }
  return {
    building({ path, tree }) {
      const lock = holder(path + '.lock') ?? holder(join(path, 'game-map.lock')), found = lock ? '잠금 파일의 ' + lock : builds.get(tree);
      return found && `이 작업 사본에서 빌드가 도는 중: ${found}`;
    },
    using(build) {
      const at = [...new Set([build.path, build.real])];
      for (const each of processes) if (each.files.some(file => at.some(own => inside(file, own)))) return '열려 있음: ' + title(each);
      for (const each of others) {
        if (each.cwd && at.some(own => inside(each.cwd, own))) return '안에서 일하는 중: ' + title(each);
        const near = each.cwd && at.filter(own => inside(own, each.cwd) && own !== each.cwd).map(own => relative(each.cwd, own)) || [];
        if ([...at, ...near].some(own => names(each.command, own) || names(each.command, './' + own))) return '명령에 적혀 있음: ' + title(each);
        if (each.listens && each.cwd && build.tree && build.platform === 'web' && home(each.cwd) === build.tree) return '작업 사본에서 서버가 도는 중: ' + title(each);
      }
    },
  };
}
