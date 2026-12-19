// 공통 약속(src/shared/buildings/)을 한 곳에서 불러온다. 정의를 복사하지 않는다.
// 저장소 안의 자리를 먼저 보고, 병합 전에는 SHARED_BUILDINGS(폴더)로 가리킨 곳을 쓴다.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const inRepo = resolve(here, '../../../../src/shared/buildings');
const fallback = '/Users/sokol/.claude/jobs/da970725/tmp/wt/store/src/shared/buildings';
const root = [process.env.SHARED_BUILDINGS, inRepo, fallback].find((dir) => dir && existsSync(join(dir, 'contract.mjs')));
if (!root) throw new Error('src/shared/buildings/contract.mjs 를 찾지 못했습니다(SHARED_BUILDINGS 로 폴더를 가리키세요)');

const contract = await import(pathToFileURL(join(root, 'contract.mjs')).href);
const catalog = await import(pathToFileURL(join(root, 'catalog.mjs')).href);

export const sharedRoot = root;
export const { checkSettings, normalizeSettings, canonicalJson, isBuildingKey, SETTINGS_VERSION } = contract;
export const { FACADE_PRESETS, FACADE_PRESET_NAMES, facadePreset } = catalog;
