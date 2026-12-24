// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 치트 빌드. `code` 를 붙이면 앞에 만든 지도 자료를 그대로 두고 스크립트와 스타일만 다시 넣는다.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), out = join(root, '.local-data/cheat-build/game-map');
const code = process.argv.includes('code');
if (code && !existsSync(join(out, 'cities'))) throw new Error('지도 자료가 든 치트 빌드가 없습니다. npm run build:cheat 를 먼저 실행하세요.');
if (code) for (const name of readdirSync(join(out, 'assets'))) if (/-[\w-]{8}\.(?:js|css)$/.test(name)) rmSync(join(out, 'assets', name));
const { status } = spawnSync('npm', ['run', '-s', 'build', '--workspace', 'game-map', '--', '--base', '/game-map/', '--outDir', out, code ? '--no-emptyOutDir' : '--emptyOutDir'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, LQ_CHEAT: '1', NODE_NO_WARNINGS: '1', ...code && { LQ_CODE_ONLY: '1' } } });
process.exit(status ?? 1);
