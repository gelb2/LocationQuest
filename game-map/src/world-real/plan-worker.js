// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// Draws the ground plan off the page's thread. The scene's own bytes come in, the pixels and the street picture go back.
import { withParkPlots } from '../mapped/namsan-parks.js';
import { inflate, readJson, sceneFromBytes } from '../mapped/load-scene.js';
import { layerCuts } from '../mapped/layer-pieces.js';
import { paintedTile, unpackLayer } from '../mapped/load-tiles.js';
import { withViaducts } from '../mapped/viaducts.js';
import { withTunnels } from '../mapped/tunnel-mouths.js';
import { withLanePaving } from '../mapped/lane-paving.js';
import { withBridges } from '../mapped/bridge-grade.js';
import { withRoadPaving } from '../mapped/road-paving.js';
import { withTidyStreets } from '../mapped/street-tidy.js';
import { withHalls } from '../mapped/halls.js';
import { settleWideWater } from '../mapped/water-level.js';
import { drawPlan } from './terrain-mask.js';
import { dropPlots } from './street-plan.js';
import { levelsOf, planLevels } from './plan-levels.js';
import { drawRoadMarks, packRoads } from './plan-roads.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { roadWords } from '../mapped/road-words.js';
import { woodland } from '../mapped/woodland.js';
import { applyBuildingSettings, markRidges, zipped } from '../mapped/building-settings.js';
import { prepareNamsanBuildings } from './buildings.js';
import { shapeBuffers, tileShapes } from './tile-shapes.js';
import { modelRows } from './factory/baked.js';
import { earlySettings } from './settings-parts.js';

/** 받은 층을 풀어 페이지에 넘긴다. 페이지가 읽은 뒤 평면도 요청에 실어 보내므로 배열이 이 풀로 돌아온다. */
async function unpack(id, layer) {
  try {
    const bytes = await unpackLayer(layer);
    if (bytes !== layer.packed) mapBuffers.give(layer.packed.buffer);
    postMessage({ id, bytes, cuts: layerCuts(bytes) }, [bytes.buffer]);
  } catch (error) {
    postMessage({ id, error: String(error?.message ?? error) });
  }
}

/** 건물 설정과 미리 세운 모형의 압축을 푼다. 모형은 꼭짓점 배열까지 만들어 넘긴다. */
async function unzip(id, gzip, models) {
  try {
    const bytes = zipped(gzip) ? await inflate(gzip) : gzip;
    if (!models) { postMessage({ id, bytes }, [bytes.buffer]); return; }
    const { rows, buffers } = modelRows(bytes);
    mapBuffers.give(bytes.buffer);
    postMessage({ id, rows, buffers }, buffers);
  } catch (error) {
    postMessage({ id, error: String(error?.message ?? error) });
  }
}

const early = earlySettings();
let region;
onmessage = ({ data: { id, settings, gzip, models, layer, scene, ring, tile, landmarks, width, streets, bounds, replaced, owned, small, spare, empty, roads: roadSize } }) => {
  if (empty) {
    if (empty === true) dropPlots(); // 쉬는 작업자만 작업용 그림도 놓는다.
    mapBuffers.clear();
    return;
  }
  // 페이지에서 다 쓴 배열이 다음 조각의 요청과 함께 돌아온다.
  spare?.forEach(buffer => mapBuffers.give(buffer));
  if (settings) { early.keep(id, settings); return; }
  if (gzip) { unzip(id, gzip, models); return; }
  if (layer) { unpack(id, layer); return; }
  try {
    if (scene) region = scene;
    let data, shapes;
    if (tile) {
      // A tile of the city grid, with what its neighbours stand near its edge. Its ground and building walls are made here too.
      // 칸이 이 작업자에게 양도한 조각만 해당한다. 다시 쓰는 구역 원본(region)은 그대로 둔다.
      const layers = Object.fromEntries(Object.entries(tile.layers).map(([name, bytes]) => {
        const { data } = readJson(bytes);
        mapBuffers.give(bytes.buffer);
        return [name, data];
      }));
      // The wide water is settled as the page settles it, so the ground's water mask meets the water.
      const own = settleWideWater(withHalls(withParkPlots({ manifest: tile.manifest, ...layers, places: { landmarks: [] } })));
      withViaducts(own, tile.viaducts);
      if (tile.seoul) {
        withTunnels(own, tile.paving, tile.tunnels);
        withBridges(own, tile.bridges);
        withRoadPaving(own, tile.roads);
        withLanePaving(own, tile.lanes);
        withTidyStreets(own);
      }
      if (replaced) {
        // The survey corrections of a view that opens on the summit tower (the manifest carries its mark), then the settings.
        prepareNamsanBuildings(own);
        const entries = early.take(tile.settings);
        applyBuildingSettings(own, entries);
        if (entries && Object.keys(entries).length) markRidges(own);
        shapes = tileShapes(own, replaced, owned, tile.town, tile.packed, Boolean(tile.skipShells));
      }
      data = paintedTile({ ...own, places: { landmarks } });
    } else {
      // The page adds the current mission and visited places to the scene; no trees are planted on them.
      data = { ...sceneFromBytes(region, ring), places: { landmarks } };
    }
    const { pixels, built, plan } = drawPlan(data, width, streets, bounds);
    // 조각의 평면도는 줄인 그림까지 배열로 보낸다. 구역의 평면도는 로딩에서 한 번 올리므로 그림째 보낸다.
    const levels = tile && planLevels(plan, small), picture = tile ? undefined : plan.transferToImageBitmap();
    // 넘긴 자리에 같은 크기의 빈 그림이 다시 생긴다. 그 자리도 비운다.
    plan.width = plan.height = 0;
    // 원 밖의 먼 땅이 읽을 길 그림. GPU 에 올리는 배열(buffers)과 달리 칸이 쥐고 있으므로 따로 보낸다.
    const roads = levels && roadSize ? packRoads(levelsOf(levels), drawRoadMarks(data, bounds, roadSize), roadSize) : undefined;
    // 조각을 처음 조립할 때는 대체할 건물이 없어도 빈 목록이 온다. 고운 평면도는 그림만 바꾼다.
    // 숲은 지면을 그릴 때도 쓰므로 그대로 두고, 페이지로의 복사와 도로 글자 재배치만 생략한다.
    const fine = tile && replaced === undefined;
    const buffers = [...new Set([pixels.buffer, built.buffer, ...(levels ? [levels.data.buffer] : []), ...(shapes ? shapeBuffers(shapes) : [])])];
    postMessage({ id, pixels, built, plan: picture, levels, woods: fine ? undefined : woodland(data),
      roadWords: tile && !fine ? roadWords(data) : undefined, shapes, buffers, roads, pool: mapBuffers.counts() }, picture ? [...buffers, picture] : [...buffers, ...roads ? [roads.buffer] : []]);
  } catch (error) {
    postMessage({ id, error: String(error?.message ?? error) });
  }
};
