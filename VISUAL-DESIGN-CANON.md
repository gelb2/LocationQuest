# LocationQuest 시각 디자인 정본

[정본](CANONICAL.md#문서-등급) · [PRD LQ-05](PRD.md#첫-시험-범위)

첫 지도는 **경안천의 물길, 다리와 시장 입구**를 보여 준다. 참가자 화면은 실제 광주시를 그린 [픽셀 동네 지도](design/UI-CANON.md#게임판) 위에서 움직인다. 참가자는 코스를 고르고, 지도에서 실제 입구를 찾고, 제한 시간에 사진을 제출한다. 화면 시안과 산출물은 [디자인 검토 사이트](design-review/index.html)에서 본다.

| 정본 | 담당 범위 |
| --- | --- |
| [UI](design/UI-CANON.md) | 코스·퀘스트·카메라·결과·운영 화면, 반응형 배치, 버튼·글자·상태와 터치 |
| [그래픽 렌더링](design/GRAPHICS-RENDERING-CANON.md) | 2D 레이어와 핀, Three.js 카메라, [광원·반사·그림자·입자](design/LIGHTING-EFFECTS-CANON.md), 모바일 실행 비용과 품질 검사 |
| [3D 지도 렌더링 전략](design/RENDERING-STRATEGY-CANON.md) | 거리별 정밀도, 시야 밖 제외, 느린 기기의 해상도, 조사 근거와 실험 결과 |
| [3D 에셋 생성·적층·조립](design/ASSET-BUILD-CANON.md) | 지형·교량·건물의 원본과 웹 출력, UV·PBR·텍스처, 조립과 앵커 |
| [리깅 절차](design/RIGGING-CANON.md) | 피벗·셰이더·스킨 선택, 본 웨이트·클립·베이크·브라우저 재생 검사 |
| [컬러 톤 앤 매너](design/COLOR-TONE-CANON.md) | 청록 수면과 회녹색 면, 노란 경로·행동, 상태색·대비와 3D 색 관리 |

2D·3D 그래픽의 품질 하한(헤비멕 시리즈, OPEN CRAB)과 비교 항목, 채택 기준은 [그래픽 렌더링](design/GRAPHICS-RENDERING-CANON.md)에 있다. UI·퀘스트·보고 문구에 [LocationQuest 글쓰기 스킬](.agents/skills/write-locationquest-text/SKILL.md)을 적용한다. [웹 구조](WEB-ARCHITECTURE-CANON.md) · [Three.js 채택 기준](THREEJS-ART-PRODUCTION-CANON.md)

3D 지도의 기본 빛은 광주의 지금 시각을 따른다. 아침 안개, 한낮, 노을, 비 갠 밤을 같은 장소에서 OPEN CRAB과 나란히 비교했고 네 가지 모두 촬영 지점과 길이 읽혔다. 장소 그림은 아침 빛으로 만든다. 해가 옆에서 낮게 들어와 건물과 나무의 윤곽이 가장 잘 드러나고 간판과 길도 보이기 때문이다. 아침 빛에서 주인공이 그늘에 들거나 벽에 가리는 그림은 한낮 빛으로 만들고 [제작 기록](game-map/geodata/builds.json)의 `stills.day`에 적는다. [장소 그림 만들기](.agents/skills/build-locationquest-region/SKILL.md#5-장소-그림) [네 가지 빛](design/LIGHTING-EFFECTS-CANON.md#네-가지-시각의-빛)

실제 지형과 지물은 [지형 데이터와 렌더러 인계](design/TERRAIN-DATA-CANON.md)의 같은 장면 판본을 사용한다.

로컬 검토 사이트에서 정본, UI 도식과 제작 파일을 확인한다. [경안천 게임 지도](game-map/README.md)는 OSM의 물길을 반영한 구간을 2D와 3D로 구현한다. 게임에서 배치한 길과 장소는 현장 안내에 쓰기 전에 좌표와 통행을 검증한다.
