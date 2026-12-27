# 지도 제작 도구

[안내](../../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-05](../../PRD.md#첫-시험-범위) · 정본: [3D 에셋 생성·적층·조립](../../design/ASSET-BUILD-CANON.md#지형과-모델-제작)

| 도구 | 만드는 것 | 담당 정본 |
| --- | --- | --- |
| [`geography/`](geography/) | 공공·공개 원자료 내려받기, 구역 수집 목록, 장면 인계본, 땅 조각, 제작 기록 | [가공 과정](../../design/TERRAIN-DATA-CANON.md#가공-과정) · [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각) |
| [`geography/regions_from_tiles.mjs`](geography/regions_from_tiles.mjs) | 땅 조각에서 자른 코스 구역(구역 자료, 빈 둘레, 구역 목록·조각 목록·동네 이름) | [구역을 더할 때 정한 것](../../design/TERRAIN-DATA-CANON.md#구역을-더할-때-정한-것) |
| [`capture.mjs`](capture.mjs) | 빌드한 지도의 화면 시트, 장소 그림, 휴대폰 조건 계측 | [가공 과정](../../design/TERRAIN-DATA-CANON.md#가공-과정) · [지도 자료 만들기 스킬](../../.agents/skills/build-locationquest-region/SKILL.md) |
| [`shots.mjs`](shots.mjs) | `db/places`의 촬영 지점 이름·번호·위치를 지도용 [장소 목록](../src/mapped/shots.json)으로 | [촬영 지점의 모습](../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) |
| [`player-shapes/`](player-shapes/bake.mjs) | 내 전차와 부포의 거리 단계마다 그릴 삼각형 목록 | [내 전차를 그리는 법](../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법) |
| [`film/`](film/) | 게임 모드 아르고스 소개 영상과 상영 페이지 | [장면표](film/README.md#장면표) |
| [`build_bridge.py`](build_bridge.py) | Blender로 제작 실험 장면의 보행교와 깃발 | [에셋 인계](../../design/ASSET-BUILD-CANON.md#인계) · [리깅](../../design/RIGGING-CANON.md) |
| [`build_surfaces.py`](build_surfaces.py) | Poly Haven 원본에서 재질 WebP | [텍스처·재질 제작](../../design/ASSET-BUILD-CANON.md#텍스처재질-제작) |
| [`extract_river.py`](extract_river.py) | OSM 스냅숏에서 경안천 중심선 | [게임 지도의 제작 파일](../README.md#제작-파일) |

실행 명령과 재생성 순서는 [게임 지도](../README.md)에 있다.
