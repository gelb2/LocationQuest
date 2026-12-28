// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 따로 굽는 웹 빌드(.local-data/dist, .local-data/cheat-build)가 어느 커밋에서 나왔는지 폴더 옆의 commit 파일에 적는다. 정리 도구(scripts/clean-builds)가 정리한 판과 남긴 판을 기록할 때 읽는다.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 게임의 웹 빌드가 읽는 자리. 커밋과 다른 내용이 있는지 이 범위에서 확인한다. */
export const sources = ['game-map', 'game-mode', 'src/shared', 'package-lock.json'];
const commitName = /^[0-9a-f]{40}$/, apart = /\/\.local-data\/(?:dist\/[^/]+|cheat-build)\/game-map$/;

/** 저장소에 넣는 폴더나 배포하는 폴더에는 적지 않는다. */
export function recordCommit(out, root = fileURLToPath(new URL('../..', import.meta.url))) {
  if (!apart.test(out)) return;
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', timeout: 20000 }).stdout?.trim() ?? '';
  const head = git('rev-parse', 'HEAD');
  if (commitName.test(head)) writeFileSync(join(dirname(out), 'commit'), head + (git('status', '--porcelain', '--', ...sources) ? ' 고친 파일 있음' : '') + '\n');
}

const read = path => { try { return readFileSync(path, 'utf8'); } catch { return ''; } };
/** 빌드 폴더의 commit 이나 앱에 넣은 source.json 에 적힌 커밋. 없으면 undefined. */
export function readCommit(folder) {
  const [commit, ...rest] = read(join(folder, 'commit')).trim().split(' ');
  if (commitName.test(commit)) return { commit, changed: rest.length > 0 };
  try {
    const source = JSON.parse(read(join(folder, 'source.json')));
    if (commitName.test(source.commit)) return { commit: source.commit, changed: source.changed === true };
  } catch { /* 앱에 넣는 폴더가 아니다 */ }
}
