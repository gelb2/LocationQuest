// 입력을 읽는다: 지도 조각(건물 값), 대조표(facts), 모양 설정(shape), 덮어쓰기, 명단, 부품 모형.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { F, FACTS, LANDMARKS, MODELS, SHAPE, SHARED_DIR, fileHashOf, load, tileRoots } from './paths.mjs';
import { readIfExists, readJson } from './io.mjs';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';

const contract = await load(SHARED_DIR, 'contract.mjs');
const catalog = await load(SHARED_DIR, 'catalog.mjs');
export const { facadePreset } = catalog;
export const { checkSettings, mergeSettings } = contract;

const indexCache = new Map();
function indexOf(root) {
  if (!indexCache.has(root)) indexCache.set(root, JSON.parse(readFileSync(join(root, 'index.json'), 'utf8')));
  return indexCache.get(root);
}

/** 조각의 층 파일들을 읽어 장면으로. 조각 폴더가 없으면 null. */
export function loadScene(tile) {
  for (const root of tileRoots()) {
    const index = indexOf(root), entry = index.tiles[tile];
    if (!entry) continue;
    const layers = {};
    for (const name of tileLayers) {
      const prefix = join(root, tile, `${name}-${entry.layers[name][0].slice(0, 12)}`);
      const file = existsSync(prefix + '.json') ? prefix + '.json' : prefix + '.json.gz';
      if (!existsSync(file)) return { error: `층 파일이 없습니다: ${file}` };
      layers[name] = readJson(file);
    }
    return { scene: tileScene(index, tile, layers), root };
  }
  return { error: '지도 조각이 없습니다' };
}

export const factsFile = tile => join(FACTS, `${tile}.json.gz`);
export const hasFacts = tile => existsSync(factsFile(tile));

/** 덮어쓰기(편집기)를 담은 폴더의 조각 파일. 건물마다 `o: 1`이 있으면 설정을 편집기가 정한 것으로 센다. */
export function loadTileInputs(tile, { overrides } = {}) {
  const facts = readJson(factsFile(tile));
  const shapeFile = join(SHAPE, `${tile}.json.gz`);
  const shape = existsSync(shapeFile) ? readJson(shapeFile) : null;
  const over = overrides ? readIfExists(join(overrides, `${tile}.json.gz`)) : null;
  return { facts, shape, over, inputs: { [`facts/${tile}`]: fileHashOf(factsFile(tile)), ...(shape ? { [`shape/${tile}`]: fileHashOf(shapeFile) } : {}) } };
}

let landmarkMap;
/** 명단: 건물키 → { id, name, class, kind, today }. 건물 종류(building, gate)만 모형이 필요하다. */
export function loadLandmarks() {
  if (landmarkMap) return landmarkMap;
  landmarkMap = new Map();
  if (!existsSync(LANDMARKS)) return landmarkMap;
  for (const item of readJson(LANDMARKS).items ?? []) {
    for (const key of item.keys ?? []) if (/^(gis_buildings\/\d{14}|osm\/(way|relation)\/\d+)$/.test(key) && !landmarkMap.has(key)) landmarkMap.set(key, { id: item.id, name: item.name, class: item.class, kind: item.kind, zone: item.zone });
  }
  return landmarkMap;
}

/** 부품 모형 파일: `parts:<해시>` → JSON. 에이전트의 모형 폴더와 검증이 고쳐 쓴 폴더(extra)를 본다. */
export function loadPartsModel(id, extra) {
  const hash = String(id ?? '').replace(/^parts:/, '');
  for (const dir of [extra, MODELS].filter(Boolean)) {
    const file = join(dir, `${hash}.json`);
    if (existsSync(file)) return { json: JSON.parse(readFileSync(file, 'utf8')), file };
  }
  return null;
}

let judgedMap;
/** 판정 기록(F/agents/judgements.jsonl)에서 명소 번호 → 통과 여부(마지막 줄 기준). */
export function loadJudged() {
  if (judgedMap) return judgedMap;
  judgedMap = new Map();
  const file = join(F, 'agents', 'judgements.jsonl');
  if (!existsSync(file)) return judgedMap;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row.landmark) judgedMap.set(row.landmark, row.verdict === 'pass'); } catch { /* 깨진 줄은 건너뛴다 */ }
  }
  return judgedMap;
}
