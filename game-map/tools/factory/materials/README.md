# 부품 메쉬 조립과 텍스처 적층 (`materials`)

[안내](../../../../CANONICAL.md#문서-등급) · [최상위 기획 정본](../../../../PRD.md) · [3D 에셋 정본](../../../../design/ASSET-BUILD-CANON.md) · [제작 도구 정본](../../../../design/FACTORY-TOOLS-CANON.md#서울-건물-제작기)

[건물 재질 코드](../../../src/world-real/factory/)를 이 폴더에서 시연하고 검사한다.

## 명령

| 하는 일 | 명령 |
| --- | --- |
| 서울 다섯 채 고르기 | `node game-map/tools/factory/materials/select-five.mjs` → `five.json` |
| 다섯 채 근접·거리 화면 | `node game-map/tools/factory/materials/render.mjs <폴더> A,B,C,D,E close,far day` |
| T6(빛 좌우 줄눈 반전) | `T6_PRESET=brick-red node game-map/tools/factory/materials/render.mjs <폴더> T6` |
| 광주 근접 화면 | `node game-map/tools/factory/materials/gwangju-shot.mjs <폴더> <public 폴더> 이름=위도,경도 …` |
| T1~T5·T7(Node) | `node game-map/tools/factory/materials/check.mjs` |

## 부르는 법

```js
import { facadeLibrary, exteriorOf, partsModel } from './world-real/factory/index.js';
import { specFromRecord } from './world-real/factory/spec-from-record.js';
import { assembleBuilding, buildChecked } from './world-real/factory/assemble.js';
const lib = facadeLibrary();                       // 마감 24종 배열 + 때 마스크, 재질 하나
const { built, spec, inspection } = buildChecked(specFromRecord(item, lib), lib);   // 만들고 검사하고 고쳐 다시
const group = assembleBuilding(spec, lib);          // 벽 · 유리 · 소품 · 간판 최대 네 번 그린다
```

`spec`(건물 하나의 입력)은 윤곽(`ring`, 중심 원점 미터), `floors`, `height`, `year`, `use`, `materials{wall, groundWall, base, trim, frame, fascia, roof, …: {kind, color}}`, `windows{style, width, height, sill, bay}`, `roof`, `ground{kind, names}`로 이뤄진다.

## 이미 있는 부품과 재질 (읽은 것)

| 부위 | 있는 코드 | 이 모듈이 부르는 것 | 더한 것 |
| --- | --- | --- | --- |
| 기단 | `buildings.js foundationSteps` | — | 윤곽을 따라 나온 기단과 물끊기 턱(`plinth`) |
| 1층 | `ground-floor.js` 쇼윈도·문·차양·간판·세로 간판, `isTrading`, `streetWalls` | `isTrading` | 지도 자료 없이 윤곽만으로 쇼윈도 칸·문·차양·현관 캐노피·계단 |
| 벽 몸통 | `GeometryBatch.walls`, `facade-material.js` 창 안쪽 시차 셰이더 | `facade-kit faces/offset/envelope` | 창 구멍을 뚫는 벽 면 나누기, 빗물 자국 면 |
| 창틀·창 깊이 | `facade-props.js` frame·fin·guard·hood·band, 셰이더 안쪽 시차 | — | 창 깊이 열림 네 면, 창대, 문설주, 유리(방 색) |
| 처마·파라펫 | `building-details.js` 갓돌, `roof-props.js parapet` | `tiledRoof`, `gable`, `drawGable` | 처마 소핏, 코핑, 안쪽 파라펫 면 |
| 지붕 | `buildings.js tiledRoof`, `residential-roofs.js` | 위 둘 | 마감 배열의 방수·기와 |
| 옥상 설비 | `roof-props.js` 계단실·물탱크·실외기, `homeFixtures` | `containsPoint` | 윤곽 안 빈자리 찾기, 안테나 |
| 배관·실외기 | `facade-props.js` pipe·unit | — | 빗물받이, 가스 배관, 실외기, 피난계단, 발코니 난간 |
| 합치기 | `mesh-utils.js mergeGeoParts`, `parts.js Parts` | 둘 다 | `slot`(마감 번호·마모·때) 속성 이어 붙이기 |
| 재질 | `facade-material.js`(12종 벽 캔버스 + 셰이더), `materials.js`, `ga-tower-materials.js`, `terminal-materials.js` | `buildingStyle`, `districtPalette` | 마감 24종 × 4 m × 512²(128화소/m) 텍스처 배열 하나 |
