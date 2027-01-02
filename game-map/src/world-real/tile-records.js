// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 서울 조각의 자료에 고가·터널·차로·다리·건물 설정의 기록을 맞춘다. 형상을 만들기 전에 한 번 한다.
import { buildingSettingsSteps, markRidges, withEdits } from '../mapped/building-settings.js';
import { bridgeDataSteps } from '../mapped/bridge-grade.js';
import { lanePavingOf, withLanePaving } from '../mapped/lane-paving.js';
import { withRoadPaving } from '../mapped/road-paving.js';
import { tidyStreetSteps } from '../mapped/street-tidy.js';
import { tunnelRecordSteps } from '../mapped/tunnel-mouths.js';
import { viaductRecordSteps } from '../mapped/viaducts.js';
import { namsanTowerFrom, prepareNamsanBuildings } from './buildings.js';
import { towerSite } from './street-buildings/namsan-tower.js';

/** `files` 는 미리 읽은 다리와 길의 기록이고, `draft()` 는 편집기가 시험하는 설정이다. */
export function* tileRecordSteps(tile, { files, grid, draft }) {
  const { data } = tile;
  // What the viaducts carry is taken off the ground before anything reads the streets (tools/geography/viaducts.py).
  const viaducts = files.loadViaducts(tile.id);
  if (viaducts) { yield* viaductRecordSteps(data, viaducts); yield; }
  data.tunnels = true;
  data.tunnelPaving = files.loadTunnelPaving(tile.id);
  data.tunnelRecords = files.loadTunnelRecords(tile.id);
  yield* tunnelRecordSteps(data, data.tunnelPaving, data.tunnelRecords);
  yield;
  data.lanePaving = lanePavingOf(tile.id);
  withLanePaving(data, data.lanePaving);
  data.settledBridges = files.loadBridges(tile.id);
  yield* bridgeDataSteps(data, data.settledBridges);
  yield;
  data.roadPaving = files.loadRoadPaving(tile.id);
  withRoadPaving(data, data.roadPaving);
  // 해가 다른 기록의 어긋남을 맞춘다(mapped/street-tidy.js). 안에서 나눠 쉰다.
  yield* tidyStreetSteps(data);
  // The tiles around the summit tower keep the corrections of the Namsan survey (namsan-heights, namsan-outlines) until the settings replace them.
  // The first screen opens on Yongsan and moves here without opening the map again, so the tile decides and not the region the map opened on.
  data.manifest.namsanTower = namsanTowerFrom(data.manifest, grid, towerSite);
  if (data.manifest.namsanTower) { yield; prepareNamsanBuildings(data); }
  tile.entries = withEdits(tile.entries, draft());
  yield* buildingSettingsSteps(data, tile.entries);
  if (Object.keys(tile.entries).length) markRidges(data);
}
