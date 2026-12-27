// 정본: [프레임 최적화의 차례](../../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례)
// 이 저장소의 훅 자리에 검사를 깐다. 모든 작업 사본과 세션이 같은 훅을 쓴다. `node verification/frame-parts/install.mjs`
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const hooks = git('config', 'core.hooksPath'), common = git('rev-parse', '--path-format=absolute', '--git-common-dir'), own = join(common, 'team/frame-parts/rule');
if (!hooks.startsWith(common)) throw new Error('훅 자리가 이 저장소 안이 아닙니다: ' + hooks);
mkdirSync(own, { recursive: true });
for (const name of ['parts.mjs', 'rule.mjs']) copyFileSync(join(import.meta.dirname, name), join(own, name));
const mark = '# 프레임 최적화의 차례(verification/frame-parts)', last = '# 여기까지 프레임 최적화의 차례', put = (name, add) => {
  const file = join(hooks, name), before = existsSync(file) ? readFileSync(file, 'utf8') : '#!/bin/sh\n';
  // 다시 깔면 앞에 깐 것을 새것으로 바꾼다. 다른 줄은 그대로 둔다.
  const lines = before.split('\n'), from = lines.indexOf(mark), to = lines.indexOf(last);
  if (from >= 0 && to > from) lines.splice(from, to - from + 1);
  const [head, ...rest] = lines;
  writeFileSync(file, [head, mark, ...add, last, ...rest].join('\n')); chmodSync(file, 0o755);
  console.log(name, from >= 0 ? '바꿈' : '넣음');
};
put('commit-msg', [`node '${own}/rule.mjs' "$1" || exit $?`]);
// 올릴 것의 목록은 표준 입력으로 온다. 먼저 받아 두고, 본 뒤에 원래 훅에 그대로 넘긴다.
put('pre-push', ['lq_refs=$(cat)', 'while read -r lq_ref lq_new lq_far lq_old; do', '  case "$lq_new" in ""|0000000000*) continue;; esac', `  node '${own}/rule.mjs' --range "" "$lq_new" </dev/null || exit 1`, 'done <<LQ_REFS', '$lq_refs', 'LQ_REFS', 'exec <<LQ_REFS', '$lq_refs', 'LQ_REFS']);
