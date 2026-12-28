# layers: 서울의 빈 층 채우기

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · [지형 데이터](../../../../design/TERRAIN-DATA-CANON.md)

광주에는 있고 서울 조각에는 비거나 적은 층을 서울 자료로 채운다. 기본 조각(`game-map/public/cities/seoul/tiles` 또는 `run` 담당이 만든 조각 폴더)은 읽기만 하고, 바뀐 층만 `F/layers/<조각>/<층>.json.gz`로 쓴다(F = 캐시의 `seoul/factory`).

구역 이름, 기본 조각 폴더와 조각 범위를 넣어 한 구역을 만든다. 구역 이름은 실행할 때 지정한다. 동시에 두 작업까지 실행한다.

    bash run_set.sh <이름> <기본 조각 폴더> <c0:r0:c1:r1> [작업 수 2까지]
    예: bash run_set.sh jongno game-map/public/cities/seoul/tiles -15:-4:-11:0

순서: `collect_raw.py`(원천을 조각 범위+200m로 잘라 `raw-<이름>/*.ndjson.gz`, EPSG:5186) → `build_layers.py`(조각마다 층 패치, `report.json`) → `assemble_tiles.py`(바뀐 층을 끼운 전체 조각 폴더 `F/layers-set/<이름>/tiles`, 지도에서 열어 보는 용).

| 층 | 원천 | 규칙 |
| --- | --- | --- |
| `mobility.bikePaths` | OSM `highway=cycleway`, `cycleway=track` 선 · 수치지도 보도 A0033320 | OSM 선은 폭 3m 면. 보도의 `BYYN` 코드 두 개 가운데 OSM 자전거길 4m 안에 더 많이 드는 쪽을 `있음`으로 정하고(`raw-<이름>/byyn.json`) 그 선 사이를 면으로 |
| `street.fences` | 수치지도 담장 B0020000, 옹벽 F0040000, 분리대 C0520000, 제방 C0050000, 도로사업소 옹벽 목록 | 담장은 건물 벽 0.5m 안을 뺀다. 옹벽은 위·아래 선을 하나로(1.6m 안), 높이는 `HEIG`. 제방은 물 8m 안만. 조각에 이미 있는 선 1.2m 안은 뺀다 |
| `surface.riverZone` | 도시계획시설(방재시설) 하천 UQW1xx | 조각 안으로 자른 면, 이름은 `DGM_NM` |
| `surface.water` | 수치지도 하천경계 E0010001, 호수 E0032111, 연못 E0052114, 하천 중심선 E0020000 | 이미 있는 물·도로·다리·건물 밑은 뺀다(복개). 중심선은 폭 5m(`widthQuality: display_estimate`)이고 흐름선은 낮은 쪽으로 |
| `street.roadSurfaces` | 수치지도 도로경계 면 A0010000 | 보도·안전지대·다리 상판·물을 뺀다. 덮이는 길은 `recorded: true` |
| `street.signals` | OA-15017 도로표지 → `guide_sign`, 신호 제어기 A061 → `power_box`, OSM 전주 | |
| `vegetation.trees` | 수치지도 보호수 D0030000, 공원·사유지 수목 OA-1324 | 2.5m 안에 이미 있는 나무는 뺀다. 높이·수관·흉고를 넣는다 |

`report.json`의 `drawn`은 원천 가운데 그린 비율이다(선은 길이, 면은 넓이, 점은 수). 이미 조각이 가진 것, 도로·건물 밑, 위아래 겹침으로 하나로 합친 것은 그려진 것으로 센다.

보조 도구: `count_tiles.py`(조각 폴더의 평균 개수), `rawcount.py`, `view.py`(조각 한 장을 그림으로), `snap.mjs`(3D 지도 캡처), `catalog-additions.json`(`geodata/cities/seoul/sources.json`에 더할 출처).
