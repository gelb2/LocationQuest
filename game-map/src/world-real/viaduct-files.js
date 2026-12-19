// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// tools/geography/viaducts.py가 쓴 조각별 파일. 조각을 열 때 그 조각의 것만 받는다.
let files = {};
try { files = import.meta.glob('./viaducts/*.json', { import: 'default' }); } catch { /* Node의 시험에는 묶음이 없다 */ }

/** The viaducts and bridges of a tile, or undefined where it has none. */
export const loadViaducts = id => files[`./viaducts/${id}.json`]?.();
