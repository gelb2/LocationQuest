// 앱의 지도와 소리는 공개 웹과 다른 폴더에 만든다. 원래 지도 빌드가 쓰는 굽기, 압축과 검사는 그대로 쓴다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha, siteDirectory, walk } from './files.mjs';

export function site(root, own, cheat, built, step, stress = false) {
  const folder = siteDirectory(root, cheat);
  const config = join(own, 'scripts/desktop.config.mjs'), stamp = join(folder, 'inputs.json');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const inputs = [config, join(own, 'scripts/site.mjs'), join(own, 'scripts/edition.mjs'), ...walk(join(own, 'web')).map(([, file]) => file).sort()];
  const parts = ['game-map', 'game-mode', 'src/shared', 'package-lock.json'];
  const id = JSON.stringify({ game: git('rev-parse', ...parts.map(name => 'HEAD:' + name)), cheat, stress,
    files: inputs.map(file => [file.slice(own.length), sha(readFileSync(file))]) });
  const dirty = () => git('status', '--porcelain', '--', ...parts).length > 0;
  if (built) {
    if (dirty() || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== id) {
      throw new Error('이 판의 앱용 웹 빌드가 없습니다. --built를 빼고 다시 만드세요.');
    }
    return folder;
  }
  rmSync(stamp, { force: true });
  const vite = join(root, 'node_modules/vite/bin/vite.js');
  const build = (part, extra) => step(part, process.execPath,
    [vite, 'build', '--base', '/' + part + '/', '--outDir', join(folder, part), '--emptyOutDir', ...extra],
    { cwd: join(root, part), env: { ...process.env, LQ_CHEAT: cheat ? '1' : '0', LQ_APP_STRESS: stress ? '1' : '0', LQ_CODE_ONLY: '0' } });
  build('game-map', ['--config', config]);
  if (!cheat) build('game-mode', []);
  if (!dirty()) writeFileSync(stamp, id);
  return folder;
}
