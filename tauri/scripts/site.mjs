// 앱의 지도와 소리는 공개 웹과 다른 폴더에 만든다. 원래 지도 빌드가 쓰는 굽기, 압축과 검사는 그대로 쓴다.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { named } from '../../scripts/app-name.mjs';
import { sha, siteDirectory, walk } from './files.mjs';

/** 앱용 빌드의 화면과 이름표에 앱의 이름을 적는다. 공개 웹의 빌드는 건드리지 않는다. */
export function nameSite(root, folder) {
  const map = join(folder, 'game-map');
  for (const part of ['', 'assets']) for (const file of readdirSync(join(map, part)).filter(name => /\.(?:html|js)$/.test(name))) {
    const path = join(map, part, file), bytes = readFileSync(path), mine = named(path, bytes);
    if (mine !== bytes) writeFileSync(path, mine);
  }
  writeFileSync(join(folder, 'manifest.webmanifest'), named('manifest.webmanifest', readFileSync(join(root, 'public/manifest.webmanifest'))));
}

export function site(root, own, cheat, built, step) {
  const folder = siteDirectory(root, cheat);
  const config = join(own, 'scripts/site.config.mjs'), stamp = join(folder, 'inputs.json');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const inputs = [config, join(own, 'scripts/site.mjs'), join(own, 'scripts/edition.mjs'), join(root, 'scripts/app-name.mjs'), join(root, 'public/manifest.webmanifest'), ...walk(join(own, 'web')).map(([, file]) => file).sort()];
  const parts = ['game-map', 'game-mode', 'src/shared', 'package-lock.json'];
  const id = JSON.stringify({ game: git('rev-parse', ...parts.map(name => 'HEAD:' + name)), cheat,
    files: inputs.map(file => [relative(own, file), sha(readFileSync(file))]) });
  const dirty = () => git('status', '--porcelain', '--', ...parts).length > 0;
  if (built) {
    if (dirty() || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== id) {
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
    [vite, 'build', '--base', '/' + part + '/', '--outDir', join(folder, part), '--emptyOutDir', ...extra],
    { cwd: join(root, part), env: { ...process.env, LQ_CHEAT: cheat ? '1' : '0', LQ_CODE_ONLY: '0' } });
  build('game-map', ['--config', config]);
  if (!cheat) build('game-mode', []);
  nameSite(root, folder);
  if (!dirty()) writeFileSync(stamp, id);
  return folder;
}
