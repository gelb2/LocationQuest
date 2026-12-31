// 웹 빌드를 앱에 넣을 폴더 하나로 만든다. 맥과 윈도는 desktop/tauri/scripts/app.mjs, 아이폰과 아이패드는 ios/scripts/build.mjs 가 부른다.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seoulDirectory, seoulDirectoryData } from '../../scripts/seoul-directory.mjs';
import { nameable, named, service } from '../../scripts/app-name.mjs';
import { defaultsText } from '../../scripts/argos-copy-defaults.mjs';
import { editsOf } from '../../src/shared/buildings/publish.mjs';
import { outputs, tainted } from '../../verification/cheat/cheat-free.mjs';
import { standaloneEntry } from '../../src/shared/server/map-entry.mjs';
import { standaloneBundle } from '../../verification/standalone-bundle.mjs';
import { adFiles, answers, chosen, chosenForMode, differences, place, siteDirectory, stageDestination, standaloneSiteDirectory, unnamed, walk } from './files.mjs';
import { site, siteMode } from './site.mjs';
import { versionOf } from './version.mjs';

export const root = fileURLToPath(new URL('../../', import.meta.url)), own = fileURLToPath(new URL('../', import.meta.url));
const cache = standaloneSiteDirectory(root), lock = cache + '.lock';
const webCaches = [siteDirectory(root, false), siteDirectory(root, true), cache, lock];
/** 러스트가 구운 것. 플랫폼마다 그 안의 폴더가 다르다. */
export const target = join(root, '.local-data/tauri/target');

export function step(name, command, rest, options = {}) {
  runStep(name, command, rest, options, status => process.exit(status));
}

function runStep(name, command, rest, options, failed) {
  console.log('▸ ' + name);
  const began = Date.now(), { status, error, signal } = spawnSync(command, rest, { cwd: root, stdio: 'inherit', ...options });
  if (error) throw error;
  if (signal || status === null) throw new Error(name + ' 중단 ' + (signal ?? ''));
  if (status) { console.error(name + ' 실패'); return failed(status); }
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
  web = stageDestination(web, webCaches);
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
  place(files, texts, web, webCaches);
  const marked = tainted(outputs(web));
  if (!cheat && marked.length) throw new Error('정식 앱에 치트 코드가 있습니다: ' + marked.join(', '));
  if (cheat && !marked.length) throw new Error('치트 빌드가 아닙니다.');
  const old = unnamed(web);
  if (old.length) throw new Error(`앱에 ${service} 라는 이름이 남았습니다: ` + old.join(', '));
  console.log(`  파일 ${files.size + texts.size}개, 치트 표식 ${marked.length}개`);
  return { files, texts };
}

export function brandMode(files, texts, appTitle) {
  for (const [name, path] of files) {
    if (!nameable(name)) continue;
    const bytes = readFileSync(path), branded = named(name, bytes, appTitle);
    if (branded !== bytes) {
      texts.set(name, branded);
      files.delete(name);
    }
  }
}

export function modeAnswers(mode, options) {
  const texts = answers(options);
  if (mode === 'explore') texts.delete('api/argos-copy.json');
  return texts;
}

export function stageMode({ web, source, mode, appTitle, built = false }) {
  if (!standaloneEntry(mode) || typeof appTitle !== 'string' || !appTitle.trim()) throw new Error('A standalone mode and app title are required.');
  const destination = stageDestination(web, webCaches);
  // Keep the intermediate build stable throughout staging.
  const stageStep = (name, command, args, options) => runStep(name, command, args, options, status => {
    throw new Error(`${name} failed (${status})`);
  });
  mkdirSync(dirname(lock), { recursive: true });
  mkdirSync(lock);
  try {
    const folder = siteMode(root, own, built, stageStep);
    stageStep('첫 로딩 파일 검사', process.execPath, ['verification/check-launch-files.mjs', folder]);
    const files = chosenForMode(root, mode, { built: folder });
    for (const city of ['tiles', 'cities/seoul/tiles']) {
      const path = files.get(`game-map/${city}/index.json`);
      if (!path || !Object.keys(JSON.parse(readFileSync(path, 'utf8')).tiles ?? {}).length) throw new Error('Missing map tiles: ' + city);
    }
    if (mode === 'battle') {
      const tracks = JSON.parse(readFileSync(join(root, 'game-mode/src/ui/music-tracks.json'), 'utf8')).filter(track => track.audio && !track.videoId);
      if (!tracks.length) throw new Error('앱에 넣을 곡이 없습니다.');
      for (const { audio } of tracks) if (!files.has('game-mode/audio/ost/' + audio)) throw new Error('앱에 없는 곡 ' + audio);
    }
    const texts = modeAnswers(mode, { copy: mode === 'battle' ? defaultsText() : undefined, edits: editsOf('seoul'), gwangjuEdits: editsOf('gwangju') });
    texts.set('source.json', JSON.stringify(source));
    if (mode === 'explore') for (const [name, text] of seoulDirectoryData()) texts.set(name, text);
    brandMode(files, texts, appTitle);
    standaloneBundle(mode, [...files.keys(), ...texts.keys()]);
    place(files, texts, destination, webCaches);
    standaloneBundle(mode, walk(destination).map(([name]) => name));
    const delivery = differences(files, texts, destination);
    const marked = tainted(outputs(destination)), old = unnamed(destination);
    if (delivery.wrong.length || marked.length || old.length) throw new Error([...delivery.wrong, ...marked, ...old].join('\n'));
    stageStep('치트 검사', process.execPath, ['verification/cheat/cheat-free.mjs', destination, `--mode=${mode}`]);
    const staged = new Map([...files.keys()].map(name => [name, join(destination, name)]));
    return { files: staged, texts, ...delivery };
  } finally {
    rmSync(lock, { recursive: true });
  }
}
