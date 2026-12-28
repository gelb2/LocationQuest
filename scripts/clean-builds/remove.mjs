// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 지울 것으로 정한 빌드를 지운다. 하나를 지우기 직전에 다시 확인하고, 이름을 먼저 바꿔 반쯤 지운 빌드가 온전한 빌드로 보이지 않게 한다.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, statfsSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { keepIt, removeIt, skipIt } from './choose.mjs';
import { doomed, look } from './find.mjs';
import { git } from './git.mjs';

export const hour = 3600e3;
/** 깃이 추적하는 파일이 있거나 깃이 무시하지 않는 자리면 그 까닭. 작업 사본 밖(Xcode의 공용 폴더)은 깃에 묻지 않는다. */
export function tracked({ path, tree }) {
  if (!tree) return;
  const listed = git(tree, 'ls-files', '-z', '--', path);
  if (listed.status !== 0) return '깃에 묻지 못함';
  if (listed.stdout) return '깃이 추적하는 파일이 있음';
  if (git(tree, 'check-ignore', '-q', '--', path).status !== 0) return '깃이 무시하지 않는 자리';
}
export const fresh = ({ newest }, now = Date.now()) => now - newest < hour ? `한 시간 안에 바뀜(${Math.max(1, Math.ceil((now - newest) / 60e3))}분 전)` : undefined;

function sha(path) {
  const hash = createHash('sha256'), chunk = Buffer.alloc(1 << 20), file = openSync(path, 'r');
  try { for (let read; (read = readSync(file, chunk)) > 0;) hash.update(chunk.subarray(0, read)); } finally { closeSync(file); }
  return hash.digest('hex');
}
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
/** 정리는 한 번에 하나만 돈다. 주인이 사라진 잠금은 이어받는다. */
function hold(folder) {
  mkdirSync(folder, { recursive: true });
  const lock = join(folder, 'lock');
  for (let again = false; ; again = true) {
    try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch (error) { if (error.code !== 'EEXIST') throw error; }
    const pid = Number(readFileSync(lock, 'utf8'));
    if (again || !pid || alive(pid)) throw new Error('다른 정리가 도는 중: ' + pid);
    rmSync(lock, { force: true });
  }
  return () => rmSync(lock, { force: true });
}

const mark = state => ({ dir: state.isDirectory(), shared: !state.isDirectory() && state.nlink > 1, body: [state.dev, state.ino, state.mode, state.size, state.mtimeMs].join(' '), mtime: state.mtimeMs, ctime: state.ctimeMs });
/** 안의 이름마다 번호, 크기, 시각. 내용은 읽지 않고 링크는 따라가지 않는다. 폴더가 그 안의 것보다 먼저 나온다. */
function entries(path) {
  const all = new Map(), open = [''];
  while (open.length) {
    const at = open.pop(), state = look(join(path, at));
    if (!state) continue;
    all.set(at, mark(state));
    if (state.isDirectory()) for (const name of readdirSync(join(path, at))) open.push(at ? at + '/' + name : name);
  }
  return all;
}
/** 날짜(mtime)를 뒤로 돌려도 ctime 은 남는다. 이름을 바꾼 것(`moved`)과 다른 이름으로도 이어진 파일은 이 정리가 ctime 을 바꾸므로 나머지만 견준다. */
const alike = (was, is, moved = false) => was.body === is.body && (moved || was.shared || was.ctime === is.ctime);
const same = (was, is, moved = false) => was.size === is.size && [...was].every(([at, one]) => is.has(at) && alike(one, is.get(at), moved && !at));
const newestOf = all => [...all.values()].reduce((top, { mtime, ctime }) => Math.max(top, mtime, ctime), 0);
const below = (all, top) => top ? new Map([...all].filter(([at]) => at === top || at.startsWith(top + '/')).map(([at, one]) => [at.slice(top.length + 1), one])) : all;

/** 찾았을 때의 그 파일이나 폴더인지. 다르면 까닭을 낸다. */
function replaced(build) {
  const state = look(build.path);
  if (!state) return '이미 없음';
  if (state.isSymbolicLink() || state.dev !== build.dev || state.ino !== build.ino || realpathSync(build.path) !== build.real) return '찾은 뒤에 다른 것으로 바뀜';
}
/** 지울 빌드가 찾았을 때 그대로인지. 그대로면 안의 목록 `all`, 달라졌으면 까닭 `why` 를 낸다. */
function examine(build, now) {
  try {
    const why = replaced(build);
    if (why) return { why };
    const all = entries(build.path), newest = newestOf(all);
    return { all, why: newest !== build.newest ? '찾은 뒤에 바뀜' : fresh({ newest }, now) ?? tracked(build) };
  } catch (error) { return { why: '다 읽지 못함: ' + error.message }; }
}
/** 남길 빌드의 안의 목록. 찾은 뒤에 이미 달라졌으면 undefined 이고, 그 종류는 지우지 않는다. */
function guard(build) {
  try {
    const main = look(build.main), all = replaced(build) ? undefined : entries(build.path);
    return all && main?.size && main.mtimeMs === build.at && newestOf(all) === build.newest ? all : undefined;
  } catch { return undefined; }
}
const intact = (build, all) => { try { return !replaced(build) && same(all, entries(build.path)); } catch { return false; } };

/** 새 파일이 든 채로 남긴 것의 이름. 다음 정리가 `지우다 멈춘 것` 이나 빌드로 보고 지우지 않게 다른 이름을 쓴다. */
const leftName = path => join(dirname(path), '.clean-builds-left.' + process.pid + '.' + basename(path));
function putBack(parts) {
  for (const { from, aside } of parts) if (aside !== from) renameSync(aside, look(from) ? leftName(from) : from);
}
/**
 * `all` 에 적힌 것만 지운다. 먼저 이름을 바꾸고, 그대로인지와 `stop()` 을 다시 본 뒤에 지운다. 달라졌으면 이름을 되돌리고 까닭을 낸다.
 * 지우는 동안 생기거나 바뀐 파일은 지우지 않고 던져서 남은 자리를 알린다.
 */
function drop(build, all, stop) {
  const tops = build.extra?.length ? [...all.keys()].filter(at => at && !at.includes('/') && !build.extra.includes(at)) : [''], moved = [];
  let why;
  try {
    for (const top of tops) {
      const from = join(build.path, top), aside = basename(from).startsWith(doomed) ? from : join(dirname(from), doomed + process.pid + '.' + basename(from));
      if (aside !== from) {
        if (look(aside)) throw new Error('같은 이름의 지우다 멈춘 것이 있음');
        renameSync(from, aside);
      }
      moved.push({ from, aside, was: below(all, top) });
    }
    why = moved.every(({ aside, was }) => same(was, entries(aside), true)) ? stop() : '지우려는 사이에 바뀜';
  } catch (error) { putBack(moved); throw error; }
  if (why) { putBack(moved); return why; }

  const failed = [], left = [];
  for (const { from, aside, was } of moved) {
    for (const [at, one] of [...was].reverse()) {
      const path = join(aside, at);
      try {
        const state = look(path);
        if (state && one.dir && state.isDirectory()) rmdirSync(path);
        else if (state && !one.dir && alike(one, mark(state), !at)) unlinkSync(path);
      } catch (error) { if (!['ENOTEMPTY', 'EEXIST'].includes(error.code)) failed.push(error); }
    }
    const odd = [...entries(aside)].some(([at, is]) => !was.has(at) || !is.dir && !alike(was.get(at), is, !at));
    if (odd) { renameSync(aside, leftName(from)); left.push(leftName(from)); }
  }
  if (left.length) throw new Error('지우는 동안 생기거나 바뀐 파일을 남김: ' + left.join(', '));
  if (failed.length) throw failed[0];
}

/**
 * `verdicts` 가운데 지움만 지운다. `watch()` 는 지금의 프로그램 목록으로 { building, using } 을 낸다. 지우는 동안 새로 열린 것을 보려고 3초마다 다시 읽는다.
 * 지운 것이 있으면 `folder` 에 last.json 을 쓰고 앞의 것은 previous.json 으로 옮긴다. 두 번의 기록만 남는다. 지운 것이 없으면 앞 기록에 본 시각만 적는다.
 */
export function remove({ verdicts, notes, sizes = new Map(), folder, root, why, watch, now = Date.now }) {
  const free = () => { const { bavail, bsize } = statfsSync(root); return bavail * bsize; };
  const release = hold(folder), last = join(folder, 'last.json');
  try {
    const guarded = verdicts.filter(({ verdict, build }) => verdict === keepIt && !build.broken).map(({ build }) => { const all = guard(build); return { build, all, sha: all && sha(build.main) }; });
    const began = free(), removed = [], left = [];
    let eyes, seen = -Infinity;
    // 남긴 것을 그사이 다시 굽기 시작했거나 누가 바꿨으면 앞선 것도 둔다. 그 빌드가 실패하면 이 종류가 하나도 남지 않는다. 파일의 내용은 읽지 않고 번호, 크기, 시각만 본다.
    const held = kind => {
      for (const { build: kept, all } of guarded) if (kept.kind === kind) {
        if (!look(kept.main)?.size || eyes.building(kept)) return '남긴 최신을 다시 만드는 중';
        if (!all || !intact(kept, all)) return '남긴 최신이 찾은 뒤에 바뀜';
      }
    };
    for (const each of verdicts) {
      if (each.verdict !== removeIt) continue;
      const { build } = each;
      if (Date.now() - seen > 3000) { eyes = watch(); seen = Date.now(); }
      const { all, why: other } = examine(build, now()), stop = other ?? held(build.kind) ?? eyes.building(build) ?? eyes.using(build);
      if (stop) { left.push({ ...each, verdict: skipIt, why: stop }); continue; }
      try {
        const late = drop(build, all, () => held(build.kind));
        if (late) left.push({ ...each, verdict: skipIt, why: late }); else removed.push(each);
      } catch (error) { left.push({ ...each, verdict: skipIt, why: '지우지 못함: ' + error.message }); }
    }
    const broken = guarded.filter(({ build, sha: before }) => { try { return !before || sha(build.main) !== before; } catch { return true; } }).map(({ build }) => build.path);
    const after = verdicts.map(each => left.find(({ build }) => build === each.build) ?? each), at = new Date(now()).toISOString();
    const row = ({ build, why }) => ({ path: build.path, kind: build.kind, builtAt: new Date(build.at).toISOString(), commit: build.commit, why, ...sizes.has(build.path) && { frees: sizes.get(build.path).frees, apparent: sizes.get(build.path).apparent }, ...build.extra?.length && { leftFiles: build.extra } });
    const of = verdict => after.filter(each => each.verdict === verdict).map(row);
    const record = { format: 'lq-clean-builds/1', at, checked: at, why, expected: removed.reduce((sum, { build }) => sum + (sizes.get(build.path)?.frees ?? 0), 0), freeBefore: began, freeAfter: free(),
      removed: removed.map(row), kept: of(keepIt), skipped: of(skipIt), notes, keptFilesChanged: broken };
    if (removed.length || !existsSync(last)) {
      if (existsSync(last)) renameSync(last, join(folder, 'previous.json'));
      writeFileSync(last, JSON.stringify(record, null, 1) + '\n');
    } else writeFileSync(last, JSON.stringify({ ...JSON.parse(readFileSync(last, 'utf8')), checked: at }, null, 1) + '\n');
    return { ...record, verdicts: after.filter(({ build }) => !removed.some(each => each.build === build)) };
  } finally { release(); }
}
