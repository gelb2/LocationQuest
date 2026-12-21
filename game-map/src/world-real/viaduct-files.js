// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 서울을 열 때 목록을 한 번 받는다. 상판과 교각은 해당 조각이 열릴 때 세운다.
const files = import.meta.glob('./viaducts/*.json', { import: 'default', eager: true });

/** The viaducts and bridges of a tile, or undefined where it has none. */
export const loadViaducts = id => files[`./viaducts/${id}.json`];
