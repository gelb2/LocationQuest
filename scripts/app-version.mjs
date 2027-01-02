// 앱의 판 번호는 웹의 운영 판 번호(main 병합 커밋의 v1.0.N 표)와 같다.
// 직접 실행하면 { version, commit, changed } 를 JSON 으로 적는다. android/app/build.gradle 이 읽는다.
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** 이 커밋에 든 가장 새 운영 판과, 그 뒤로 게임 파일이 바뀌었는지. */
export function versionOf(root, commit = 'HEAD') {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }), text = (...args) => { const { status, stdout, stderr } = git(...args); if (status) throw new Error(stderr); return stdout.trim(); };
  const tags = text('tag', '-l', 'v1.0.*').split('\n').filter(tag => /^v\d+\.\d+\.\d+$/.test(tag)).sort((a, b) => b.split('.')[2] - a.split('.')[2]);
  // 표는 main 에 있고 작업 가지는 develop 에서 나온다. 표가 붙은 병합의 develop 쪽 부모를 본다.
  const tag = tags.find(tag => [tag + '^2', tag].some(name => git('merge-base', '--is-ancestor', name, commit).status === 0));
  if (!tag) throw new Error('이 커밋에 든 운영 판이 없습니다. git fetch --tags 를 먼저 하세요.');
  const changed = git('diff', '--quiet', tag, '--', 'game-map', 'game-mode', 'public', 'src/shared', 'scripts/argos-copy-defaults.mjs').status !== 0;
  return { version: tag.slice(1), commit: text('rev-parse', commit), changed };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(versionOf(fileURLToPath(new URL('../', import.meta.url)))));
}
