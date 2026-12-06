---
name: render-locationquest-environments
description: LocationQuest 2D 픽셀 지도와 3D(Three.js) 지도의 지면·물·빛·접촉 음영·반사·효과와 건물 표면을 고치고, 헤비멕·OPEN CRAB 원본과 플레이 화면에서 대조해 화면과 비용을 검수할 때 쓴다. 지도 자료(구역·촬영 지점·장소 그림)는 build-locationquest-region이 맡는다.
---

# LocationQuest 환경 그래픽

[안내](../../../CANONICAL.md#문서-등급) · [PRD LQ-05](../../../PRD.md#첫-시험-범위) · [그래픽 렌더링](../../../design/GRAPHICS-RENDERING-CANON.md) · [광원과 효과](../../../design/LIGHTING-EFFECTS-CANON.md)

자료가 있는 구역의 화면을 고칠 때 쓴다. 구역과 자료는 [지도 자료 만들기](../build-locationquest-region/SKILL.md)로 먼저 만든다. [PRD LQ-05](../../../PRD.md#첫-시험-범위)와 [그래픽 렌더링](../../../design/GRAPHICS-RENDERING-CANON.md), [광원과 효과](../../../design/LIGHTING-EFFECTS-CANON.md)를 읽는다. 2D는 헤비멕 시리즈 원본, 3D는 OPEN CRAB 원본에서 같은 크기의 표면과 전경·중경·배경을 대조한다. 변경마다 검증한 작업 브랜치 커밋과 실행 근거를 남긴다. 자료에 없는 장식·추정값은 [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)에 적는다.

- 넓은 지면 색, 중간 크기의 흙·풀·젖은 경계, 가까운 결을 서로 다른 축척으로 합성한다. 경사진 면에서 반복 무늬가 늘어나면 정면·측면·윗면 투영을 비교한다. 미세한 색과 노멀은 실제 축척을 적는다. [GPU Gems 지형 텍스처](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-1-generating-complex-procedural-terrains-using-gpu)
- 건물의 외곽, 나무의 발밑, 교량의 진입부에서 접촉층을 만든다. 2D는 방향 그림자 앞에 낮은 명도의 짧은 층과 오염층을 붙이고 뒤쪽 물체에 가려지게 한다. 3D는 지면·길이 같은 접촉 마스크를 읽는다. 거칠기와 색 변화는 젖은 부분이나 마모가 생기는 위치에 둔다. [접촉 마스크](../../../game-map/src/world-real/contact-mask.js) · [받는 재질](../../../game-map/src/world-real/contact-receiver.js)
- 고정 음영은 접촉 마스크와 방향광 그림자로 처리한다. 움직이는 반짝임은 재질과 면 법선에 연결한다. 개별 포인트 광원이 필요한 실물 조명과 반사 표현을 구분한다. 여러 개의 작은 효과는 묶어서 그리며, 발광 입자는 효과 원인이 있는 위치에만 둔다. [Three.js 인스턴싱](https://threejs.org/docs/pages/InstancedMesh.html)
- 수면은 하상 → 물색과 흐름 → 시야각 반사 → 포말 순으로 다룬다. 제방의 원본 경계와 가림은 [지형 인계](../../../design/TERRAIN-DATA-CANON.md)를 따른다. 촬영 위치나 실제 수심은 표현용 추정에서 만들지 않는다.
- 구역마다 공원 근접, 다리 진입, 물가 역광 구도에서 과한 외곽선·젖은 표면의 연속성·효과 가림을 검사한다. 같은 구도를 `light=dawn`, `day`, `dusk`, `night`로 비교한다. `npm run -s build:map` 뒤 `node game-map/tools/capture.mjs look`이 같은 해상도·카메라에서 찍은 시트와 p95 프레임 간격, 드로콜, 삼각형, 텍스처 수를 남긴다. [지도 자료 만들기](../build-locationquest-region/SKILL.md#3-2d3d-검사) 원본 미달이면 보이는 결함과 다음에 검증할 구현을 [검사 기록](../../../evidence/verification.md)에 적고 바로 다음 작업에 반영한다.

수면과 지면을 각각 잘라 만들면 원근 시점에서 두 경계 사이로 수면 아래의 하늘색 틈이 보인다. 젖은 제방층을 실제 경계 안팎에 걸쳐 두고, 수면·지면의 높이와 깊이 순서가 맞는지 교량 구도에서 확인한다. 넓은 교량은 상판 폭과 난간 길이의 대소 관계가 뒤집힐 수 있다. 수면을 가로지르는 외곽을 찾아 난간을 배치하고 도면이나 현장 사진을 확보하면 형태를 대조한다.

제방 연결면과 지형은 동일한 좌표로 흙과 잔디 재질을 읽는다. 젖은 안쪽에서 마른 바깥쪽으로 습윤값을 낮추고 흙 패치로 절단 경계의 폭을 바꾼다. 미세 물결과 반짝임은 화면 픽셀에 담기는 면적에 따라 줄인다. 근접과 원경에서 재질 경계가 단색 띠로 보이거나 움직일 때 깜박이는지 확인한다.

벽·창틀·유리의 색과 거칠기는 같은 UV로 맞춘다. 저녁 창의 실내광은 환경 반사와 같이 동작하는 재질층으로 분리한다. 법선과 시야에 맞는 반사점은 유리나 난간 윗면의 실제 좌표에 붙인다. 2D는 가림 순서 안에서 하이라이트 픽셀을 찍고, 3D는 깊이 검사를 켠 Points 한 묶음으로 그린다. 면에서 벗어나거나 햇빛 반대쪽에서 반복해 반짝이면 법선과 깊이 편차를 확인한다. [표준 재질](https://threejs.org/docs/pages/MeshStandardMaterial.html) · [환경맵 필터](https://threejs.org/docs/pages/PMREMGenerator.html) · [포인트](https://threejs.org/docs/pages/PointsMaterial.html)

기본 카메라에서 지면의 광원 방향과 태양의 높은 위치를 각각 투영한다. 둘 다 좌상단에 놓이면 건물·나무 그림자 끝은 우하단으로 간다. 2D 수목은 밝은 좌상단과 그늘진 우하단의 픽셀 덩어리를 구분하고, 바닥 그림자와 물체의 가림을 따로 합성한다. 3D는 한 방향광의 그림자 맵을 PBR과 수면·반사점이 공유한다. 카메라를 돌려 물체의 그림자 방향은 월드에 고정되고 반사가 움직이는지 확인한다. [Godot 2D 조명](https://docs.godotengine.org/en/stable/tutorials/2d/2d_lights_and_shadows.html) · [Three.js 그림자](https://threejs.org/manual/pages/shadows.html)

대표 건물은 [외관 제작 절차](../../../design/ASSET-BUILD-CANON.md#실제-건물-외관-제작-투두)에 따라 동별 외곽과 관찰 자료를 연결한다. 지붕 높낮이와 벽·유리의 큰 분할을 메시로 먼저 만들고, 차양·프레임과 표면을 쌓는다. 거리에서 본 정면과 모서리 두 구도에서 비교한다. 실측이 없는 치수와 가려진 면을 기록하고 출입구별 위치와 용도는 외관 검수 이후에 확인한다.

3D 수목은 굵은 줄기·가지와 중경 덩어리 위에 잎 카드 형태를 둘러 배치한다. 가까이에서 카드의 투명 영역과 깊이 가림을 확인한다. 같은 수형을 인스턴싱하고, 82m 밖의 나무는 화면 폭과 관계없이 세 높이에서 찍은 그림 한 장으로 바꾼다. [렌더링 전략](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) [GPU Gems SpeedTree](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering)
