// 공통 약속(src/shared/buildings/)을 한 곳에서 불러온다. 정의를 복사하지 않는다.
// 저장소 안의 자리를 먼저 보고, 병합 전에는 SHARED_BUILDINGS(폴더)로 가리킨 곳을 쓴다.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const inRepo = resolve(here, '../../../../src/shared/buildings');
const fallback = process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/src/shared/buildings';
// 공통 약속이 아직 병합되지 않았으면 store 브랜치(feat/factory-store-1219)에서 파일을 꺼내 임시 폴더에 둔다.
function fromStoreBranch() {
  const dir = join(tmpdir(), 'shape-shared-buildings');
  const repo = resolve(here, '../../../..');
  const names = ['contract.mjs', 'catalog.mjs'];
  try {
    const ref = 'origin/feat/factory-store-1219';
    mkdirSync(dir, { recursive: true });
    for (const name of names) writeFileSync(join(dir, name), execFileSync('git', ['-C', repo, 'show', `${ref}:src/shared/buildings/${name}`], { maxBuffer: 1 << 24 }));
    return dir;
  } catch { return null; }
}
const candidates = [process.env.SHARED_BUILDINGS, inRepo, fallback];
let root = candidates.find((dir) => dir && existsSync(join(dir, 'contract.mjs')));
if (!root) root = fromStoreBranch();
if (!root) throw new Error('src/shared/buildings/contract.mjs 를 찾지 못했습니다(SHARED_BUILDINGS 로 폴더를 가리키세요)');

const contract = await import(pathToFileURL(join(root, 'contract.mjs')).href);
const catalog = await import(pathToFileURL(join(root, 'catalog.mjs')).href);

export const sharedRoot = root;
export const { checkSettings, normalizeSettings, canonicalJson, isBuildingKey, SETTINGS_VERSION } = contract;
export const { FACADE_PRESETS, FACADE_PRESET_NAMES, facadePreset } = catalog;
