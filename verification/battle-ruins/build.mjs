// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 두 판 모두 같은 Vite 설정으로 굽는다. 이전 판은 비교할 파일만 지정한 통합 커밋에서 읽는다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '../..'), dir = join(root, '.local-data');
const base = '56dafc852c149a4a56db1aaa3cae40f812617a86', side = process.argv[2];
if (!['a', 'b', 'probe'].includes(side)) throw Error('판 이름은 a, b, probe 가운데 하나');
const outDir = join(dir, 'dist', side, 'game-map');
const targets = /^game-map\/src\/battle\/(?:ruins|ruin-[a-z-]+|batch|cut|work)\.js$/;
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd();
const seen = new Set();
const old = {
  name: 'ruins-before', enforce: 'pre',
  load(id) {
    const file = relative(root, id);
    if (!targets.test(file)) return null;
    seen.add(file);
    return git('show', base + ':' + file) + '\n';
  },
};
const plugins = side === 'a' ? [old] : side === 'probe' ? [(await import('../battle-hotpath/scan.mjs')).battleProbe(root)] : [];
process.chdir(join(root, 'game-map'));
await build({ base: '/game-map/', plugins, build: { outDir, emptyOutDir: true }, logLevel: 'warn' });
if (side === 'a' && ['batch', 'cut', 'ruin-rubble', 'ruin-lay', 'ruins'].some(s => !seen.has('game-map/src/battle/' + s + '.js'))) {
  throw Error('이전 판에 빠진 파일');
}
const files = git('ls-files', '--cached', '--others', '--exclude-standard', '--', 'game-map/src/battle').split('\n').filter(s => targets.test(s));
const info = { side, base, head: git('rev-parse', 'HEAD'), files: {} };
for (const f of side === 'a' ? [...seen].sort() : files) info.files[f] = side === 'a' ? git('rev-parse', base + ':' + f) : git('hash-object', f);
info.assets = createHash('sha256').update(readFileSync(join(outDir, 'battle-prefetch.json'))).digest('hex');
mkdirSync(join(dir, 'results'), { recursive: true });
const text = JSON.stringify(info, null, 2) + '\n';
writeFileSync(join(dir, 'results', side + '-build.json'), text);
writeFileSync(join(outDir, '..', 'build.json'), text);
console.log('완료', side, outDir, '잔해 코드', Object.keys(info.files).length, info.assets);
