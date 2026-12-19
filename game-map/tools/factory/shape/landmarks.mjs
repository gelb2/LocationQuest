import { existsSync } from 'node:fs';
import { fileHash, readJson } from './io.mjs';
import { isBuildingKey } from './shared.mjs';
import { LANDMARKS } from './paths.mjs';

/** 명소 명단(F/landmarks/list.json)의 건물키 집합과 입력 해시. 명단에 든 건물에는 시설 공통 현관을 붙이지 않는다. */
export function loadLandmarkKeys(path = LANDMARKS) {
  if (!existsSync(path)) return { keys: new Set(), hash: null, items: 0 };
  const list = readJson(path);
  const keys = new Set();
  for (const item of list.items ?? []) for (const key of item.keys ?? []) if (isBuildingKey(key)) keys.add(key);
  return { keys, hash: fileHash(path), items: (list.items ?? []).length };
}
