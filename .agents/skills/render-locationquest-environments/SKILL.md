---
name: render-locationquest-environments
description: LocationQuest의 2D 픽셀 지도와 Three.js 환경에서 표면 적층, 사물 사이 접촉 음영, 반사와 입자 효과를 제작하고 원본 대비 화면과 비용을 검수한다.
---

# LocationQuest 환경 그래픽

[PRD LQ-05](../../../PRD.md#첫-시험-범위)와 [그래픽 렌더링](../../../design/GRAPHICS-RENDERING-CANON.md), [광원과 효과](../../../design/LIGHTING-EFFECTS-CANON.md)를 읽는다. 2D는 헤비멕 시리즈 원본, 3D는 OPEN CRAB 원본에서 같은 크기의 표면과 전경·중경·배경을 대조한다. 변경마다 검증한 작업 브랜치 커밋과 실행 근거를 남긴다.

- 넓은 지면 색, 중간 크기의 흙·풀·젖은 경계, 가까운 결을 서로 다른 축척으로 합성한다. 경사진 면에서 반복 무늬가 늘어나면 정면·측면·윗면 투영을 비교한다. 미세한 색과 노멀은 실제 축척을 적는다. [GPU Gems 지형 텍스처](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-1-generating-complex-procedural-terrains-using-gpu)
- 건물의 외곽, 나무의 발밑, 교량의 진입부에서 접촉층을 만든다. 2D는 방향 그림자 앞에 낮은 명도의 짧은 층과 오염층을 붙이고 뒤쪽 물체에 가려지게 한다. 3D는 지면·길이 같은 접촉 마스크를 읽거나 깊이 검사로 받는 면을 제한한 데칼을 사용한다. 거칠기와 색 변화는 젖은 부분이나 마모가 생기는 위치에 둔다. [Three.js 데칼](https://threejs.org/docs/pages/DecalGeometry.html)
- 고정 음영은 접촉 마스크와 방향광 그림자로 처리한다. 움직이는 반짝임은 재질과 면 법선에 연결한다. 개별 포인트 광원이 필요한 실물 조명과 반사 표현을 구분한다. 여러 개의 작은 효과는 묶어서 그리며, 발광 입자는 효과 원인이 있는 위치에만 둔다. [Three.js 인스턴싱](https://threejs.org/docs/pages/InstancedMesh.html)
- 수면은 하상 → 물색과 흐름 → 시야각 반사 → 포말 순으로 다룬다. 제방의 원본 경계와 가림은 [지형 인계](../../../design/TERRAIN-DATA-CANON.md)를 따른다. 촬영 위치나 실제 수심은 표현용 추정에서 만들지 않는다.
- 청석공원 근접, 송정교 진입, 물가 역광 구도에서 과한 외곽선·젖은 표면의 연속성·효과 가림을 검사한다. 맥미니 Safari에서 기본과 저녁을 비교한다. 같은 해상도·카메라에서 프레임 간격, 드로콜, 텍스처 수를 남긴다. 원본 미달이면 보이는 결함과 다음에 검증할 구현을 [검사 기록](../../../evidence/verification.md)에 적고 바로 다음 작업에 반영한다.
