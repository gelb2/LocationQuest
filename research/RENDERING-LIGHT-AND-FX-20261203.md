# 원본 조사 · 광원, 표면과 환경 효과

[LocationQuest PRD](../PRD.md)

2026-12-03 · [경안천 조명·효과 정본](../design/LIGHTING-EFFECTS-CANON.md)

## 원본에서 확인한 처리

| 대상 | 읽은 증거 | 제작에 옮길 부분 |
| --- | --- | --- |
| HeavyMach 1 `df603d01` | 원본 `BG_map11a.png` 600×340에는 나무의 명암과 공기감이 그림에 들어 있다. `SmokeTrail.png`는 32×32의 알파 이미지다. 복원 렌더러는 일반 스프라이트와 가산 합성 경로를 나누고, 궤적 코드는 시간에 따른 투명도와 혼합 인자를 전달한다. [원본 배경](../../HeavyMach/Resources/OriginalImages/BG_map11a.png) · [렌더러](../../HeavyMach/Sources/iOS/HMGLRenderer.mm#L220) · [궤적](../../HeavyMach/Sources/Core/Trail.cpp#L43) | 배경에서 재질과 광원의 인상을 먼저 만든다. 물보라·안개와 밝은 반짝임은 각각 알파·가산 정책을 정하고 따로 올린다. |
| HeavyMach 2 `10ff0660` | 원본 아트를 쓰는 복원판 PWA 캡처에서 어두운 제방·교량 아래와 밝은 잔디·금속 모서리가 분리된다. 복원 코드는 원본 타일 알파로 검은 그림자 타일을 준비하고, 기체 종류에 따른 오프셋을 준 뒤 본체보다 먼저 그린다. 입자는 아틀라스 프레임, 수명, 속도·중력, 페이드, 혼합 인자, 고정 풀을 쓴다. [복원판 화면](../../HeavyMach2/docs/public/media/gameplay-20261121/pwa-combat.png) · [그림자 원본 준비](../../HeavyMach2/Sources/Core/Presentation/PreparedTiles.cpp#L9) · [그림자 합성](../../HeavyMach2/Sources/Core/Presentation/PartSprites.cpp#L21) · [입자](../../HeavyMach2/Sources/Core/Simulation/Particles.cpp) | 물체에 그려진 자체 음영, 바닥에 떨어지는 그림자, 접점의 어두움과 이동 효과를 분리한다. 겹침은 발밑과 층 순서로 검사한다. |
| MachDefense `410fdb86` | 원본 `BG_01_01.jpg` 512×1024에 땅 오염과 금속 판의 이음·명암이 들어 있다. 복원 Apple 렌더러는 불투명·알파·사전곱 알파·가산을 각각 설정한다. 반투명 궤적의 정점 알파는 수명에 따라 낮아진다. [원본 배경](../../MachDefense/Resources/OriginalImages/BG_01_01.jpg) · [합성 코드](../../MachDefense/Sources/Platform/Apple/MDRenderer.mm#L153) · [궤적](../../MachDefense/Sources/Core/Simulation/Trail.cpp#L62) | 바닥 색 무늬와 이음의 어두움을 편집 가능한 레이어로 두고, 밝은 효과만 가산한다. 알파 가장자리와 깊이 순서를 달라진 배율에서 검수한다. |
| OPEN CRAB · 연구 사본 `ff3ee8af` | 방향광과 반구광, 2048 그림자, 별도 하늘 PMREM을 사용한다. 수면은 GPU 정점 파도와 여러 스케일의 잔물결 노멀을 합친다. 태양·하늘·절벽색을 시선 방향으로 계산해 반사하며 장면 반사용 다시 그리기 패스는 없다. 선체의 AO·거칠기·금속성, 발광, 데칼·컷아웃과 별도로 절벽 노멀을 쓴다. 물보라 배열은 고정 크기로 재사용한다. [원본 실행](https://open-crab-canyon.vercel.app/) · [셰이더·재질·리깅·후처리 계측](../references/GameDevResearch/research/analysis/open-crab-graphics-20261109.md#수면반사항적) | 광원·물결·반사·표면·투명 효과를 한 색 보정으로 섞지 않는다. 계산 반사를 같은 구도로 비교하고, 먼 입자와 잔노멀을 줄인다. |

위 소스 관측을 원작 Blender 작업 과정이나 작가의 광원 좌표 추정으로 확대하지 않는다. HeavyMach 1의 배경 SHA-256은 `01f6235a81254a0403df3f6b746d49fd99d87e49f1dd99247b74bc897b7b7837`, SmokeTrail은 `cf48a5304e87762a517278abd7fd9fb336ac079b43f15e0f8380eb0b0c7d3be3`이다. HeavyMach 2 복원 캡처는 `f6e776e1ca17a89875cf44baf4ec7ea4f4444e16ea9e8abe9750395eae6077d8`, MachDefense 배경은 `fab1206ee509fe405ae9c989d35fddd29b52e2ee45eb110218c40962d87db6c5`다.

## 효과를 만들 때 분리할 입력과 검사

| 항목 | 2D 제작 | 3D 제작 |
| --- | --- | --- |
| 광원·시간대 | 게임 카메라에 맞춰 밝은 면과 어두운 면을 각각 그린다. 같은 햇빛 벡터로 벽·지붕의 밝기와 바닥 그림자의 방향을 정한다. 나무는 내부 음영과 바닥 마스크를 별도 자산으로 편집한다. | 방향광, 하늘 반구광, 환경광 PMREM, 근거리 조명을 따로 놓고 켜서 비교한다. 물의 태양 반짝임은 같은 방향광 벡터를 읽는다. 램프 발광 텍스처만으로는 주위 벽이 밝아지지 않으므로 필요한 지점에 점광원을 둔다. |
| 접지·그림자 | 과도하게 어두워지지 않도록 바닥 그림자를 한 층에서 찍고 인물 발밑 접촉 그림자는 짧게 그린다. 벽·난간·수목의 가림 마스크에 그림자와 인물 순서를 연결한다. 물까지 땅 그림자를 스탬프하지 않는다. | 동적 그림자는 방향광의 그림자 카메라와 깊이 맵으로 만든다. 선형 거리, 맵 크기, bias와 normalBias를 함께 조절하고 난간·인물의 접지와 어긋나는지 두 시점에서 확인한다. 고정 구조의 AO는 바닥·난간 주변 간접광을 보완한다. |
| 색·음영 텍스처 | 큰 명암 덩어리와 재질 얼룩을 분리해 쌓는다. 파편·이음·젖은 흔적을 그려 실제 게임 크기로 내보낸다. 불투명 픽셀 기준으로 가장자리와 덩어리를 점검한다. | Base color에는 도색·얼룩을 둔다. 노멀은 요철의 방향, 거칠기는 하이라이트 폭, 금속성은 재질 반응, AO는 간접광 가림을 제어한다. 반복 타일과 교각 맞물림의 베이크 UV를 분리한다. UV 경계·노멀 방향·밉맵 번짐을 확인한다. |
| 물 반사·굴절 | 수면 폴리곤에만 그림자와 독립된 밝은 단을 둔다. 가산 명암을 끈 컷과 비교해 가로 물결과 제방 경계가 남는지 본다. 전경 반사 모양이 필요한 경우 미러 실루엣을 분리해 퍼뜨린다. | 프레넬은 비스듬한 시선에서 반사 비중을 늘린다. 계산 반사와 평면 반사를 같은 수면에서 시험하며 후자는 가상 카메라의 장면 그리기 비용을 포함한다. 굴절, 물속 깊이 흡수, 수면에 비친 광원과 실제 스펙큘러를 따로 구분한다. 경안천 현재 코드는 굴절 패스를 만들지 않았다. |
| 입자와 반투명 | 태어난 위치, 이동 방향, 수명·크기·알파·혼합 모드를 정한다. 물거품은 알파로 합성하며 어두운 안개와 빛 번짐을 같은 가산 레이어에 두면 재질 대비가 무너진다. | 고정 배열에 점 위치·알파를 넣고 한 묶음으로 그린다. 물보라는 깊이 테스트를 쓰고 깊이는 쓰지 않는다. 수목 끝·물보라·낙엽을 추가할 때 같은 풀의 상한을 검토한다. 화면 밖과 먼 거리는 비용부터 줄인다. |
| 안개·공간 깊이·색 | 원경의 대비·선을 낮추고 근경의 접지와 구조를 살린다. 전체 저녁 색막과 발광 레이어를 분리해 길·핀 대비를 본다. | 완만한 거리 안개, 안개 스프라이트, 높이 안개는 서로 다른 비용이다. 현재 일반 재질은 거리 안개를 읽는다. 수면·입자 같은 커스텀 셰이더와의 경계는 별도 검수 대상이다. 노출·sRGB 출력은 한 경로에서 적용하고 Bloom·노이즈·색 보정은 각각 비교한다. |
| 자산 출력·필터 | 실제 화면 배율에서 픽셀 시트와 투명 여백·피벗을 점검한다. 원경 확대·축소와 알파 테두리 색 번짐의 차이를 기록한다. | 아틀라스에는 밉 레벨 여백을 둔다. 색 맵의 sRGB와 수치 맵의 선형 값을 구분한다. WebP의 전송량과 펼친 텍스처 메모리를 별도로 기록하고 KTX2 적용은 실기기 디코드와 품질을 확인한다. |

알파 합성과 가산, 반사 타깃 및 재질 계산의 기준을 확인했다. [W3C 합성과 혼합](https://www.w3.org/TR/compositing-1/) · [Three.js PBR과 AO](https://threejs.org/docs/pages/MeshStandardMaterial.html) · [Three.js PMREM](https://threejs.org/docs/pages/PMREMGenerator.html) · [Three.js Reflector](https://threejs.org/docs/pages/Reflector.html) · [Three.js Points](https://threejs.org/docs/pages/Points.html) · [Khronos glTF 재질·텍스처](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#materials)

## 경안천 실행에서 확인한 차이

macOS Chrome 세로 창에서 Vite 압축 빌드 `index-D5B63uyu.js`를 열었다. 보행교에 도착해 가까이 보기를 누르고 낮 설정을 유지했다. 같은 카메라가 고정된 뒤 120프레임 표본을 각각 읽었다. 드로콜과 삼각형은 주 화면·그림자·반사 중 해당 방식이 제출한 명령을 포함한다. 텍스처 수는 Three.js의 집계값이다.

| 수면 반사 | 프레임 간격 p95 | 평균 드로콜 | 평균 삼각형 | 텍스처 |
| --- | ---: | ---: | ---: | ---: |
| 평면 반사 | 17.8ms | 225 | 722,568 | 32 |
| 하늘·둔치색 계산 반사 | 17.9ms | 154 | 473,180 | 31 |

평면 반사에서는 건물과 교량이 구부러져 비쳤다. 계산 반사는 하늘과 둔치색의 변화가 남고 건물 실루엣이 비치지 않았다. 이 표본에서는 계산 반사가 그림 제출량을 줄였고 p95 차이는 0.1ms였다. 짧은 데스크톱 표본이므로 휴대폰 성능은 실기기에서 별도로 확인한다. [평면 반사 계측](http://127.0.0.1:43934/?view=3d&measure=1) · [계산 반사 계측](http://127.0.0.1:43934/?view=3d&reflection=sky&measure=1) · [계측 코드](../game-map/src/render-measure.js)

Chrome에서 2D 저녁의 나무 접지·건물 그림자·가로등과 수면 픽셀, 3D 저녁의 교량 상판 점광원·창 발광을 직접 확인했다. Node 검사는 두 시간대의 그림자 방향, 밝은 면과 수치 상한, 90초 표본의 물거품 경계와 결정적 재생을 포함한다. [회귀 검사](../game-map/src/lighting.test.js)


## 좌상단 햇빛 적용 근거

Derek Yu는 단순한 입체로 빛과 그늘의 덩어리를 잡고 근접한 색을 줄여 픽셀의 형태를 읽게 한다. Godot의 2D 문서는 같은 방향의 평행광을 가림과 함께 사용하고, 물체에 붙은 노멀·정반사 정보와 픽셀 격자를 분리하는 방법을 설명한다. 경안천 2D의 고정 시점에서는 그림자 투영을 저해상도 캔버스에서 계산하고, 수목과 창의 색은 밝은 쪽 몇 픽셀에 집중한다. [Derek Yu 픽셀 아트](https://derekyu.com/makegames/pixelart2.html) · [Godot 2D 광원과 정반사](https://docs.godotengine.org/en/stable/tutorials/2d/2d_lights_and_shadows.html)

Three.js는 방향광의 위치와 목표로 평행광을 정하고 그 방향의 직교 카메라에서 가림 깊이를 구한다. 경안천은 이 깊이를 물체와 수면에 공유한다. 표준 PBR은 노멀·거칠기와 시선으로 광택의 방향과 폭을 계산한다. 수면은 파면 노멀에서 반사한 시선과 태양 방향을 비교해 직접 반짝임을 더한다. [Three.js 방향광](https://threejs.org/docs/pages/DirectionalLight.html) · [Three.js 그림자](https://threejs.org/manual/pages/shadows.html) · [Three.js 표준 재질](https://threejs.org/docs/pages/MeshStandardMaterial.html)
