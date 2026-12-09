# 그래픽 용어 대응표: 직역어·조어 → 업계 통용어

[기록](../../CANONICAL.md#문서-등급) · 2026-12-09 · [LocationQuest PRD](../../PRD.md) · [기술 브리핑 한 장 요약](summary.md)

2026-12-09 · 기준 커밋: develop `9f5c65e8`. 대상은 브리핑 전 장, 저장소 루트 GLOSSARY.md, design/ 정본, THREEJS-ART-PRODUCTION-CANON.md에서 쓰는 그래픽·엔진 용어입니다.

**브리핑과 정본은 왼쪽 표기 대신 "업계 통용어" 열을 씁니다.** 처음 나올 때만 "드로우콜(draw call)"처럼 영어 원어를 괄호로 붙입니다. 메쉬는 사용자 표기를 따라 "메쉬"로 씁니다(Unity·Unreal 한국어 문서는 "메시"). 인용한 사용자 원문과 코드 이름(`GeometryBatch` 등)은 바꾸지 않습니다.

## 표기 근거

| 출처 | 확인한 표기 |
| --- | --- |
| [Unity 한국어 매뉴얼: 드로우 콜 배칭](https://docs.unity3d.com/kr/current/Manual/DrawCallBatching.html) | 드로우 콜, 배칭, 정적 배칭, 동적 배칭, 메시, 버텍스, 머티리얼, 셰이더 |
| [Unity 한국어 매뉴얼: GPU 인스턴싱](https://docs.unity3d.com/kr/current/Manual/GPUInstancing.html) | GPU 인스턴싱 |
| [Unity 한국어 매뉴얼: 오클루전 컬링](https://docs.unity3d.com/kr/current/Manual/OcclusionCulling.html) | 오클루전 컬링, 절두체 컬링, 렌더러 |
| [Unity 한국어 매뉴얼: LOD](https://docs.unity3d.com/kr/current/Manual/LevelOfDetail.html) | 디테일 수준(LOD), 빌보드, 삼각형 |
| [Unity 한국어 매뉴얼: 섀도우 매핑](https://docs.unity3d.com/kr/current/Manual/shadow-mapping.html) | 섀도우 맵, 섀도우 매핑, 뎁스 텍스처 |
| [Unity 한국어 매뉴얼: 노멀 맵](https://docs.unity3d.com/kr/current/Manual/StandardShaderMaterialParameterNormalMap.html) | 노멀 맵, 노멀, 범프 맵, 폴리곤, 하이트 맵 |
| [Unity 한국어 매뉴얼: 밉맵](https://docs.unity3d.com/kr/current/Manual/texture-mipmaps-introduction.html) | 밉맵, 밉맵 레벨 |
| [Unity 한국어 매뉴얼: 렌더링 통계](https://docs.unity3d.com/kr/current/Manual/RenderingStatistics.html) | Tris, Verts, Batches, 드로우 콜, 버텍스 |
| [Unreal 한국어 문서: 계층형 LOD](https://dev.epicgames.com/documentation/ko-kr/unreal-engine/hierarchical-level-of-detail-in-unreal-engine) | 계층형 레벨 오브 디테일(HLOD), 스태틱 메시, 프록시 메시, 드로 콜 |
| [Unreal 한국어 문서: 월드 파티션](https://dev.epicgames.com/documentation/ko-kr/unreal-engine/world-partition-in-unreal-engine) | 월드 파티션, 스트리밍, 그리드 셀, 로딩 범위, 스트리밍 소스 |
| [Three.js 문서](https://threejs.org/docs/) | `BufferGeometry`(지오메트리), `InstancedMesh`, `LOD`, `frustumCulled`, `renderer.info.render.triangles` |

여기에 없는 표기(임포스터, 스플랫 맵, 오브젝트 풀링, 블룸, 포스트 프로세싱, 프러스텀 컬링 등)는 공식 한국어 문서에서 확인하지 않은 업계 관용 표기입니다. 표기를 둘 가운데 고를 때는 조정자 지시(드로우콜, 프러스텀 컬링, 섀도우맵)를 따랐습니다.

## 기초 네 항목

| 지금 표기 | 업계 통용어 | 영어 원어 | 비고 |
| --- | --- | --- | --- |
| 정점, 꼭짓점 | 버텍스 | vertex, vert(Unity 통계 Verts) | 좌표와 색·UV·노멀을 가진 점 |
| 삼각형 | 트라이앵글 | triangle | 버텍스 3개를 이은 면. GPU가 칠하는 단위 |
| 삼각형 수 | 트리스, 폴리곤 수 | tris(Unity 통계 Tris), poly count, `renderer.info.render.triangles` | GPU는 모든 면을 트라이앵글로 나눠 그리므로 게임 쪽에서는 폴리곤 수와 트라이앵글 수를 같은 뜻으로 씀 |
| 면 | 페이스 | face | 버텍스로 둘러싼 면 하나(대개 트라이앵글) |
| — | 폴리곤 | polygon | 본래 다각형. 게임 쪽에서는 폴리곤 수 = 트라이앵글 수, 로우폴리·하이폴리 |

## 대응표

| 지금 표기 | 업계 통용어 | 영어 원어 | 비고 |
| --- | --- | --- | --- |
| 메시 | 메쉬 | mesh | 사용자 표기. Unity·Unreal 한국어 문서는 "메시" |
| 모양 묶음, 모양 | 지오메트리 | geometry(`BufferGeometry`) | 코드 이름 `GeometryBatch`는 그대로 |
| 번호표, 꼭짓점 번호표 | 인덱스 버퍼 | index buffer | 트라이앵글이 버텍스 번호를 가리키는 표 |
| 정점 배열, 꼭짓점 자료 | 버텍스 버퍼 | vertex buffer | |
| 꼭짓점 색 | 버텍스 컬러 | vertex color | |
| 꼭짓점 위치 | 버텍스 포지션 | vertex position | |
| 법선, 면 방향 | 노멀 | normal | |
| 각진 모서리에서 법선 나누기 | 하드 엣지(크리스 노멀) | hard edge, creased normals | three.js `toCreasedNormals` |
| 재질 | 머티리얼 | material | |
| 사진 재질 | PBR 텍스처 | PBR texture set | 색·노멀·러프니스·AO 맵 |
| 거칠기 | 러프니스 | roughness | |
| 금속성 | 메탈릭 | metalness | |
| 절차 질감, 코드로 그린 무늬 | 프로시저럴 텍스처 | procedural texture | |
| 텍스처 적층, 겹겹이 칠하기 | 텍스처 블렌딩(레이어드 머티리얼) | texture blending, layered material | |
| 평면도 | 스플랫 맵 | splat map, terrain mask texture | 프로젝트 조어. 물·피복·포장·도로면을 칠한 지형 마스크 텍스처 |
| 고운 평면도 | 고해상도 스플랫 맵 | high-res splat map | 카메라 200m 안 타일에만 |
| 인쇄 그림판, 간판 그림판 | 텍스처 아틀라스 | texture atlas | |
| 그림 압축, GPU 압축 | GPU 텍스처 압축 | GPU texture compression(ETC2·BC1·ASTC) | |
| 그림자 지도, 그림자 맵 | 섀도우맵 | shadow map | |
| 방향광, 태양광 | 디렉셔널 라이트 | directional light | |
| 환경광 | 앰비언트 라이트, 환경 조명(IBL) | ambient light, image-based lighting | |
| 광원 | 라이트 | light | |
| 주광 | 키 라이트 | key light | 해가 맡음(디렉셔널 라이트) |
| 반구광 | 헤미스피어 라이트(반구광) | hemisphere light | Three.js `HemisphereLight`. 하늘색·땅색 |
| 반사광(매끈한 면의 반사) | 스페큘러, 리플렉션 | specular, reflection | 환경 맵·평면 반사·큐브맵 반사로 구현 |
| 반사광(튀어 오는 빛) | 바운스 라이트, 간접광, GI | bounce light, global illumination | 실시간 GI 없음. 반구광 땅 색으로 흉내 |
| 구석 어둡게 | 앰비언트 오클루전(AO) | ambient occlusion | SSAO 패스·라이트맵 없음 |
| 접촉 그늘, 접촉 음영, 접촉 마스크 | AO(앰비언트 오클루전) 마스크 | ambient occlusion mask | 프로젝트는 외곽에서 구운 마스크로 칠함 |
| 젖은 제방층 | 웻니스 블렌드 레이어 | wetness blend layer | 프로젝트 조어 |
| 빛 번짐 | 블룸 | bloom | |
| 후처리 | 포스트 프로세싱 | post-processing | |
| 톤 곡선 | 톤 매핑 | tone mapping | |
| 공기 원근, 공기색 | 대기 원근, 하이트 포그 | aerial perspective, fog | |
| 강 거울, 거울 반사 | 평면 반사 | planar reflection(three.js `Reflector`) | |
| 큐브 반사 | 큐브맵 반사 | cubemap reflection(`CubeCamera`) | |
| 다중 표본 | MSAA | multisample anti-aliasing | |
| 렌더 타깃 | 렌더 타깃 | render target | 그대로 |
| 그리기 명령 | 드로우콜 | draw call | Unity "드로우 콜", Unreal "드로 콜" |
| 합치기, 합친 메쉬 | 메쉬 병합, 배칭 | mesh merge, batching | |
| 같은 모양 반복 그리기 | 인스턴싱 | instancing(`InstancedMesh`) | |
| 거리별 단순화, 단순한 모양 | LOD, LOD 메쉬 | level of detail | |
| 먼 나무 그림, 세 높이에서 찍은 그림 | 임포스터 | impostor | |
| 그림 판 | 빌보드 | billboard | |
| 먼 땅 | 원거리 LOD 지형 | far-field terrain proxy(HLOD와 비슷) | 프로젝트 조어 |
| 건물 상자 | 바운딩 박스 프록시 | bounding-box proxy | 먼 건물을 감싼 직사각형 상자 |
| 경계 상자 | 바운딩 박스 | bounding box | |
| 경계 구 | 바운딩 스피어 | bounding sphere | |
| 시야 밖 제외, 화면 밖 제외, 절두체 컬링 | 프러스텀 컬링 | frustum culling | Unity 한국어 문서는 "절두체 컬링" |
| 가림 컬링 | 오클루전 컬링 | occlusion culling | |
| 그리는 끝 | 드로우 디스턴스 | draw distance, far clip | |
| 그리는 해상도 | 렌더 해상도 | render resolution | |
| 픽셀 배율, 화소 배율, 해상도 배율 | DPR(디바이스 픽셀 비율) | device pixel ratio | `UIScreen.scale`과 같은 값 |
| 화질 낮추기, 해상도부터 낮추기 | 동적 해상도 | dynamic resolution | |
| 한 장면 시간 | GPU 프레임 시간 | GPU frame time | |
| 프레임 간격 | 프레임 타임 | frame time | |
| 높이맵, 고도 격자, 높이 격자 | 하이트맵 | heightmap, DEM | |
| 격자 칸 | 그리드 셀 | grid cell | 늘 크기를 붙임(120m 그리드 셀) |
| 땅 조각, 조각 | 지형 타일, 타일 | terrain tile | |
| 조각 슬롯, 칸(재사용 자리) | 타일 슬롯(오브젝트 풀) | pool slot | |
| 고운 평면도 칸·슬롯 | 스플랫 맵 슬롯 | | |
| 받기·내리기, 이어 받기 | 타일 스트리밍(로드·언로드) | tile streaming, load/unload | |
| 받는 범위 | 로딩 범위 | loading range | Unreal 표기 |
| 보는 지점 | 스트리밍 원점(카메라 타깃) | streaming source, camera target | |
| 눈(거리 기준) | 카메라 위치 | camera position | |
| 시점 자리 | 촬영 지점 카메라 위치 | camera pose | 촬영 지점 = 판정 좌표, 카메라 위치 = 3D 카메라가 서는 곳 |
| 시점이 내려오는 장면 | 카메라 플라이인 | camera fly-in | |
| 둘레를 남는 시간에 짓기 | 타임 슬라이싱 | time slicing | |
| 작업 스레드 | 웹 워커 | Web Worker | |
| GPU에 올리기 | GPU 업로드 | GPU upload | |
| 사본 버리기 | CPU 사본 해제 | release CPU-side copy(`onUpload`) | |
| 주인공 모형 | 히어로 에셋 | hero asset | |
| 부품 조립, 상자·막대 짜 맞추기 | 모듈러 조립(키트배싱) | modular assembly, kitbashing | |
| 돌출 | 익스트루드 | extrude | 외곽을 높이만큼 밀어 올려 벽과 지붕을 만듦 |
| 삼각분할 | 트라이앵귤레이션 | triangulation(`ShapeUtils.triangulateShape`) | |
| 외곽 단순화 | 폴리곤 단순화 | polygon simplification(`preserve_topology`) | |
| 토폴로지 | 토폴로지 | topology | 그대로 |
| 뼈대·관절 | 본·조인트 | bone, joint | |
| 리깅 | 리깅 | rigging | 그대로 |
| 스킨 | 스키닝 | skinning(`SkinnedMesh`) | |
| 셰이더로 흔들기 | 버텍스 애니메이션 | vertex animation | 걷는 사람·새·나무 |
| 칠한 창 | 텍스처로 그린 창 | painted window | |
| 창 깊이(유리를 안쪽으로 밀기) | 패럴랙스 인테리어 매핑 | interior mapping | |
| 레이어 파일 | 레이어 파일 | layer file | 그래픽 용어 아님. 그대로 |
| 장소 그림 | 장소 그림(미리 렌더한 스틸) | pre-rendered still | 그래픽 쪽 설명에서만 괄호로 |
