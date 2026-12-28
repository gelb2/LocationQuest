// 웹 빌드를 앱에 넣을 폴더 하나로 만든다. 맥과 윈도는 desktop/tauri/scripts/app.mjs, 아이폰과 아이패드는 ios/scripts/build.mjs 가 부른다.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seoulDirectory } from '../../scripts/seoul-directory.mjs';
import { service } from '../../scripts/app-name.mjs';
import { defaultsText } from '../../scripts/argos-copy-defaults.mjs';
import { editsOf } from '../../src/shared/buildings/publish.mjs';
import { outputs, tainted } from '../../verification/cheat/cheat-free.mjs';
import { adFiles, answers, chosen, place, unnamed } from './files.mjs';
import { site } from './site.mjs';
import { versionOf } from './version.mjs';

export const root = fileURLToPath(new URL('../../', import.meta.url)), own = fileURLToPath(new URL('../', import.meta.url));
/** 러스트가 구운 것. 플랫폼마다 그 안의 폴더가 다르다. */
export const target = join(root, '.local-data/tauri/target');

export function step(name, command, rest, options = {}) {
  console.log('▸ ' + name);
  const began = Date.now(), { status, error, signal } = spawnSync(command, rest, { cwd: root, stdio: 'inherit', ...options });
  if (error) throw error;
  if (signal || status === null) throw new Error(name + ' 중단 ' + (signal ?? ''));
  if (status) { console.error(name + ' 실패'); process.exit(status); }
  console.log(`  ${((Date.now() - began) / 1000).toFixed(1)}초`);
}

/** 이 커밋의 판 번호를 적고 돌려준다. */
export function version() {
  const source = versionOf(root);
  console.log(`판 ${source.version} 커밋 ${source.commit.slice(0, 9)}${source.changed ? ' (운영 판 뒤에 게임 파일이 바뀜)' : ''}`);
  return source;
}

/** 웹 빌드를 만들어 검사하고 `web` 에 놓는다. 넣은 파일과 서버 대신 줄 글을 돌려준다. `built` 면 있는 웹 빌드를 쓴다. */
export function stage({ web, source, cheat = false, built = false }) {
  const folder = site(root, own, cheat, built, step);
  if (!cheat) {
    step('첫 로딩 파일 검사', process.execPath, ['verification/check-launch-files.mjs', folder]);
    step('치트 검사', process.execPath, ['verification/cheat/cheat-free.mjs', folder]);
  }

  console.log('▸ 앱에 넣을 파일');
  const files = chosen(root, cheat);
  const texts = answers({ copy: defaultsText(), edits: editsOf('seoul'), gwangjuEdits: editsOf('gwangju') }).set('source.json', JSON.stringify(source));
  for (const [name, text] of seoulDirectory()) texts.set(name, text);
  const cityTiles = (label, key) => {
    const path = files.get(key);
    if (!path) throw new Error(`앱에 ${label} 지도 목록이 없습니다: ${key}`);
    const count = Object.keys(JSON.parse(readFileSync(path, 'utf8')).tiles ?? {}).length;
    if (!count) throw new Error(`앱에 ${label} 지도 조각이 없습니다: ${key}`);
    return count;
  };
  const gwangjuTiles = cityTiles('경기도 광주시', 'game-map/tiles/index.json');
  const seoulTiles = cityTiles('서울', 'game-map/cities/seoul/tiles/index.json');
  const tracks = JSON.parse(readFileSync(join(root, 'game-mode/src/ui/music-tracks.json'), 'utf8')).filter(track => track.audio && !track.videoId);
  for (const { audio } of tracks) if (!files.has('game-mode/audio/ost/' + audio)) throw new Error('앱에 없는 곡 ' + audio);
  if (!tracks.length) throw new Error('앱에 넣을 곡이 없습니다.');
  // 빠진 광고 파일과 지도 폴더는 `chosen` 이 이름을 대고 멈춘다.
  console.log(`  기기 곡 ${tracks.length}개, 광고 파일 ${adFiles.length}개, 지도 조각 광주 ${gwangjuTiles}칸·서울 ${seoulTiles}칸`);
  place(files, texts, web);
  const marked = tainted(outputs(web));
  if (!cheat && marked.length) throw new Error('정식 앱에 치트 코드가 있습니다: ' + marked.join(', '));
  if (cheat && !marked.length) throw new Error('치트 빌드가 아닙니다.');
  const old = unnamed(web);
  if (old.length) throw new Error(`앱에 ${service} 라는 이름이 남았습니다: ` + old.join(', '));
  console.log(`  파일 ${files.size + texts.size}개, 치트 표식 ${marked.length}개`);
  return { files, texts };
}
