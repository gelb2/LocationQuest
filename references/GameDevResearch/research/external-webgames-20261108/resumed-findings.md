# 공개 코드·실행 추가 조사

2026-11-08. 기존 CLI 조사 뒤 이 연구 대화에서 확보한 근거다. 이전 접근 실패 기록을 보존한다.

## 확인 결과

공개 HTTP 요청으로 HTML과 연결된 JS 812,793바이트를 받았다. 제목은 OPEN CRAB — Canyon Run이다. Three.js r170은 JS 상수와 실행 DOM의 canvas data-engine에서 함께 확인했다. postprocessing v6.36.4 표기도 번들에 있다. Vite의 사용 여부나 제작자의 개발 환경 전체는 확정하지 않았다.

| 대상 | 확인한 구현 | 근거·한계 |
|---|---|---|
| 항해 | Qx.step이 속도·조타·자동항해를 계산한다. 초기 자동항해가 켜져 있고 A/D 입력은 해제한다. 강폭 밖으로 나가면 위치를 경계로 제한한다. 끝 구간에서 시작 좌표로 되돌린다 | 정적 코드 추적. 실제 키보드 조타·종점 도달 검사는 남음 |
| 물결·배 자세 | 파도 높이 표본으로 상하·피치·롤을 계산하고 감쇠 진동으로 따라간다. 물 표면은 별도 GLSL 셰이더 | 물리 엔진의 부력 시뮬레이션으로 표현하지 않음 |
| 협곡 | 코드가 협곡 메시·바위 인스턴스·노이즈 기반 재질을 만든다 | 외부 지형 모델을 읽는 경로는 이 생성 함수에서 없음 |
| 배·선원 | open_crab.glb를 읽고 NET/DECAL/FLAG 이름별 재질을 처리한다. CREW 노드 5명의 몸과 팔을 sin 함수로 움직인다 | 모델의 animations=0, skins=0과 일치. 리깅된 클립 재생으로 표현하지 않음 |
| 갈매기 | gull.glb의 첫 애니메이션을 16마리에 재사용한다. gull_hero.glb 2마리는 별도 이동 경로로 비행한다 | 첫 모델은 skin·clip 각 1개. 두 번째는 둘 다 0개 |
| 화면 | 그림자·안개·광선·Bloom·ACES·색보정·비네트·노이즈·SMAA를 연결한다. 카메라는 추적/시네마틱 경로를 제공한다 | 1280×720 실제 화면에서 배·물·협곡·갈매기 확인. FPS 미측정 |
| 소리 | Web Audio로 sea_loop, splash0–2, horn의 m4a를 요청한다. 사용자 입력 뒤 AudioContext를 시작한다 | 소리 청취·파일별 출처 미검증 |
| 입력 | W/S·A/D·화살표, 포인터 드래그·휠, C/P/H/M, 1/2, 화면 버튼이 연결돼 있다 | 갈매기·선원 버튼 클릭 뒤 꺼짐 문구 확인. 전용 터치 조타 UI는 확보 코드에서 발견하지 못함 |
| 저장·네트워크 게임 | 확보 번들에서 localStorage/sessionStorage/indexedDB/WebSocket 문자열이 각각 0개다. 항해 업데이트에서 승패·점수·진행 저장 경로를 발견하지 못했다 | 이 범위의 부재 근거다. 모든 서버 기능이 없다고 증명한 결과는 아님 |

따라서 비교 대상은 현재 근거상 **배 한 척을 중심으로 한 반복 항해·시각 데모**다. 전투·승패·진척 저장이 있는 게임의 완료 범위와 구분해야 한다. 기존 보고서의 3–5분 전투 시제품은 이 대상보다 기능 범위가 넓은 별도 제안이다.

## 자산·제작 방식

- 배 파일: 8,175,572바이트, 노드 442개, 메시 205개, 재질 22개. generator는 Khronos glTF Blender I/O v5.1.20이다. Blender 내보내기 흔적이며 전체 모델을 Blender에서 처음부터 만들었다는 증거는 아니다.
- 배 원본: HTML은 zoherrose7의 Salt-Beaten Fishing Trawler를 수정했다고 표시하고 CC BY 4.0을 명시한다. [페이지가 연결한 원작](https://sketchfab.com/3d-models/fd28c35b76754c9386b32aa281a0e238). 원작 페이지의 별도 라이선스 대조는 남았다.
- 일반 갈매기: 519,256바이트. GLB 자체에 Dayvable, Seagull, CC-BY-4.0, 원작 링크가 있다. 스킨 1개와 ArmatureAction.006 클립 1개다.
- 근접 갈매기: 1,397,248바이트. GLB에 Julian Johnson-Mortimer/FreddyFoxFreddy, seagull v1, CC-BY-4.0이 있다. glTF-Transform v4.5.1과 meshopt/WebP 확장이 남아 있다.

기존 모델·클립을 재사용하고, 코드로 환경·움직임을 구성한 조합은 확인했다. AI 생성 여부, 사람의 편집량, 제작 시간, 사용한 프롬프트·모델은 확인하지 못했다. 번들의 녹화용 프레임 함수와 디버그 함수도 개발 기간을 입증하지 않는다.

## 직접 실행과 남은 검사

REA가 기존 브라우저와 분리된 headless Chromium 156.0.8078.80을 실행했다. 1280×720에서 로딩 종료와 실제 장면을 캡처했다. 다른 실행에서는 갈매기·선원 버튼을 순서대로 눌러 DOM의 꺼짐 문구와 off 클래스 변화를 확인했다. 두 실행의 page-errors는 0건이며 도구가 소유한 프로세스는 종료됐다. 이것을 전체 게임 무오류나 실제 휴대폰 지원의 근거로 확대하지 않는다.

키보드 조타·카메라·소리·끝 구간 반복·장시간 안정성·실제 모바일·성능은 미검사다. 저자·제작 시간 조사도 남았다. 목표 완료·실패·저장은 확인된 항해 루프에 없으므로 해당 기능을 실행했다고 보고하지 않는다.

## 보고 페이지 추가 검색

Sites가 반환한 저장 버전 67의 소스 SHA는 `366e651976468e1bd1d5fe8712daf3db5e6b47f3`이다. 로컬 보고 저장소에 이 객체가 있어 checkout 없이 문서·페이지 소스를 검색했다. 메타버스/metaverse/zepeto/gather.town/roblox/open-crab/웹게임/webgame 일치는 없었다. 이전 working tree 검색보다 범위를 좁혀 실제 저장 판본을 확인한 결과다. 이미지 속 글자·다른 사이트·전체 과거 판본은 조사하지 않았다. 저장 버전과 현재 운영 배포가 같다는 확인도 별개다.

## 근거

- [공개 HTML](evidence/resumed-public-index.html), [JS](evidence/index-DyRfyrq1.js), [코드 위치·해시](evidence/resumed-static.json)
- [GLB 메타데이터·해시](evidence/resumed-glb-metadata.json)
- [실행 기록](evidence/resumed-runtime.json), [버튼 조작](evidence/resumed-controls.json), [실행 화면](evidence/runtime-screen.png)
- [저장 버전 검색](evidence/resumed-site-version-search.json)

REA 정적 분석은 JS 1개를 파싱했고 실패는 0개다. 의미 그래프는 보존 한도에 도달해 partial이다. 결과 전체를 완전 분석으로 쓰지 않았다. 현재 결론은 위의 직접 읽은 함수·GLB 구조·실행 결과에 한정한다.
