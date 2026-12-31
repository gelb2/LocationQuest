// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 재질만 바꿔 재는 검사판에서만 사용한다. 같은 Vite 결과물에서 옛 재질과 현재 재질을 고른다.
// v1.0.66과 비교 기준의 mapped/spatial.js는 같다. 1층이 뚫린 구조와 붕괴·배치·계절 처리는 비교 기준을 따른다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve, relative, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const base = '56dafc852c149a4a56db1aaa3cae40f812617a86';
const root = resolve(import.meta.dirname, '../..');
const targets = /^game-map\/src\/battle\/(?:ruins|ruin-[a-z-]+|batch|cut|work)\.js$/;
const original = (commit, file) => execFileSync('git', ['show', commit + ':' + file], { cwd: root, encoding: 'utf8' });

export function compareSurface(text) {
  const once = (from, to) => {
    assert.equal(text.split(from).length, 2, from);
    text = text.replace(from, to);
  };
  once('import { hashId }', 'import { hashId, buildingStyle }');
  // 남은 벽의 속성까지 그대로 채운 뒤 실제 그릴 재질만 바꾼다. 바닥의 조각 크기·기울기·판정 색도 보존한다.
  once('const { skin, style } = wallOf(item, mats.facades);', `const { skin, style } = wallOf(item, mats.facades);
    const previous = buildingStyle(item), old = globalThis.__formerSurface === true;
    const wallMat = mats.facades[old ? previous : style];
    const now = b.facadeMat ?? paint.shardOf(item), shard = old ? paint.shards[previous] : now;
    b.__surface = { old, previous, style, actual: mats.facades.indexOf(wallMat), now: paint.shards.indexOf(now),
      used: paint.shards.indexOf(shard), shard, wallMat };`);
  once('eachPiece(wall, mats.facades[style],', 'eachPiece(wall, wallMat,');
  once('groundParts.put(grp.userData, geometry, mat, helper, mat === b.facadeMat',
    'groundParts.put(grp.userData, geometry, mat === now ? shard : mat, helper, mat === b.facadeMat');
  return text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = 'game-map/src/mapped/spatial.js';
  assert.equal(original(base, file), original('v1.0.66', file));
  const seen = new Set();
  const baseline = {
    name: 'ruin-material-check', enforce: 'pre',
    load(id) {
      const path = relative(root, id);
      if (!targets.test(path)) return null;
      const source = original(base, path);
      seen.add(path);
      return path.endsWith('/ruin-rubble.js') ? compareSurface(source) : source;
    },
  };
  const outDir = join(root, '.local-data', 'dist', 'material', 'game-map');
  process.chdir(join(root, 'game-map'));
  await build({ base: '/game-map/', plugins: [baseline], build: { outDir, emptyOutDir: true }, logLevel: 'warn' });
  for (const file of ['batch', 'cut', 'ruin-rubble', 'ruin-paint', 'ruin-lay', 'ruins']) assert.ok(seen.has('game-map/src/battle/' + file + '.js'));
  console.log('재질 대조판', outDir, '기준 코드', seen.size);
}
