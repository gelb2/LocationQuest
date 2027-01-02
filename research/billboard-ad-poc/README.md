# 3D 광고판 로컬 시험

[기록](../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../PRD.md) · [앞선 광고판 기술 검토](../../records/BILLBOARD-ADS-ADAPTER-REVIEW-20261210.md)

저장소 루트에서 시험을 실행하면 Chrome에서 광고판을 표시하고 추적 시점과 프레임 시간을 기록한다.

## 준비

저장소의 `three`와 `playwright-core`, Node.js, 설치된 Google Chrome이 필요하다. 의존성이 기준 폴더에만 있으면 아래 명령으로 링크를 만들고 시험과 문서 검사가 끝난 뒤 링크만 지운다. [로컬 실행 환경](../../ADR-001-MACOS-NATIVE.md)

```sh
ln -s /Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/node_modules node_modules
```

## 실행

1. 저장소 루트에서 실행한다. 서버는 루프백 주소 두 곳에서 열리고 실행기는 헤드리스 Chrome을 사용한다. 공개 VAST 태그와 동영상은 이때 받아 재생한다.

   ```sh
   node research/billboard-ad-poc/measure.mjs /tmp/locationquest-billboard
   ```

2. 지정한 폴더에서 `results.json`, `processes.json`, PNG 5장을 확인한다. 최종 판정이 실패해도 관측값과 오류를 기록한다. 원본 태그의 추적 주소는 로컬 기록기로 바꿔 부른다.
3. 실행기가 띄운 Chrome과 서버는 완료, 실패, 중단 뒤에 닫힌다. `results.json`의 `shutdown.remaining`이 빈 목록이면 기록한 PID가 모두 종료됐다. 임시 링크를 만들었다면 `unlink node_modules`로 링크를 지운다. [검사 브라우저 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)

직접 조작하려면 `node research/billboard-ad-poc/server.mjs`를 실행하고 출력된 `page` 주소를 연다. 각 버튼으로 소재와 가림을 확인한다. Google과 IAB 샘플은 자동 실행에서 둘 다 확인한다. 서버는 실행한 터미널에서 Ctrl-C로 닫는다.

## 실제 지도 시험

2026-12-12에 더했다. 운영 코드는 그대로 두고, 로컬 지도 빌드에 시험 코드를 주입한다. 결과와 판단은 [광고판 연동 기록](../../records/BILLBOARD-ADS-INTEGRATION-20261212.md)에 있다.

1. 광고 자리 후보를 센다. 지도와 같은 함수로 지형 타일의 정류장 쉘터를 고른다.

   ```sh
   node research/billboard-ad-poc/slots.mjs game-map/public/tiles research/billboard-ad-poc/evidence/slots-gwangju.json
   ```

   서울 타일이 들어오면 서울 타일 폴더(도시 설정의 `cities/seoul/tiles`)를 넘긴다.
2. 지도를 빌드하고 맥 브라우저(390×844, CPU 4배 감속) 또는 안드로이드 에뮬레이터에서 잰다. 사용자 지시(2026-12-12)로 사용자가 다시 말하기 전까지 연결된 실제 휴대폰은 쓰지 않는다. 스크립트가 지도 정적 파일(`LQ_MAP_PORT`)과 다른 출처의 소재 서버(`LQ_PORT`)를 직접 띄운다. 에뮬레이터는 `adb -e`로만 붙어 두 포트의 adb reverse와 개발자 도구 포워드를 만들고, 끝나면 그 셋만 지우고 연 탭만 닫는다.

   ```sh
   npm run -s build:map
   LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/map-measure.mjs /tmp/lq-ads-map mac 4
   LQ_PORT=43950 LQ_MAP_PORT=43951 AD_ROUNDS=2 node research/billboard-ad-poc/map-measure.mjs /tmp/lq-ads-map emulator 1
   ```

3. 공개 문서의 응답 예로 메타모아·타겟픽 어댑터를 대조한다: `node research/billboard-ad-poc/adapters.check.mjs`

4. 하늘 광고(비행선·배너 견인 비행기)와 전광판을 서울 남산 지도에 띄워 잰다. 서울 쉘터와 새 전광판 자리 후보는 `slots.mjs`·`seoul-sites.mjs`에 서울 타일 폴더를 넘겨 센다.

   ```sh
   node research/billboard-ad-poc/seoul-sites.mjs game-map/public/cities/seoul/tiles research/billboard-ad-poc/evidence/sites-seoul.json
   LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/aerial-measure.mjs /tmp/lq-ads-aerial 4
   ```

   [하늘 매체 주입 코드](aerial-probe.js)는 띄우기 전에 화면 위쪽 띠의 시야를 깊이 판정으로 확인하고, 띠가 가려져 있으면 띄우지 않는다.

5. DuskSortie 비행선(L 30)·수송기(C-130J) 모형과 비행 계산을 DuskSortie 저장소에서 읽기만 해서 불러와 남산 지도에 띄우고 광고판·플래카드를 단다. `DUSK_ROOT`가 DuskSortie 저장소다(기본값은 이 맥의 경로).

   ```sh
   LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/dusk-measure.mjs /tmp/lq-ads-dusk 4
   ```

6. 지도에 건 하늘 광고(game-map/src/ads/)를 확인한다. 광주·광고를 끈 서울은 광고 파일을 받지 않고, `ads=1`인 서울은 노출을 기록하는지 본다. 노출 기록은 [광고 조립](../../game-map/src/world-real/map/picture.js)에 `boards.measure()` 호출을 되살린 빌드에만 남는다([노출 기준](../../SKY-ADS-CANON.md#노출-기준)). 프레임은 재지 않는다. GPU 측정 잠금을 잡은 셸에서 돌린다.

   ```sh
   npm run -s build:map
   bash .agents/team/tools/gpu-lock.sh take LocationQuest-ads $$ && LQ_MAP_PORT=43951 node research/billboard-ad-poc/sky-check.mjs /tmp/lq-sky 150; bash .agents/team/tools/gpu-lock.sh release $$
   ```

7. 지도에 붙인 지상 광고판·전광판을 확인한다. 광주·광고를 끈 서울은 광고 파일을 받지 않고, `ads=1`인 서울은 자리 파일의 보는 자리에 카메라를 세워 외벽 전광판(교차로 규칙·OpenStreetMap), 옥상 전광판, 쉘터 광고 면, 남산 전광판의 노출 기록과 낮·밤 화면을 남긴다. 노출 기록은 6번과 같이 호출을 되살린 빌드에만 남는다. 지도 조각이나 자료가 바뀌었을 때는 먼저 자리 정하기 도구를 돌린다. 자료 파일은 [구청 허가와 기금조성 목록](../../game-map/tools/ads/rooftop_permits.py), [확인된 전광판과 백화점](../../game-map/tools/ads/real_screens.py), [OpenStreetMap](../../game-map/tools/ads/osm_ads.py) 도구가 만든다.

   ```sh
   node game-map/tools/ads/ground-sites.mjs
   npm run -s build:map
   bash .agents/team/tools/gpu-lock.sh take LocationQuest-ads $$ && LQ_MAP_PORT=43951 node research/billboard-ad-poc/ground-check.mjs /tmp/lq-ground; bash .agents/team/tools/gpu-lock.sh release $$
   ```

   둘째 인자로 구역(`gangnam`, `dongdaemun`)을 주면 그 구역의 자리 종류마다 하나씩과 구역을 내려다본 한 장을 찍는다. 셋째 인자(쉼표로 나눈 자리 종류, 예 `roof-screen`)로 그 종류만 다시 볼 수 있다.

[주입 코드](map-probe.js)는 지도 번들의 객체 생성자로 광고판을 만들고, 시야는 지도가 이미 그린 깊이 버퍼와 광고판을 견줘 보이는 픽셀을 센다. 지도는 GPU에 올린 버텍스 배열을 CPU에서 지우므로 레이캐스트로는 가림을 잴 수 없다.

## 기간제 직접 광고 미리보기

저장소 루트에서 서울·경기 광주의 자리, 모드, 소재 ID, 승인 기간과 일수를 텍스트로 본다. 지도에 띄울 수 있는 후보를 계산한다. 배너가 실제 화면에 들어오는지는 카메라와 표시 조건에 달려 있다. [기간제 직접 광고 규칙](../../SKY-ADS-CANON.md#기간제-직접-광고-시험) · [Fly Pieter 조사](../../records/BILLBOARD-ADS-FLY-PIETER-20261229.md)

```sh
node research/billboard-ad-poc/sponsor-preview.mjs 2027-01-03
node --test research/billboard-ad-poc/sponsor-schedule.test.mjs
```

지도의 기존 `three` 의존성으로 광고 규격 함수를 읽는다. [기본 캠페인 파일](sponsor-example.json)의 기간·모드·승인 상태·소재 값을 별도 JSON에서 바꾼 뒤 파일 경로를 둘째 인자로 넘긴다. 날을 생략하면 견본 기준일인 2027-01-03을 쓴다. 종료일에는 데모 소재나 다음에 승인된 소재가 나온다. 서울 지상 광고는 현재 자리 파일과 동일한 배정으로 데모 소재를 확인하고, 하늘 광고의 데모 표시는 기존 출격 순환을 뜻한다.

`--inventory`는 서울 지상 전체를 매체·규격별로 세고 선택 가능한 전광판과 인쇄판을 각각 표시한다. `--fingerprint`가 내놓는 `slot`과 `fingerprint`를 승인 JSON의 캠페인에 복사한다. 해당 파일을 `--site` 명령의 마지막 인자로 넘기면 양쪽 모드의 배정을 본다. 현재 자리 지문이 승인 값과 다르거나 빠지면 그 자리의 데모가 나온다. 감싼 화면과 규격이 다른 판은 기간 배정에서 제외한다.

```sh
node research/billboard-ad-poc/sponsor-preview.mjs --inventory
node research/billboard-ad-poc/sponsor-preview.mjs --fingerprint -19_0/wall-screen/1
node research/billboard-ad-poc/sponsor-preview.mjs --site -19_0/wall-screen/1 2027-01-03 data.json
```

## 소재와 추적

```mermaid
flowchart LR
    engines["이미지 · VAST · 네이티브"] --> normalize["응답 어댑터"]
    normalize --> display["Three.js 메쉬에 텍스처 표시"]
    display --> timing["렌더 시작 · 재생 시점 · 시야 판정"]
    timing --> record["로컬 추적 기록기"]
```

각 공급 응답에서 소재와 추적 주소를 꺼내면 광고판은 같은 방식으로 텍스처를 표시한다. VAST 선형 광고는 브라우저가 MP4를 재생하고, 네이티브는 이미지 아래에 제목을 그린 캔버스를 텍스처로 쓴다.

시야 판정은 레이캐스트(raycast, 시선 위 가림 물체 확인)로 보이는 면을 구한다. 현재 브라우저 판정과 측정값은 작업 기록에 있다. [시험 결과](../../records/BILLBOARD-ADS-POC-20261210.md)

## 시험 계획

PRD LQ-05와 그래픽 렌더링·렌더링 전략·웹 구조 정본을 검토했다. 독립 장면에서 송출 경로를 검증하는 작업이므로 제품 요구와 지도 렌더링 규칙은 유지한다. 배포 제외 목록의 `research/`에 시험 코드를 둔다. [그래픽 렌더링](../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md) · [웹 구조](../../WEB-ARCHITECTURE-CANON.md)

| 입력 | 확인할 결과 |
| --- | --- |
| 교차 출처 이미지, 응답 헤더 켬·끔 | 텍스처 업로드 및 기본 소재 복구 |
| 공개 VAST와 네이티브 응답 예시 | 첫 프레임·추적 시점·웹 요청·보이는 픽셀 |
| 교차 출처 iframe과 건물 | 브라우저 예외와 CSS3D 앞뒤 두 장면 |
| 정면·가림·작은 면적·큰 각도·탭 숨김 | 연속 시간 초기화와 한 번의 시야 노출 |
| 광고판 0·3·10개 | 프레임 간격, 렌더 시간, 드로우콜, 메모리 추정치 |
