// 정본 [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sources } from '../../game-map/tools/build-commit.mjs';

export const root = fileURLToPath(new URL('../..', import.meta.url));
const icons = ['apple-touch-icon.png', 'favicon.ico', 'icon.svg', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png'];
const inputs = [...sources, ...icons.map(file => 'public/' + file)];
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
export const head = () => git('rev-parse', 'HEAD');

export function checkSource(commit) {
  if (!/^[a-f0-9]{40}$/.test(commit)) throw Error('40자리 웹 판본이 필요합니다.');
  if (git('status', '--porcelain', '--', ...inputs)) throw Error('저장하지 않은 웹 입력이 있습니다.');
  git('diff', '--exit-code', '--quiet', commit, 'HEAD', '--', ...inputs);
}

export async function version(folder) {
  const value = (await readFile(join(folder, 'commit'), 'utf8')).trim();
  if (!/^[a-f0-9]{40}$/.test(value)) throw Error('웹 판본이 없거나 변경이 섞였습니다.');
  return value;
}

// 현재 소스의 독립 웹 두 부분만 만든다. 기존 폴더 재사용·브랜치 전환·배포 없음.
export async function build(name) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(name)) throw Error('새 폴더 이름 하나가 필요합니다.');
  const sha = head();
  checkSource(sha);
  const dist = join(root, '.local-data', 'dist');
  const folder = join(dist, name);
  await mkdir(dist, { recursive: true });
  await mkdir(folder);
  // 검사 대본이 `__battle` 을 읽으므로 치트 빌드로 굽는다. 운영 빌드로 구운 옛 기준은 다시 만든다.
  const env = { ...process.env, GOMAXPROCS: '2', RAYON_NUM_THREADS: '2', LQ_CHEAT: '1' };
  const settings = { cwd: root, env, stdio: 'inherit' };
  try {
    execFileSync('npm', ['run', 'build', '--workspace', 'game-map', '--',
      '--base', '/game-map/', '--outDir', join(folder, 'game-map')], settings);
    const record = await version(folder);
    await writeFile(join(folder, 'commit'), '빌드 중\n');
    if (record !== sha) throw Error('지도를 만드는 사이 판본이 변경되었습니다.');
    execFileSync(join(root, 'node_modules/.bin/vite'), ['build', 'game-mode', '--base', '/game-mode/',
      '--outDir', join(folder, 'game-mode')], settings);
    for (const file of icons) await cp(join(root, 'public', file), join(folder, file), { force: false, errorOnExist: true });
    checkSource(sha);
    if (head() !== sha) throw Error('두 웹의 판본이 다릅니다.');
    await writeFile(join(folder, 'commit'), sha + '\n');
  } catch (error) {
    await writeFile(join(folder, 'commit'), '빌드 미완료\n');
    throw error;
  }
  return folder;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await build(process.argv[2]));
}
