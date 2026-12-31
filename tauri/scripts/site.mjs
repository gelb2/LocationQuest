// 앱의 지도와 소리는 공개 웹과 다른 폴더에 만든다. 원래 지도 빌드가 쓰는 굽기, 압축과 검사는 그대로 쓴다.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { nameable, named } from '../../scripts/app-name.mjs';
import { integrityFile, recordModeIntegrity, sha, siteDirectory, standaloneSiteDirectory, unlinkedPath, walk } from './files.mjs';

/** 앱용 빌드의 화면과 이름표에 앱의 이름을 적는다. 공개 웹의 빌드는 건드리지 않는다. */
export function nameSite(root, folder) {
  const map = unlinkedPath(join(folder, 'game-map'));
  for (const part of ['', 'assets']) for (const file of readdirSync(unlinkedPath(join(map, part))).filter(nameable)) {
    const path = unlinkedPath(join(map, part, file)), bytes = readFileSync(path), mine = named(path, bytes);
    if (mine !== bytes) writeFileSync(path, mine);
  }
  writeFileSync(unlinkedPath(join(folder, 'manifest.webmanifest')), named('manifest.webmanifest', readFileSync(join(root, 'public/manifest.webmanifest'))));
}

export function site(root, own, cheat, built, step) {
  return buildSite(root, own, siteDirectory(root, cheat), cheat, built, step);
}

export function siteMode(root, own, built, step) {
  return buildSite(root, own, standaloneSiteDirectory(root), false, built, step, true);
}

function buildSite(root, own, destination, cheat, built, step, standalone = false) {
  const folder = unlinkedPath(destination), config = join(own, 'scripts/site.config.mjs');
  const stamp = unlinkedPath(join(folder, 'inputs.json')), integrity = join(folder, integrityFile);
  const manifest = unlinkedPath(join(folder, 'manifest.webmanifest'));
  const out = part => unlinkedPath(join(folder, part));
  for (const part of ['game-map', ...cheat ? [] : ['game-mode']]) out(part);
  out('game-map.lock');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const inputs = [config, ...['site', 'files', 'edition'].map(name => join(own, 'scripts', name + '.mjs')),
    ...['scripts/app-name.mjs', 'public/manifest.webmanifest', 'src/features/manage-sources/districts/words.mjs',
      'public/source-reader/reader.mjs', 'public/source-reader/history.mjs', 'public/source-reader/reader.css'].map(name => join(root, name)),
    ...walk(join(own, 'web')).map(([, file]) => file).sort()];
  const parts = ['game-map', 'game-mode', 'src/shared', 'package-lock.json'];
  const id = { game: git('rev-parse', ...parts.map(name => 'HEAD:' + name)), cheat,
    files: inputs.map(file => [relative(own, file), sha(readFileSync(file))]) };
  const cacheStamp = () => JSON.stringify({ ...id, ...standalone && { integrity: sha(readFileSync(unlinkedPath(integrity))) } });
  const dirty = () => git('status', '--porcelain', '--', ...parts).length > 0;
  if (built) {
    if (dirty() || !existsSync(stamp) || standalone && !existsSync(integrity) || readFileSync(stamp, 'utf8') !== cacheStamp()) {
      throw new Error('이 판의 앱용 웹 빌드가 없습니다. --built를 빼고 다시 만드세요.');
    }
    return folder;
  }
  rmSync(stamp, { force: true });
  // 그리기 조건을 어긴 코드나 장면이 있으면 굽기 전에 멈춘다. 표식을 먼저 지워, 걸린 판에서 `--built` 로 앞의 빌드를 쓰지 못하게 한다. 맥, 윈도, 아이폰, 아이패드의 정식 앱이 모두 이 길로 굽는다.
  // 측정용 치트빌드는 stage.mjs 의 `rules` 가 켜질 때까지 목록만 찍고 이어 간다.
  for (const check of ['draw-rules', 'draw-scene']) step('그리는 조건 검사', process.execPath, [`verification/check-${check}.mjs`, ...cheat ? ['--list'] : []]);
  const vite = join(root, 'node_modules/vite/bin/vite.js');
  const build = (part, extra) => step(part, process.execPath,
    [vite, 'build', '--base', '/' + part + '/', '--outDir', out(part), '--emptyOutDir', ...standalone ? ['--configLoader', 'runner'] : [], ...extra],
    { cwd: join(root, part), env: { ...process.env, LQ_CHEAT: cheat ? '1' : '0', LQ_CODE_ONLY: '0' } });
  build('game-map', ['--config', config]);
  if (standalone) recordModeIntegrity(folder);
  if (!cheat) build('game-mode', []);
  if (standalone) writeFileSync(unlinkedPath(manifest), readFileSync(join(root, 'public/manifest.webmanifest')));
  else nameSite(root, folder);
  if (!dirty()) writeFileSync(unlinkedPath(stamp), cacheStamp());
  return folder;
}
