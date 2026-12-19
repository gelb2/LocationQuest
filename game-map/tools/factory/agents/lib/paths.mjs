// 경로 하나로 모은다. 작업 폴더(저장소)와 그 옆의 다른 담당 작업 폴더, 캐시를 찾는다.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIB = dirname(fileURLToPath(import.meta.url));
export const AGENTS = resolve(LIB, '..');
export const REPO = resolve(AGENTS, '../../../..');
export const WT = process.env.LQ_WT ?? resolve(REPO, '..');
export const HUB = process.env.LQ_MAIN ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest');
export const CACHE = process.env.LQ_CACHE ?? join(HUB, 'game-map/.terrain-cache');
export const F = join(CACHE, 'seoul/factory');
export const OUT = process.env.LQ_AGENTS_OUT ?? join(F, 'agents');
export const PLAN = process.env.LQ_PLAN ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/SEOUL-FACTORY-DESIGN.md');
const BRANCHES = ['origin/feat/factory-models-1219', 'origin/feat/factory-store-1219', 'origin/feat/factory-mapuse-1219', 'origin/feat/factory-revive-1219', 'origin/feat/factory-audit-1219'];
const SIBLINGS = ['models', 'store', 'mapuse', 'revive', 'materials', 'landmarks', 'run', 'facts', 'shape', 'sources', 'verify', 'baseline', 'audit', 'canon', 'layers'];

/** 저장소 안의 상대 경로를 찾는다. 이 작업 폴더에 있으면 그것을, 없으면 옆 담당의 작업 폴더에서(아직 병합 전이므로). */
export function locate(rel) {
  if (rel === '@plan') return { root: dirname(PLAN), path: PLAN, from: 'plan' };
  const roots = [REPO, ...SIBLINGS.map(name => join(WT, name))];
  for (const root of roots) if (existsSync(join(root, rel))) return { root, path: join(root, rel), from: root === REPO ? 'repo' : root.split('/').pop() };
  // 작업 폴더가 지워졌고 아직 병합 전이면 담당 브랜치에서 그 폴더의 파일을 꺼내 OUT/vendor에 둔다.
  for (const branch of BRANCHES) {
    try {
      const folder = dirname(rel);
      const names = execFileSync('git', ['-C', REPO, 'ls-tree', '-r', '--name-only', branch, '--', folder], { encoding: 'utf8' }).split('\n').filter(Boolean);
      if (!names.includes(rel)) continue;
      for (const name of names) {
        const target = join(OUT, 'vendor', branch.replace(/\W+/g, '_'), name);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, execFileSync('git', ['-C', REPO, 'show', `${branch}:${name}`], { maxBuffer: 64e6 }));
      }
      return { root: join(OUT, 'vendor', branch.replace(/\W+/g, '_')), path: join(OUT, 'vendor', branch.replace(/\W+/g, '_'), rel), from: branch };
    } catch { /* 다음 브랜치 */ }
  }
  throw new Error(`파일을 찾지 못했다: ${rel}`);
}
export const sibling = name => join(WT, name);
