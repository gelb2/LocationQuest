// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 따로 더 남길 것의 목록과, 운영에 나가 있는 판. 목록은 깃의 공용 폴더에 있다: <git common dir>/team/clean-builds/keep.json
//   { "keep": [{ "path": "/절대/경로", "why": "남기는 까닭", "until": "v1.0.73" 또는 "2026-12-31" }] }
// until 이 판이면 그 판이나 더 새 판이 운영에 나갔을 때, 날짜면 그날이 지났을 때 더는 남기지 않는다.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, normalize } from 'node:path';
import { sources } from '../../game-map/tools/build-commit.mjs';
import { inside } from './find.mjs';
import { git } from './git.mjs';

const version = tag => /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag)?.slice(1).map(Number);
const newer = (a, b) => { const [x, y] = [version(a), version(b)], i = x.findIndex((part, at) => part !== y[at]); return i < 0 ? 0 : x[i] - y[i]; };

/** 형식이 틀리면 던진다. 읽지 못한 목록을 빈 목록으로 보면 남기라고 적은 것을 지운다. */
export function keepList(file, { now = new Date(), released } = {}) {
  if (!existsSync(file)) return [];
  let rows;
  try { rows = JSON.parse(readFileSync(file, 'utf8')).keep; } catch (error) { throw new Error('보존 목록을 읽지 못함: ' + file + ' ' + error.message); }
  if (!Array.isArray(rows)) throw new Error('보존 목록에 keep 배열이 없음: ' + file);
  // 이 맥의 날짜로 센다.
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
  return rows.map(({ path, why, until } = {}, i) => {
    const bad = typeof path !== 'string' || !isAbsolute(path) || normalize(path) !== path || path.endsWith('/') ? '절대 경로 path' : typeof why !== 'string' || !why.trim() ? '까닭 why' :
      !version(until) && !(/^\d{4}-\d\d-\d\d$/.test(until) && !Number.isNaN(Date.parse(until))) ? '지울 때 until(v1.0.73 이나 2026-12-31)' : undefined;
    if (bad) throw new Error(`보존 목록의 ${i + 1}번째에 ${bad}이(가) 없음: ${file}`);
    return { path, real: existsSync(path) ? realpathSync(path) : undefined, why, until, over: version(until) ? !!released && newer(released, until) >= 0 : today > until };
  });
}
/** 목록에 있는 자리면 남기는 까닭. 목록의 자리가 빌드 안이거나 빌드를 품어도 남긴다. */
export function keptBy(list, build) {
  const row = list.find(({ over, path, real }) => !over && [path, real].some(at => at && [build.path, build.real].some(own => inside(own, at) || inside(at, own))));
  return row && `보존 목록: ${row.why} (${row.until}까지)`;
}

/** 운영에 나간 마지막 판의 표와, 그 판과 게임의 소스가 같은 커밋인지 보는 함수. 배포할 때 만드는 병합 커밋은 develop의 커밋과 번호가 달라 소스로 견준다. */
export function production(root) {
  const tag = git(root, 'tag', '--list', 'v*', '--sort=-v:refname').stdout?.split('\n').find(version), seen = new Map();
  const same = commit => {
    if (!seen.has(commit)) seen.set(commit, git(root, 'diff', '--quiet', tag + '^{commit}', commit, '--', ...sources).status === 0);
    return seen.get(commit);
  };
  return { tag, of: ({ commit, changed }) => tag && commit && !changed && same(commit) ? tag : undefined };
}
