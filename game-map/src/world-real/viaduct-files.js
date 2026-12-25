// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 서울을 열 때 목록을 한 번 받는다. 상판과 교각은 해당 조각이 열릴 때 세운다.
const files = import.meta.glob('./viaducts/*.json', { import: 'default', eager: true });
const rails = import.meta.glob('./rail-decks/*.json', { import: 'default', eager: true });

import { withRailDecks } from '../mapped/viaducts.js';
import paving from './tunnel-paving.json';
import bridges from './bridges.json';
import deckRoads from './deck-roads.json';
import roadPaving from './road-paving.json';
import tunnels from './tunnel-records.json';

/** 그리지 않을 상판, 맞춘 상판 높이, 진입로([bridge-decks.mjs](../../tools/geography/bridge-decks.mjs))와 상판의 차선, 상판에 설 시설([deck-roads.mjs](../../tools/geography/deck-roads.mjs)) */
export const loadBridges = id => ({ ...bridges[id], roads: deckRoads[id] });

/** 산 터널이 지나는 조각에서 땅 위에 남는 포장. [tunnel_paving.py](../../tools/geography/tunnel_paving.py) */
export const loadTunnelPaving = id => paving[id];

/** 차선은 있는데 포장 기록이 빠진 자리를 채울 면. [road_paving.py](../../tools/geography/road_paving.py) */
export const loadRoadPaving = id => roadPaving[id];

/** 시설 기록 층이 없는 조각의 터널 기록. [tunnel_records.py](../../tools/geography/tunnel_records.py) */
export const loadTunnelRecords = id => tunnels[id];

/** The viaducts and bridges of a tile with the decks its railway runs on (tools/geography/rail_decks.py), or undefined where it has none. */
export const loadViaducts = id => withRailDecks(files[`./viaducts/${id}.json`], rails[`./rail-decks/${id}.json`]);
