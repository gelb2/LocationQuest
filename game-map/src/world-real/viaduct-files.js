// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 서울을 열 때 목록을 한 번 받는다. 상판과 교각은 해당 조각이 열릴 때 세운다.
const files = import.meta.glob('./viaducts/*.json', { import: 'default', eager: true });

import paving from './tunnel-paving.json';
import bridges from './bridges.json';
import tunnels from './tunnel-records.json';

/** 그리지 않을 상판, 맞춘 상판 높이, 진입로. [bridge-decks.mjs](../../tools/geography/bridge-decks.mjs) */
export const loadBridges = id => bridges[id] ?? {};

/** 산 터널이 지나는 조각에서 땅 위에 남는 포장. [tunnel_paving.py](../../tools/geography/tunnel_paving.py) */
export const loadTunnelPaving = id => paving[id];

/** 시설 기록 층이 없는 조각의 터널 기록. [tunnel_records.py](../../tools/geography/tunnel_records.py) */
export const loadTunnelRecords = id => tunnels[id];

/** The viaducts and bridges of a tile, or undefined where it has none. */
export const loadViaducts = id => files[`./viaducts/${id}.json`];
