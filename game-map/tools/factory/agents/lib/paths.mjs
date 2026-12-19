// 경로 하나로 모은다. 작업 폴더(저장소)와 그 옆의 다른 담당 작업 폴더, 캐시를 찾는다.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIB = dirname(fileURLToPath(import.meta.url));
export const AGENTS = resolve(LIB, '..');
export const REPO = resolve(AGENTS, '../../../..');
export const WT = process.env.LQ_WT ?? resolve(REPO, '..');
export const HUB = process.env.LQ_MAIN ?? '/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest';
export const CACHE = process.env.LQ_CACHE ?? join(HUB, 'game-map/.terrain-cache');
export const F = join(CACHE, 'seoul/factory');
export const OUT = process.env.LQ_AGENTS_OUT ?? join(F, 'agents');
export const PLAN = process.env.LQ_PLAN ?? '/Users/sokol/.claude/jobs/da970725/tmp/an/EDITOR-PLAN.md';
const SIBLINGS = ['store', 'mapuse', 'revive', 'materials', 'landmarks', 'run', 'facts', 'shape', 'sources', 'verify', 'baseline', 'audit', 'canon', 'layers'];

/** 저장소 안의 상대 경로를 찾는다. 이 작업 폴더에 있으면 그것을, 없으면 옆 담당의 작업 폴더에서(아직 병합 전이므로). */
export function locate(rel) {
  if (rel === '@plan') return { root: dirname(PLAN), path: PLAN, from: 'plan' };
  const roots = [REPO, ...SIBLINGS.map(name => join(WT, name))];
  for (const root of roots) if (existsSync(join(root, rel))) return { root, path: join(root, rel), from: root === REPO ? 'repo' : root.split('/').pop() };
  throw new Error(`파일을 찾지 못했다: ${rel}`);
}
export const sibling = name => join(WT, name);
