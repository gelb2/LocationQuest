# 레딧 댓글 기술검토

[기록](../CANONICAL.md#문서-등급) · 2026-12-16 · [PRD LQ-05](../PRD.md#첫-시험-범위) · [지형 자료](../design/TERRAIN-DATA-CANON.md) · [English](../en/records/REDDIT-REVIEW-20261216.en.md)

[r/threejs 글](https://www.reddit.com/r/threejs/s/b5tFcuCAKw)에 달린 제안을 이 저장소의 코드, [FableFlight](https://github.com/FableFlightTeam/FableFlight) 코드와 대조했다. 두 저장소의 코드는 읽기만 했고 지도는 고치지 않았다. 독일 본(Bonn) 게임은 주소를 확인하지 못해 댓글에 적힌 내용만 검토했다.

| 제안 | 제안자 | LocationQuest의 상태 | 판정 |
| --- | --- | --- | --- |
| 고가도로 처리 | lazd, FableFlight 추천 댓글 | 높이 자료가 없어 지면에 그린다 | 도입 |
| 건물 편집기 | _invalidusername | 없다. 건물마다 코드를 고친다 | 도입 |
| 일반 건물은 자동 생성, 유명한 건물만 직접 제작 | _invalidusername, JohannesBonn | 제작 방식은 비슷하지만 남산 검사는 5,103건 전부를 대조한다 | 검사 범위 축소 |
| 실사 대신 정한 스타일 | JohannesBonn | 3D는 실사 쪽, 2D는 픽셀 그림이다 | 앞의 세 항목 뒤에 결정 |
| 처음부터 실제 휴대폰으로 시험 | JohannesBonn | 서울 지도는 실제 휴대폰 확인을 끝내지 못했다 | 도입 |
| 전 세계 확장 | lazd | 건물 높이를 한국 공공데이터에서 읽는다 | 기본 지형과 윤곽까지만 가능 |
| FableFlight에서 다시 시작 | FableFlight 추천 댓글 | 웹과 Three.js로 만들었다 | 채택하지 않음. 계산 방법만 참고 |

## 고가도로

FableFlight는 상판 높이 자료 없이 다리 높이를 계산한다. [계산 함수 `lay`와 `bridge_end`](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/roads.rs)

1. 지도에 다리로 표시된 구간을 이어진 조각과 이웃 타일까지 따라가 양쪽이 땅에 닿는 지점을 찾는다.
2. 두 지점의 땅 높이를 직선으로 잇고, 전체 길이의 1.2%(최대 5m)만큼 가운데를 볼록하게 올린다.
3. 가운데는 땅에서 6m 이상 띄우고 양 끝으로 갈수록 줄인다.

LocationQuest는 [상판 높이 자료가 없다는 이유로 고가도로를 지면에 그렸다](../design/TERRAIN-DATA-CANON.md). 12월 7일 [서울 진단](SEOUL-DIAG-MAP-20261207.md)에는 OpenStreetMap의 `bridge`와 `layer`로 층을 나누고 높이는 표현값으로 정하는 방법이 이미 적혀 있었다. 육교 39곳에는 상판을 만들었지만 고가도로에는 적용하지 않았다. 위 계산은 MIT 라이선스라 옮겨 쓸 수 있다. 여러 층이 겹치는 교차로에는 `layer`로 층을 나누는 처리를 더해야 한다.

## 건물 외벽과 편집기

FableFlight의 [외벽은 7종](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/shaders/facade.wgsl)이다. [건물 생성 코드](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/buildings.rs)가 땅의 용도, 높이, 지역, 위성사진의 지붕 색을 보고 외벽과 지붕을 고른다. LocationQuest에도 벽돌, 타일, 석재, 패널, 유리 등 [외벽 무늬](../game-map/src/world-real/facade-material.js)와 종로 건물용 [외관 도구](../game-map/src/world-real/jongno/facade-kit.js)가 있다.

빠진 것은 건물 하나를 골라 외벽, 색, 문, 지붕을 바꾸고 저장하는 기능이다. 서울역사박물관은 이름, 94m × 133m 윤곽, 높이 14.85m가 받아 둔 GIS건물통합정보에 있었다. 그런데 [시설 종류별 공통 모형](../game-map/src/world-real/civic.js)이 작은 박물관용 집을 붙였다. 건물별 설정 파일이 있으면 코드를 고치지 않고 이 모형을 뺄 수 있다.

## 본 사례와 다른 점

본 게임은 주 정부의 3D 건물 모델에서 지붕 모양을 읽는다. LocationQuest가 받은 서울 건물 자료에는 윤곽과 높이만 있다. 지붕 모양은 사진으로 확인하거나 표현값으로 정해야 한다.

## 다시 개발할 때의 순서

1. 실물 대조 검사를 유명한 건물과 미션 장소로 줄인다.
2. 고가도로 높이 계산과 층 구분을 넣는다.
3. 건물별 설정 파일과 편집 화면을 만든다.
4. 실제 휴대폰에서 확인한 뒤 화면 스타일을 정한다.

FableFlight의 [구글 실사 3D 타일](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/tiles3d.rs)은 사용자마다 구글 키가 필요하고 디스크에 저장할 수 없어 채택하지 않는다.
