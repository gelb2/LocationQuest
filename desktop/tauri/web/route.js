// 작전 지도는 출발 전에도 방문 기록과 마지막 경로를 읽는다. 전투가 저장한 곳에서 읽되 지도 판정은 그대로 둔다.
import { readNavigationProgress as visits } from '../../../game-map/src/battle/argos-run.js';
import { readOperation as route } from '../../../game-map/src/battle/operation-plan.js';
import { progress } from './records.js';

export * from '../../../game-map/src/battle/operation-plan.js';
export const readNavigationProgress = (store, places) => visits(progress ?? store, places);
export const readOperation = store => route(progress ?? store);
