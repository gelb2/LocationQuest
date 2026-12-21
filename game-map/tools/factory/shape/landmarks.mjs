import { landmarkOwners } from '../landmarks/ownership.mjs';
import { LANDMARKS } from './paths.mjs';

/** 명소 전용 건물에는 시설 공통 현관을 붙이지 않는다. */
export function loadLandmarkKeys(path = LANDMARKS) {
  const { byKey, hash, items } = landmarkOwners(path);
  return { keys: new Set(byKey.keys()), hash, items };
}
