// 경로와 다른 담당의 코드 위치. 지도 코드(game-map/src)와 공통 약속은 저장소 안의 자리를 먼저 보고,
// 병합 전에는 작업 폴더의 같은 파일을 쓴다. 환경 변수로 폴더를 가리킬 수도 있다.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fileHash, readJson } from './io.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const HERE = here;
export const GAME_MAP = resolve(here, '../../..');
export const REPO = resolve(GAME_MAP, '..');
export const CACHE = process.env.FACTORY_CACHE ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache');
export const SEOUL = join(CACHE, 'seoul');
export const F = join(SEOUL, 'factory');
export const OUT = process.env.FACTORY_VERIFY_OUT ?? join(F, 'verify');
export const FACTS = process.env.FACTORY_FACTS_DIR ?? join(F, 'facts');
export const SHAPE = process.env.FACTORY_SHAPE_OUT ?? join(F, 'shape');
export const LANDMARKS = join(F, 'landmarks', 'list.json');
export const MODELS = process.env.FACTORY_MODELS_DIR ?? join(F, 'agents', 'models');
export const RUN_TILES = join(F, 'run', 'tiles');
export const PLACES = join(SEOUL, 'places');

const WT = process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest';
const pick = (label, env, list, probe) => {
  const root = [process.env[env], ...list].find(dir => dir && existsSync(join(dir, probe)));
  if (!root) throw new Error(`${label}을(를) 찾지 못했습니다(${env}로 폴더를 가리키세요): ${probe}`);
  return root;
};

/** 부품 조립과 재질(`materials`): src/world-real/factory */
export const FACTORY_DIR = pick('materials의 factory 폴더', 'VERIFY_FACTORY_DIR',
  [join(GAME_MAP, 'src/world-real/factory'), `${WT}/materials/game-map/src/world-real/factory`], 'parts-mesh.js');
/** 지도에 설정을 거는 순수 함수(`mapuse`): src/mapped/building-settings.js */
export const SETTINGS_DIR = pick('mapuse의 mapped 폴더', 'VERIFY_SETTINGS_DIR',
  [join(GAME_MAP, 'src/mapped'), `${WT}/mapuse/game-map/src/mapped`], 'building-settings.js');
/** 모형 등록표(`mapuse`): src/world-real/building-use.js */
export const USE_DIR = pick('mapuse의 world-real 폴더', 'VERIFY_USE_DIR',
  [join(GAME_MAP, 'src/world-real'), `${WT}/mapuse/game-map/src/world-real`], 'building-use.js');
/** 공통 약속(`store`): src/shared/buildings */
export const SHARED_DIR = pick('공통 약속 폴더', 'SHARED_BUILDINGS',
  [join(REPO, 'src/shared/buildings'), `${WT}/store/src/shared/buildings`, `${WT}/ui/src/shared/buildings`], 'contract.mjs');

export const load = (dir, file) => import(pathToFileURL(join(dir, file)).href);

/** 조각 폴더: 제작기가 만든 것을 먼저, 없으면 저장소의 지도 자료. */
export function tileRoots() {
  // LQ_TILES_DIRS가 먼저다(shape/paths.mjs와 같은 순서).
  const roots = (process.env.LQ_TILES_DIRS ?? '').split(':').filter(dir => dir && existsSync(join(dir, 'index.json')));
  if (existsSync(RUN_TILES)) for (const zone of readdirSync(RUN_TILES).sort()) {
    const dir = join(RUN_TILES, zone, 'public', 'tiles');
    if (existsSync(join(dir, 'index.json'))) roots.push(dir);
  }
  const pub = join(GAME_MAP, 'public/cities/seoul/tiles');
  if (existsSync(join(pub, 'index.json'))) roots.push(pub);
  return roots;
}

export function zoneTiles(zone) {
  const file = join(PLACES, `${zone}-manifest.json`);
  if (!existsSync(file)) throw new Error(`구역 목록이 없습니다: ${zone}`);
  const { tiles_east: east, tiles_south: south } = readJson(file).zone;
  const out = [];
  for (let e = east[0]; e <= east[1]; e++) for (let s = south[0]; s <= south[1]; s++) out.push(`${e}_${s}`);
  return out;
}

export const fileHashOf = fileHash;

/** 대조표가 있는 조각 전부(--all). */
export const allFactsTiles = () => readdirSync(FACTS).filter(n => /^-?\d+_-?\d+\.json\.gz$/.test(n)).map(n => n.slice(0, -8)).sort();
