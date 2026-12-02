# 경안천 수변 게임 지도

시장 쪽 입구에서 수변 보행교를 건너 공원 산책로와 잔디마당까지 이동한다. 실행 화면 상단에서 2D와 3D를 고를 수 있다. 지도 핀과 목록의 목적지는 같은 경로를 사용한다. 지도를 바꿔도 선택한 목적지와 낮·저녁 설정을 유지한다.

[2D 지도 열기](http://127.0.0.1:43934/?view=2d) · [3D 지도 열기](http://127.0.0.1:43934/?view=3d) · [시각 디자인 정본](../VISUAL-DESIGN-CANON.md)

```sh
cd game-map
npm ci
npm test
npm run build
npm run preview -- --port 43934
```

## 제작 파일

| 파일 | 역할 |
| --- | --- |
| [layout.js](src/layout.js) · [river-source.json](src/river-source.json) | OSM 물길, 게임 좌표 변환, 보행교 높이와 공통 경로. 시장·공원 지점과 건물은 게임용 배치다. |
| [pixel-map.js](src/pixel-map.js) · [pixel-land.js](src/pixel-land.js) | 2D 지면·수면·보도·난간·지붕·나무·인물의 픽셀 레이어. 낮과 저녁 배경을 따로 그린다. |
| [world-3d.js](src/world-3d.js) · [terrain.js](src/terrain.js) | 지형 메시, 보행교와 상점, 낮·저녁 조명, 경로와 입체 카메라. 수면은 고정 크기 반사 타깃과 방향이 다른 파형으로 그린다. |
| [footbridge.blend](atlas/footbridge.blend) · [footbridge.glb](public/assets/footbridge.glb) | 교량 아치·난간·바닥과 깃발. GLB에 깃발 뼈대 2개와 `River breeze` 클립이 들어 있다. |
| [build_bridge.py](tools/build_bridge.py) · [surfaces.js](src/surfaces.js) | Blender 원본을 재생성하는 스크립트, 실제 색·노멀·거칠기 재질과 간판 연결. |
| [layout.test.js](src/layout.test.js) | 경로 끝점, 물길과 교량의 연결, 부두 지형의 면 방향, GLB의 재질·깃발 관절·웨이트를 확인한다. |

경안천 중심선은 [OpenStreetMap 원천](https://api.openstreetmap.org/api/0.6/map?bbox=127.2545,37.4068,127.2695,37.4153)의 way 160461741을 변환했다. 데이터의 [라이선스와 기여자 표기](https://www.openstreetmap.org/copyright)를 적용한다. 하천 밖 지형의 높이와 건물·보행로·상점은 게임용으로 제작했다. 좌표와 현장 통행을 아직 검증하지 않았다. 청석공원은 지역 맥락에 참고했다. [광주시 청석공원 자료](https://www.gjcity.go.kr/gjvision/apps/webzine/view/2010)

3D 재질은 Poly Haven의 CC0 자료를 축소한 로컬 WebP를 사용한다. 콘크리트는 Charlotte Baglioni, Dario Barresi, Rico Cilliers의 자료를 썼다. 지형과 금속은 Amal Kumar의 자료를 썼다. [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007) · [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) · [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet)

## 검사 범위

macOS Chrome 세로 창에서 2D와 3D를 열었다. 시장에서 교량과 공원으로 이동하고, 지도 전환으로 목적지와 조명이 유지되는 것을 확인했다. 3D 근접 시점에서 교량 메시와 수면 반사를 확인했다. 지도 조작·물결·이동은 브라우저에서 처리한다. 지도에는 DB·LLM 연결이나 타이머 쓰기가 없다.

2D는 헤비멕 시리즈 원본, 3D는 OPEN CRAB 원본을 제품 채택의 품질 하한으로 적용한다. 참조 화면과 직접 비교했을 때 2D의 지형과 오브젝트 미술, 3D의 표면 마모와 자연물·물결에는 차이가 있다. 압축 빌드의 두 실행 주소와 GLB·WebP 파일의 HTTP 응답을 확인했다. 압축 빌드에서 화면을 재확인하려던 단계에서 브라우저 창 조작 연결이 끊겼다. iOS와 Android 실기기 처리 비용과 현장 동선은 별도 검증 범위다. [그래픽 렌더링 정본](../design/GRAPHICS-RENDERING-CANON.md) · [OPEN CRAB 원본](https://open-crab-canyon.vercel.app/) · [헤비멕 시리즈 조사](../PROJECT-REVIEW.md)
