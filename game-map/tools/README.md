# 지도 제작 도구

[LocationQuest PRD LQ-05](../../PRD.md#첫-시험-범위) · 정본: [3D 에셋 생성·적층·조립](../../design/ASSET-BUILD-CANON.md#지형과-모델-제작)

| 도구 | 만드는 것 | 담당 정본 |
| --- | --- | --- |
| [`geography/`](geography/) | 공공·공개 원자료에서 구역 수집 목록과 장면 인계본 | [지형 데이터와 렌더러 인계](../../design/TERRAIN-DATA-CANON.md#수집부터-장면까지) |
| [`shots.mjs`](shots.mjs) | `db/places`의 촬영 지점 이름·번호·위치를 지도용 [장소 목록](../src/mapped/shots.json)으로 | [촬영 지점의 모습](../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) |
| [`build_bridge.py`](build_bridge.py) | Blender로 제작 실험 장면의 보행교와 깃발 | [에셋 인계](../../design/ASSET-BUILD-CANON.md#인계) · [리깅](../../design/RIGGING-CANON.md) |
| [`build_surfaces.py`](build_surfaces.py) | Poly Haven 원본에서 재질 WebP | [텍스처·재질 제작](../../design/ASSET-BUILD-CANON.md#텍스처재질-제작) |
| [`extract_river.py`](extract_river.py) | OSM 스냅숏에서 경안천 중심선 | [게임 지도의 제작 파일](../README.md#제작-파일) |

실행 명령과 재생성 순서는 [게임 지도](../README.md)에 있다.
