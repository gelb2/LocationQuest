// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { whileLoading } from '../shared/while-loading.js';

/** 첫 로딩의 묶음이 오고 있으면 그 조각을 기다리는 준비를 멈춘 것으로 치지 않는 `whileLoading`. */
export const waitWithShelf = shelf => (work, ...rest) => whileLoading(shelf ? shelf.heard(work) : work, ...rest);
