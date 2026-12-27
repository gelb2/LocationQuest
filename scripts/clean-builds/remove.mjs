// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 지울 것으로 정한 빌드를 지운다. 하나를 지우기 직전에 다시 확인하고, 이름을 먼저 바꿔 반쯤 지운 빌드가 온전한 빌드로 보이지 않게 한다.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { keepIt, removeIt, skipIt } from './choose.mjs';
import { doomed, look, walk } from './find.mjs';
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

/** 확인한 것 그대로인지. 달라졌으면 까닭을 낸다. */
function changed(build, now) {
  const state = look(build.path);
  if (!state) return '이미 없음';
  if (state.isSymbolicLink() || state.dev !== build.dev || state.ino !== build.ino || realpathSync(build.path) !== build.real) return '찾은 뒤에 다른 것으로 바뀜';
  return fresh(walk(build.path), now) ?? tracked(build);
}
function drop(build) {
  const parts = build.extra?.length ? readdirSync(build.path).filter(name => !build.extra.includes(name)).map(name => join(build.path, name)) : [build.path];
  for (const path of parts) {
    const aside = basename(path).startsWith(doomed) ? path : join(dirname(path), doomed + process.pid + '.' + basename(path));
    if (aside !== path) renameSync(path, aside);
    rmSync(aside, { recursive: true, force: true, maxRetries: 2 });
  }
}

/**
 * `verdicts` 가운데 지움만 지운다. `watch()` 는 지금의 프로그램 목록으로 { building, using } 을 낸다. 지우는 동안 새로 열린 것을 보려고 3초마다 다시 읽는다.
 * 지운 것이 있으면 `folder` 에 last.json 을 쓰고 앞의 것은 previous.json 으로 옮긴다. 두 번의 기록만 남는다. 지운 것이 없으면 앞 기록에 본 시각만 적는다.
 */
export function remove({ verdicts, notes, sizes = new Map(), folder, root, why, watch, now = Date.now }) {
  const free = () => { const { bavail, bsize } = statfsSync(root); return bavail * bsize; };
  const release = hold(folder), last = join(folder, 'last.json');
  try {
    const guarded = verdicts.filter(({ verdict, build }) => verdict === keepIt && !build.broken).map(({ build }) => ({ build, sha: sha(build.main) }));
    const began = free(), removed = [], left = [];
    let eyes, seen = -Infinity;
    for (const each of verdicts) {
      if (each.verdict !== removeIt) continue;
      const { build } = each;
      if (Date.now() - seen > 3000) { eyes = watch(); seen = Date.now(); }
      // 남긴 최신을 그사이 다시 굽기 시작했으면 앞선 것도 둔다. 그 빌드가 실패하면 이 종류가 하나도 남지 않는다.
      const again = guarded.some(({ build: kept }) => kept.kind === build.kind && (!look(kept.main) || eyes.building(kept)));
      const stop = changed(build, now()) ?? (again ? '남긴 최신을 다시 만드는 중' : undefined) ?? eyes.building(build) ?? eyes.using(build);
      if (stop) { left.push({ ...each, verdict: skipIt, why: stop }); continue; }
      try { drop(build); removed.push(each); } catch (error) { left.push({ ...each, verdict: skipIt, why: '지우지 못함: ' + error.message }); }
    }
    const broken = guarded.filter(({ build, sha: before }) => { try { return sha(build.main) !== before; } catch { return true; } }).map(({ build }) => build.path);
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
