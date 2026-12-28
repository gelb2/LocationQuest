// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 조각의 건물 겉면: 벽·지붕·기초, 부품 모형, 온실, 서울의 공공건물. 어느 건물을 무엇으로 그렸는지도 답한다.
import * as THREE from 'three';
import { indoors } from '../lighting.js';
import { buildingSteps, foundationSteps } from './buildings.js';
import { civicWallSteps } from './civic.js';
import { facadeLibrary } from './factory/index.js';
import { pilotisCars, pilotisItems, pilotisSteps } from './factory/pilotis.js';
import { assembleGreenhouses } from './greenhouses.js';
import { partsMaterial } from './parts.js';
import { roadCoverSteps } from './road-covers.js';
import { meshFromShell } from './shell-geometry.js';

/** 먼 상자가 대신하는 벽과 지붕, 먼 땅의 그림에 든 길의 줄. */
const handed = new Set(['facade', 'roof', 'tile', 'foundation', 'lanes', 'laneWhite', 'laneYellow', 'laneBlue']);
/** A building mesh from the worker's arrays, with the material its key names. */
function shellMesh(shell, mats) {
  const { key } = shell;
  const [kind, number] = key.split(' '), material = kind === 'facade' ? mats.facades[number] : { roof: mats.roof, tile: mats.roofTile, foundation: mats.bridge }[kind] ?? mats[kind];
  const mesh = meshFromShell(shell, material);
  // 원 밖은 먼 상자와 먼 땅이 맡는다(stand-ring.js).
  Object.assign(mesh.userData, { part: kind, ringed: handed.has(kind) });
  return mesh;
}

function* wallSteps(group, tile, { shapes, mats, replaced }) {
  const { data, terrainAt } = tile;
  if (shapes) {
    for (const shell of shapes.shells) { group.add(shellMesh(shell, mats)); yield; }
    if (shapes.cars?.length) { pilotisCars(group, shapes.cars); yield; }
    // The meshes drop their arrays once the GPU has them; the worker's list would keep them all.
    shapes.shells = undefined;
  } else {
    // A building on pilotis has its walls raised a floor; the columns, the inner walls and the cars of the open floor come after (factory/pilotis.js, as tile-shapes.js does).
    const raised = pilotisItems(data.structures.buildings);
    yield* buildingSteps(group, raised, mats, replaced, terrainAt);
    yield* pilotisSteps(group, raised, mats.roofTile, { ground: terrainAt });
    yield* foundationSteps(group, raised, terrainAt, mats.bridge, replaced);
  }
}

/** 어느 건물을 무엇으로 그렸는지. 편집기와 검사가 물을 때 적는다. 건물마다 설정의 요약값을 만들어, 지을 때 적으면 조각 하나에 4~6ms가 든다. */
function drawnAs(tile, modelled, replaced) {
  return () => {
    for (const item of tile.data?.structures.buildings ?? []) {
      if (modelled.has(item.id)) continue;
      if (replaced.has(item.id)) tile.use.model(item.sourceId ?? item.id, 'code:' + (item.name ?? item.sourceId));
      else tile.use.drawn(item);
    }
    return tile.use.list();
  };
}

function* partModelSteps(group, tile, { mats, breaks, profile }) {
  if (!tile.partModels.length) return;
  const paint = partsMaterial('Building parts', mats.detail, [0, -1000, 0]);
  // 일반 건물의 창과 같은 값이다. indoors() 는 해가 덜 드는 낮에도 0.55를 주므로 쓰지 않는다.
  tile.light.push(() => { paint.userData.dusk.value = profile().glow; });
  for (const { item, made } of tile.partModels) {
    const put = (geometry, material, name) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.position.y = item.baseY;
      mesh.castShadow = mesh.receiveShadow = true;
      if (breaks) {
        // 파괴할 때 같은 모형을 다시 풀지 않고 이 조각의 원본을 잘라 쓴다.
        mesh.userData.house = item.id;
        geometry.userData.whole = true;
      }
      group.add(mesh);
    };
    if (made.parts) put(made.parts, paint, 'Parts model ' + item.sourceId);
    if (made.wall) put(made.wall, facadeLibrary().material, 'Parts wall ' + item.sourceId);
    yield;
  }
}

/** `shapes` 는 작업자가 만든 배열이고 없으면 여기서 짓는다. `replaced` 는 따로 만든 건물, `modelled` 는 부품 모형이 맡은 건물이다. `civic` 은 서울의 공공건물이고 `seoul` 모형 묶음이 그린다.
 * `fronts` 는 공공건물의 정문이다. 벽은 건물과 함께 여기서 짓고 앞마당은 tile-signs.js 가 짓는다.
 * `stands()` 는 길 위의 시설 가운데 모형이 대신하거나 이미 무너져 그리지 않을 것이다. `landmark(object)` 는 전투에서 부서질 명소를 알리고, 전투가 없으면 주지 않는다. */
export function* tileBuildingSteps(group, tile, { shapes, mats, replaced, modelled, civic, fronts = [], seoul, profile, stands, landmark }) {
  const { data, terrainAt } = tile, { buildings } = data.structures;
  yield* wallSteps(group, tile, { shapes, mats, replaced });
  if (data.structures.covers?.length) yield* roadCoverSteps(group, data.structures.covers, mats, terrainAt, new Set(stands()));
  tile.drawnAs = drawnAs(tile, modelled, replaced);
  yield* partModelSteps(group, tile, { mats, breaks: Boolean(landmark), profile });
  const doors = yield* civicWallSteps(group, fronts, mats.detail, Boolean(landmark));
  if (doors) tile.light.push(() => { doors.userData.dusk.value = indoors(profile()); });
  assembleGreenhouses(group, buildings);
  if (!civic.length) return;
  const material = partsMaterial('Seoul civic buildings', mats.detail, [0, -1000, 0]);
  const before = new Set(group.children);
  yield* seoul.seoulBuildingSteps(group, civic, data.manifest, terrainAt, material);
  if (landmark) for (const each of group.children) if (!before.has(each)) landmark(each);
  tile.light.push(() => { material.userData.dusk.value = indoors(profile()); });
}
