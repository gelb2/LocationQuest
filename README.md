<p><b>한국어</b> | <a href="README.en.md">English</a></p>

# LocationQuest

[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md)

브라우저에서 서울과 경기도 광주시의 3D 지도를 탐색한다. ARGOS 전투에서는 같은 지도에서 전차를 몬다. 지도모드(Seoul Atlas)와 게임모드(Seoul Breach)는 별도 웹 주소로 제공되며, 설치와 로그인 없이 바로 열린다.

| 바로 열기 | 모드 | 주소 |
| --- | --- | --- |
| **Quick Look · 지도모드 (Seoul Atlas)** | 서울·광주 3D 지도 탐색 전용 | **[atlas.sass.studio](https://atlas.sass.studio/)** |
| **Quick Play · 게임모드 (Seoul Breach)** | 초중전차 ARGOS 3D 전투 전용 | **[breach.sass.studio](https://breach.sass.studio/)** |
| **통합 진입 (둘 다 열기)** | 탐색·전투 통합 화면 | [locationquest.rainmaker8492.workers.dev](https://locationquest.rainmaker8492.workers.dev/) |

> **공지 (2027-01-01)** · 게임 개발 중 OpenAI Codex CLI 계정 비활성화(「폭력 행위」 통보) 경위·원문·메일 캡처: **[Codex 계정 비활성화 기록 바로가기](records/CODEX-DEACTIVATION-20270101.md)**

<div align="center">

<p>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white">
  <img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Three.js 0.187" src="https://img.shields.io/badge/Three.js-0.187-111111?style=flat-square&logo=threedotjs&logoColor=white">
  <img alt="PostgreSQL Neon" src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=flat-square&logo=postgresql&logoColor=white">
  <img alt="Cloudflare R2" src="https://img.shields.io/badge/Cloudflare-R2-F38020?style=flat-square&logo=cloudflare&logoColor=white">
  <img alt="Cloudflare Workers hosting" src="https://img.shields.io/badge/Cloudflare_Workers-hosting-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white">
</p>

<a href="https://atlas.sass.studio/"><img src="records/screens-20270101/map-namsan-day.jpg" alt="남산 N서울타워와 서울 도심이 보이는 2027년 1월 1일 Seoul Atlas 3D 지도" width="860"></a>

<p><sub>서울 도심과 남산 3D 지도 (Seoul Atlas). 2027년 1월 1일 운영 화면</sub></p>

</div>

2026년 12월 2일에 시작했다. 공개 퀘스트 코스와 사진 미션은 12월 12일부터 중지 상태다. 서울 2D·3D 탐색에서 걷기 코스와 서울 25개 구 행사·가 볼 곳을 보고, AI 앱을 연결해 개인 코스를 만든다. [서비스 방향](PRD.md#서비스-방향) · [서울 관광코스](QUEST-COURSE-CANON.md#서울-관광코스) · [서울 행사](design/UI-CANON.md#지도의-서울-행사) · [개인 코스 만들기](AI-CONNECT-GUIDE.md)

[소개 영상](#소개-영상) · [첫 화면](#첫-화면) · [ARGOS 전투](#argos-전투) · [게임 화면](#게임-화면) · [운영 화면](#운영-화면) · [서울 지도](#서울-지도) · [웹 구조](#웹-구조) · [CMS](#cms가-움직이는-순서) · [원천자료](#원천자료-수) · [실행](#실행) · [남산 검사 결과](#남산-검사-결과) · [문서](#문서) · [개발 현황](#개발-현황) · [만든 이유](#이-프로젝트를-만든-이유) · [개발자의 변](#개발자의-변) · [라이선스](#라이선스)

## 소개 영상

<a href="https://pub-5a0fae5c2dac4ffcae3c0fe065ad047b.r2.dev/media/argos-intro-ko.mp4"><img src="records/screens-20261224/argos-intro-ko.webp" alt="ARGOS 소개 영상 미리보기. 전차가 기갑 종대와 헬기를 부수고 건물이 무너진다" width="860"></a>

[영상 재생](https://pub-5a0fae5c2dac4ffcae3c0fe065ad047b.r2.dev/media/argos-intro-ko.mp4) · 서울 전투, 1분 6초, 1920×1080. 배경음악 EDLISE 〈Machinery Force〉.

## 첫 화면

개발판은 첫 화면(`/game-map/index.html`)에서 서울이나 경기도 광주시를 고른다. `둘러보기`는 독립 문서(`/game-map/explore.html`)로 일반모드 지도를, `아르고스 투입`은 독립 문서(`/game-map/battle.html`)로 고른 도시의 전투를 연다. 다른 모드를 하려면 `메인화면으로 나가기`를 누르고 첫 화면에서 다시 고른다. 둘러보기의 2D·3D 지도 오른쪽 위와 전투의 멈춤 화면에 이 단추가 있다. 주소와 방문 기록만으로 전투를 시작하지 않는다. [첫 화면과 모드 진입](design/UI-CANON.md#첫-화면의-도시-고르기) · [공용 지도와 두 모드](WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)

<table>
<tr>
<td align="center" width="50%"><a href="https://atlas.sass.studio/"><img src="records/screens-20270101/home-atlas.jpg" alt="Seoul Atlas 첫 화면. 서울시청과 덕수궁 3D 쿼터뷰 위에 둘러보기 단추가 보인다" width="420"></a><br><sub>Seoul Atlas (지도모드 · atlas.sass.studio)</sub></td>
<td align="center" width="50%"><a href="https://breach.sass.studio/"><img src="records/screens-20270101/home-breach.jpg" alt="Seoul Breach 첫 화면. 서울시청과 덕수궁 3D 쿼터뷰 위에 아르고스 투입 단추가 보인다" width="420"></a><br><sub>Seoul Breach (게임모드 · breach.sass.studio)</sub></td>
</tr>
</table>

## ARGOS 전투

탐색에서 본 도로와 건물 사이에서 전차가 자동으로 달리고 조준하고 쏜다. 방향키·WASD나 화면의 조종 원판으로 직접 몰 수 있다. 조작을 멈추면 3초 뒤 자동으로 전환한다.

<a href="https://breach.sass.studio/"><img src="records/screens-20270101/phone-battle.jpg" alt="을지로3가 야간 시가지에서 초중전차 아르고스가 교전하는 최신 전투 화면. 왼쪽 로그, 위쪽 연합 무전, 오른쪽 미니맵과 건카메라" width="860"></a>
<p><sub>을지로3가에서 교전 중인 초중전차 아르고스. 2027년 1월 1일 운영 화면</sub></p>

<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/opening-cinematic.jpg" alt="아르고스 시스템 폭주 7일째를 전하는 CNN 긴급속보 오프닝 시네마틱 화면" width="420"><br><sub>오프닝 시네마틱 (v1.0.73+)</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/operation-map.jpg" alt="서울 13개 출발점과 짧은·중간·긴·직접 짜기 작전 경로를 고르는 작전 지도 화면" width="420"><br><sub>작전 지도 (출발점·경로 선택)</sub></td>
</tr>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/battle-waves.jpg" alt="서울 도심에서 대규모 적 기갑·항공 웨이브와 교전하는 최신 전투 화면" width="420"><br><sub>도심 웨이브 교전</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/battle-tactical.jpg" alt="전술 타격과 무전·스캔 HUD가 활성화된 최신 전투 화면" width="420"><br><sub>전술 타격 및 무전 HUD</sub></td>
</tr>
</table>

- **작전 지도.** 서울의 열세 곳에서 출발 장소를 고르고 4곳·6곳·13곳을 도는 길 가운데 하나를 고른다. 10초 동안 입력이 없으면 을지로3가에서 중간 길로 출발한다. 길 끝의 신림동에 닿으면 을지로3가로 돌아와 다음 회차를 시작한다.
- **적.** 전차·장갑차·헬기·전투기가 8종씩 무리를 지어 온다.
- **파괴.** 포탄에 건물이 무너지고, 추락한 항공기의 잔해가 건물을 부순다. 한강 다리를 뺀 다리와 고가도 부서진다.
- **화면.** 작은 지도와 건카메라, 지금 지나는 법정동, 왼쪽 로그와 위쪽 무전, 전차 위 말풍선이 함께 나온다.
- **언어.** 전투 문구는 한국어·영어·일본어·독일어로 바꿔 본다.

개발판의 일반모드와 게임모드 모두 2D·3D 지도에서 광고를 표시한다. 서울에는 전광판·광고판·버스·트럭·하늘 광고가 나오고, 경기 광주는 트럭과 하늘 광고를 쓴다. [지도 광고](SKY-ADS-CANON.md)

### 조작

첫 화면에서 도시를 고르고 `아르고스 투입`을 누른다. 서울의 새 작전은 출발지와 경로를 고른 뒤 시작한다. 게임은 가로 화면으로 그린다.

| 할 일 | 키보드 | 휴대폰·태블릿 |
| --- | --- | --- |
| 직접 몰기 | 방향키·WASD | 왼쪽 조종 원판 |
| 주포 · 미사일 | Space · Q | 오른쪽 주포·미사일 단추. 누르지 않아도 전차가 스스로 쏜다 |
| 표적 전환 | R | 표적 단추 |
| 전략 타격 | 1 · 2 · 3 · 4 · 5 | 도구 단추를 펼쳐 타격 단추 선택 |
| 명령 메뉴 | Tab | 명령 단추 |
| 기록 | H | 기록 단추 |
| 멈춤 | Esc | 멈춤 단추 |

휴대폰과 태블릿에서는 조종 원판으로 전차를 몰고 회중시계로 지도 시각을 바꾼다.

<img src="records/screens-20261224/phone-ko.jpg" alt="휴대폰 가로 화면의 전투. 조종 원판, 회중시계, 그림으로 된 전투 단추" width="640">

### 전략 타격

적을 격파하고 피해를 주고 장소를 스캔하면 `Breach` 게이지가 찬다. 게이지를 써서 다섯 가지 타격을 직접 부르며, 자동 조종 중에도 저절로 나가지 않는다. [수동 전술 지정 타격](design/BATTLE-CANON.md#수동-전술-지정-타격)

| 키 | 타격 | 게이지 | 하는 일 |
| --- | --- | ---: | --- |
| 1 | 호위전차 투입 | 35% | 무인 호위전차 HT-01 네 대가 내려와 부서질 때까지 함께 싸운다 |
| 2 | 피아식별 반전 | 50% | 45초 동안 적 전투기가 적 지상군을 공격한다 |
| 3 | 순항 미사일 살보 | 25% | 순항 미사일 여덟 발이 적 전차와 장갑차를 골라 나눠 맞힌다 |
| 4 | 신의 지팡이 | 25% | 고른 지면에 백열 기둥이 떨어지고 버섯구름이 선다. 충격파가 닿는 건물이 무너진다 |
| 5 | 정밀공습 | 15% | 고른 지면의 직선 경로를 무인기 AS-03이 기총과 로켓으로 훑는다 |

<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20261224/escort-ko.jpg" alt="전차 둘레에서 함께 싸우는 호위전차 HT-01" width="420"><br><sub>호위전차 투입</sub></td>
<td align="center" width="50%"><img src="records/screens-20261224/rod-ko.jpg" alt="신의 지팡이가 떨어진 자리의 화구와 구름" width="420"><br><sub>신의 지팡이</sub></td>
</tr>
</table>

### 결산 판

서울 작전은 신림동에 닿거나 중단하면 소요 시간, 거리, 격파·파괴·타격 횟수를 보여 준다. `재출격`으로 을지로3가에서 다음 회차를 열고 `무장고 이동`으로 무장고를 연다. `메인화면으로 나가기`로 종료한 전투의 파괴 상태는 둘러보기에서 보이지 않는다.

<img src="records/screens-20261224/debrief-ko.jpg" alt="시간, 거리, 격파 수를 보이는 결산 판" width="860">

### 무장고

작전 지도의 `무장고` 탭과 멈춤 화면의 `무장고` 단추로 연다. 전차를 돌려 보며 부포 다섯 자리에 부포를 끼우고 빼고, 주포·미사일포드와 부포 자리 다섯마다 지상·공중·양용 가운데 교전 규칙을 고른다. 장착과 교전 규칙은 기기에 저장한다.

<img src="records/screens-20270101/armory.jpg" alt="2027년 1월 1일 무장고 화면. 왼쪽에 초중전차 아르고스, 오른쪽에 고정 무장·부포 자리·교전 규칙·보유 부포 목록" width="860">

## 게임 화면

2026년 12월 6일 광주시 코스 시연. 초록색 사진은 시험 카메라의 영상이다. [시연 순서](DEMO-SCRIPT.md)

<table>
<tr>
<td align="center" width="25%"><img src="evidence/demo/02-courses-phone.jpg" alt="코스 고르기" width="200"><br><sub>코스 고르기</sub></td>
<td align="center" width="25%"><img src="evidence/demo/05-mission-phone.jpg" alt="미션과 남은 시간" width="200"><br><sub>미션과 남은 시간</sub></td>
<td align="center" width="25%"><img src="evidence/demo/06-photo-phone.jpg" alt="사진 찍고 제출" width="200"><br><sub>사진 찍고 제출</sub></td>
<td align="center" width="25%"><img src="evidence/demo/10-result-phone.jpg" alt="성공과 점수" width="200"><br><sub>성공과 점수</sub></td>
</tr>
</table>

## 운영 화면

<table>
<tr>
<td align="center" width="50%"><img src="evidence/demo/08-admin-home-desktop.jpg" alt="대시보드: 오늘 할 일과 최근 7일" width="400"><br><sub>대시보드: 오늘 할 일과 최근 7일</sub></td>
<td align="center" width="50%"><img src="evidence/demo/09-review-desktop.jpg" alt="사진 심사: 승인 · 재촬영 · 실패" width="400"><br><sub>사진 심사: 승인 · 재촬영 · 실패</sub></td>
</tr>
</table>

## 서울 지도

공공 자료의 지형·건물·도로·한강과 다리에 나무와 명소 모형을 더한 서울 전역이다. 왼쪽 위 장소 이름을 눌러 명소와 구역을 고른다. 시각을 아침·한낮·노을·밤으로 바꾸거나 타임랩스로 흘리면 해를 따라 하늘빛과 그림자가 움직인다.

<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/map-namsan-day.jpg" alt="낮 시간대 남산과 서울 도심 3D 지도" width="420"><br><sub>서울 도심·남산 (주간)</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/map-seoul-night.jpg" alt="야간 조명과 도시 불빛이 켜진 서울 3D 지도" width="420"><br><sub>서울 3D 야경</sub></td>
</tr>
</table>
<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/map-district.jpg" alt="서울 자치구 정보와 명소가 표시된 3D 지도" width="420"><br><sub>자치구 정보·명소 탐색</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/map-gwangju.jpg" alt="위에서 본 경기도 광주시 경안천 수변 3D 지도" width="420"><br><sub>경기도 광주시 경안천 (2027-01-01)</sub></td>
</tr>
</table>

<a href="https://atlas.sass.studio/"><img src="records/screens-20270101/map-courses.jpg" alt="서울 걷기 코스와 공공 문화 안내가 열리는 Seoul Atlas 3D 지도" width="860"></a>

12월 15일에 N서울타워의 전망대 외벽과 안테나 철골을 고쳤고 12월 16일에 운영 지도에 배포했다.

<a href="https://locationquest.rainmaker8492.workers.dev/game-map/index.html?city=seoul&view=3d&spot=37.5512,126.9882&name=N%EC%84%9C%EC%9A%B8%ED%83%80%EC%9B%8C"><img src="records/screens-20261216/tower.jpg" alt="운영 지도에서 연 N서울타워와 남산 숲" width="860"></a>

<img src="evidence/namsan-tower-1215.webp" alt="N서울타워 전망대 외벽과 안테나 철골. 왼쪽이 수정 전, 오른쪽이 수정 후" width="860">

### 삼각지 일대가 부정확한 이유

이 프로젝트를 포크하거나 클론하거나 참고할 사람들에게 고한다. 서울 지도의 삼각지 일대, 곧 전쟁기념관, 그 앞 국방부, 전쟁기념관 옆 옛 대통령실 청사, 옛 미8군 기지의 묘사는 매우 부정확하다. 해밀턴 호텔을 포함한 이태원도 부정확한데, 이태원 유흥가는 내가 원천자료를 더 찾아야 하는 문제다. 삼각지 일대는 내가 어떻게 할 수 있는 영역이 아니다. 대한민국 법률상 이 구역에서 내가 할 수 있는 일은 아주 적다고 본다.

정권 교체 직전에는 국정원, 국방부, 사복경찰로 사료되는 감시 요원들이 새벽 4시에도 이 구역을 순찰하고 불침번을 섰다. 내가 이태원에서 새벽까지 술을 마시고 아침 버스를 타고 집에 들어간 적이 수십 번이라 이건 확실히 말할 수 있다.

게다가 이곳은 옛 미8군 주둔지다. 지금 사령부는 평택으로 옮겼지만, 해방촌 입구 담벼락과 근처 철조망에는 미군 시설이니 출입을 금한다는 영어 표지가 지금도 붙어 있다.

이곳은 공개 자료로 정확히 그릴 수 없는 구역이라 더 고치지 않는다. 내 능력 밖이다. 양해 바란다.

## 웹 구조

Next.js 16 App Router와 React 19, TypeScript로 화면과 API를 한 앱에 두었다. 지도는 Three.js 0.187과 Vite로 따로 빌드해 같은 주소의 `/game-map/`에 올린다. 지도만 볼 때는 로그인, DB, LLM을 쓰지 않는다.

```mermaid
flowchart LR
  User["참가자 브라우저"] --> Web["Next.js · Cloudflare 워커"]
  Admin["운영자 · /admin"] --> Web
  AI["참가자 AI 앱 · OAuth · MCP"] --> Web
  Web --> DB["PostgreSQL · Neon<br/>코스 · 미션 · 판정 · 원천 판본"]
  Web --> Photo["Cloudflare R2 · 비공개<br/>증빙 사진"]
  Web --> Map["지도 번들과 광주시·서울 조각<br/>정적 파일"]
  Web --> R2["Cloudflare R2<br/>앞 배포의 서울 조각"]
```

| 폴더 | 맡은 일 |
| --- | --- |
| [src/app](src/app/) | 페이지와 API 진입점, 운영 화면 `/admin`, MCP |
| [src/features](src/features/) | 미션 시작, 사진 제출과 심사, 원천 자료, 코스 편집 등 행동별 화면과 서버 처리 |
| [src/entities](src/entities/) | 계정, 프로그램, 퀘스트, 증빙의 상태 규칙과 조회 |
| [src/shared](src/shared/) | DB 연결, 인증 세션, 사진 저장소, 공통 화면 |
| [db/migrations](db/migrations/) | PostgreSQL 스키마 변경 SQL |
| [game-map](game-map/) | 2D·3D 지도와 원천자료 가공 코드 |
| [game-mode](game-mode/) | 전차·무기·적·오디오·조작 엔진 (`/game-mode/` 독립 빌드 및 지도 전투 연동) |

참조 방향은 `app → features → entities → shared`다. 쓰기 요청은 서버에서 출처, 세션, 역할을 확인한 뒤 트랜잭션으로 처리한다. [웹 구조 정본](WEB-ARCHITECTURE-CANON.md) · [인프라 정본](INFRASTRUCTURE-MIGRATION-CANON.md)

## CMS가 움직이는 순서

운영자는 `/admin`에서 공공데이터를 올려 장소를 만들고 코스를 게시한다. 장소 후보를 뽑는 단계에는 LLM을 쓰지 않는다.

### 장소 등록

```mermaid
flowchart LR
  File["공공데이터 파일"] --> Snap["원천 판본"] --> Cand["장소 후보"] --> Review["관리자 검수"] --> Place["공개 장소"]
```

### 코스 게시와 사진 심사

```mermaid
flowchart LR
  Place["공개 장소"] --> Draft["코스 초안"] --> Publish["게시"] --> Photo["사진 접수"] --> Judge["사진 판정"]
```

1. **올리기.** 서버가 파일의 SHA-256, 바이트 수, 자료 기준일을 기록하고 정한 규칙으로 읽는다. 원본 파일은 서버와 DB에 남기지 않는다. 받는 자료는 공원, 교량, 도서관, 박물관, 정류장 등 8종이다.
2. **검수.** 장소 관리자가 원래 행과 두 번째 자료 또는 현장 확인을 보고 후보를 승인하거나 제외한다.
3. **코스.** 편집자가 공개 장소로 초안을 만들고 게시자가 미리보기를 확인해 게시한다.
4. **사진 심사.** 심사자가 승인, 재촬영, 실패를 판정한다. 판정을 바꾸면 사유와 이력이 남는다.

| 역할 | 하는 일 |
| --- | --- |
| 최고관리자 | 운영자 계정과 역할, 회원, 프로그램, 긴급 중지, 변경·접속 기록 |
| 장소 관리자 | 원천 자료, 장소 후보와 제보 검수 |
| 퀘스트 편집자 | 코스 초안 작성 |
| 퀘스트 게시자 | 미리보기, 게시, 새 발급 중지 |
| 사진 심사자 | 사진 판정과 재검사 |

공개 코스와 사진 제출을 확인하려면 전체 게임을 켠 시험 환경을 연다. [전체 게임 설정](PRD.md#서비스-방향) · [파이프라인 정본](SOURCE-PIPELINE-CANON.md) · [운영자 안내서](OPERATOR-GUIDE.md) · [운영 보안 정본](OPERATOR-SECURITY-CANON.md)

## 원천자료 수

받은 원천자료는 **156종**이다. 2026년 12월 16일에 맥에 보관한 원본과 저장소 기록을 대조해 세었다. 같은 자료를 여러 파일로 나눠 받았으면 한 종으로 셌다.

<details>
<summary>받은 곳별 종류 수</summary>

| 받은 곳 | 종류 수 |
| --- | --- |
| 공공데이터포털 | 86 |
| 서울 열린데이터광장 | 63 |
| 브이월드 GIS건물통합정보(경기·서울) | 1 |
| 국토지리정보원 연속수치지형도 | 1 |
| OpenStreetMap | 1 |
| 행정동 경계 | 1 |
| Copernicus 위성 고도 | 1 |
| ESA WorldCover 토지 피복 | 1 |
| Overture Maps 건물·수면 | 1 |
| **합계** | **156** |

</details>

포털의 자료 번호가 다르면 다른 종류로 셌다. 전국 버스정류장과 서울시 정류소처럼 번호가 달라도 내용이 같은 자료가 있다. 국가유산청과 광주시 누리집의 설명 문서 8개, 건물 사진은 이 수에 넣지 않았다. 받아 두고 지도에 쓰지 않은 자료도 들어 있다.

[장소 원천자료 목록](db/places/sources.csv)의 65는 이 가운데 장소를 고르는 데 쓴 자료의 파일 수다. OpenStreetMap 구역별 추출본 35개를 각각 센다. 자료별 제공처, 이용 조건, 판본은 [지형 자료 목록](design/TERRAIN-DATA-CANON.md#원천-자료)과 [서울 수집 기록](records/SEOUL-SOURCES-20261212.md)에 있다.

## 실행

Node.js 22가 필요하다. 지도와 첫 화면은 DB 없이 열린다.

```sh
git clone https://github.com/gelb2/LocationQuest.git
cd LocationQuest
npm ci
npm run dev
```

[로컬 첫 화면](http://127.0.0.1:3000/)에서 도시와 모드를 고른다.

개발용 [치트 검증판](design/BATTLE-CANON.md#치트-검증판)은 `npm run check:cheat`로 실행한다. 별도 사본과 임시 DB에서 탐색, 광주 전투, 서울 아르고스, 유닛 32종, 지도, 퀘스트와 사진 접수를 검사한다. 실행 기록과 화면은 `.local-data/validation/`에 남는다. [광주와 서울을 실행한 결과](records/CHEAT-20261221.md)

자동 테스트(4,856개)는 `npm test`로, 문서·링크·글쓰기 검사는 `npm run check:docs`로, 모듈 경계 검사는 `npm run check:fsd`로 실행한다.

코스, 로그인과 운영 화면에는 PostgreSQL이 필요하다. [환경 구성](INFRASTRUCTURE-MIGRATION-CANON.md#1-환경별-구성과-검증-범위) · [지도 제작 명령](game-map/README.md)

## 남산 검사 결과

2026년 12월 16일 남산 건물 5,103건을 검사했다. 5건 통과, 5,098건 실패였다. 프로젝트 책임자는 같은 날 이 지도를 운영에 배포하기로 결정했고, 운영 주소에 올렸다.

남산 장소 후보 523곳을 지도 자료에 등록했지만, 개별 건물의 모양과 높이, 실제 사진까지 대조하는 작업은 남아 있다. [건물별 검사 결과와 미완성 범위](records/PROJECT-20261216.md#남산에서-확인한-한계)

## 문서

[서울 지도 762조각을 ‘완료’라고 보고한 근거](research/SEOUL-AI-REPORTS-20261222.md) · 제작 기록 재검사와 AI 평가 연구 7건

| 하려는 일 | 읽을 문서 |
| --- | --- |
| 지도 제작, 퀘스트, 심사 구현 보기 | [기술 구현 기록](records/PROJECT-20261216.md) |
| 요구와 범위 확인 | [PRD](PRD.md) |
| 규칙을 정한 정본 찾기 | [문서 관계도](CANONICAL.md) |
| 고장의 원인과 고친 방법 찾기 | [트러블슈팅](TROUBLESHOOTING.md) |
| 홍대입구 다음 대흥동 경로와 원고 복구 | [경위서](records/INCIDENT-DAEHEUNG-20261227.md) |
| 에이전트가 하지 않은 업무지시와 거부한 곳 찾기 | [업무지시 거부](업무지시-거부.md) |
| 게임 개발 중 Codex CLI 계정 비활성화(「폭력 행위」 통보) 경위 보기 | [Codex 계정 비활성화 기록](records/CODEX-DEACTIVATION-20270101.md) |
| 운영 화면 사용 | [운영자 안내서](OPERATOR-GUIDE.md) |
| AI 앱에서 개인 코스 만들기 | [참가자 AI 연결](AI-CONNECT-GUIDE.md) |
| 원천자료의 제공처와 판본 | [지형 자료 목록](design/TERRAIN-DATA-CANON.md#원천-자료) · [서울 수집 기록](records/SEOUL-SOURCES-20261212.md) |
| 조사와 시험 기록 | [안내와 기록 문서](CANONICAL.md#안내와-기록-문서) · [후속 실행 기록](AUDIT-FOLLOWUP.md) |
| 초기 요구와 시험 근거 | [SaaS 인계 자료](sass/README.md) |
| 저장소에 기여하기 | [작업 진입](AGENTS.md) · [브랜치 관리](BRANCH-MANAGEMENT.md) · [문서 변경 확인](verification/README.md#문서-변경-확인) |
| 다른 저장소에서 가져온 비교용 사본 | [자료 색인](SOURCE-INDEX.md) |

<details>
<summary>저장소 시작 기록</summary>

2026-12-02 조사 시작 시 작업 파일은 0개였으며 `.git`만 있었다. 기존 초기 커밋은 `e16796aa`, 브랜치는 develop이었다. 자료 작업은 브랜치 `research/feasibility-inventory-20261202`에서 진행했다. 기존 GameDev 프로젝트와 연구 자료에서 지도 제작 근거를 비교했고, 2026-12-02에 받은 스크린샷과 영상으로 현실 장소 미션의 제작 방식을 검토했다. [제공 화면 검토](records/FIELD-QUEST-REVIEW-20261202.md)

</details>

## 개발 현황

v1.0.73에 오프닝, 음악 플레이어, 작전 무전과 말풍선, 전략 타격 단추를 넣었다. 이후 개발 브랜치에서는 홈·둘러보기·전투를 독립 문서(`index.html`·`explore.html`·`battle.html`)로 나누고, 지도·전투 코드를 10개 모듈 경계(위반 0건)로 분리했으며 iOS 앱 메모리·복구 수정을 반영했다. [v1.0.73](https://github.com/gelb2/LocationQuest/releases/tag/v1.0.73) · [진입 문서 분리](https://github.com/gelb2/LocationQuest/pull/1121) · [10개 모듈 분리 완료](https://github.com/gelb2/LocationQuest/pull/1125) · [10개 모듈 경계 기록](records/TEN-MODULE-ARCHITECTURE-20261231.md)

2026년 12월 28일 기록에서 아이폰 에어 앱의 120초 전투는 평균 26.2fps, 가장 느린 시점 18.3fps였다. 휴대폰·태블릿의 하한은 40fps, 맥·윈도우는 60fps다. [프레임 측정 기록](records/FRAME-HANDOVER-20261228.md) · [기기별 통과 조건](design/RENDERING-STRATEGY-CANON.md#프레임-절대-방어선)

## 이 프로젝트를 만든 이유

강남의 한 사업가 모임에서 시작됐다. 누군가 다가와서 "개발자님 이거저거 많이 하셨네요, 뭐 좀 만들어 줄 수 있나요?"라고 물었다. 상대가 챗GPT로 깔짝거리고 있길래, 차라리 제대로 된 3D 포켓몬고 같은 걸로 경기도 광주시부터 깎아 줬다.

국내 견적에 맞춰 1,000만 원을 제시했더니 돌아온 답은 이랬다.

- "100만 원 안짝일 줄 알았어요."
- "100~300만 원 생각해요."
- 나: "그럼 300만 원에 소스코드 다 드릴 테니 백엔드부터는 알아서 하세요."
- "사실 자본이 없는 상태에서 해달라고 한 거라..."

그래서 "그럼 내가 혼자 만들어서 내가 쓸 테니 가세요" 하고 끝냈다. 상대가 가면서 마지막으로 남긴 한마디가 이것이다.

> "그래도 이런 거 만드는 거 다 경험이 될 거예요."

그 말에 열받아서 경기도 광주시에서 멈추지 않고 **서울시 전체를 통째로 3D로 박아버렸다.**

도시를 올려 놓고 보니 문득 그런 생각이 들었다. 도시만 만들어서 뭔 의미가 있지? 다 때려부수자. 내가 써 둔 단편소설 《사슴악마 — 이름 없는 괴물》 모티브를 얹어, 그 서울 3D 지도 위로 전차를 굴려 건물이랑 다리를 죄다 때려부수는 게임모드를 넣었다.

그 뒤로 죽어라고 디버깅하고 토큰을 태워 지금의 LocationQuest(실측 서울·경기도 광주시 3D 관광지도, 도심 파괴 전차 전투, 4,856개 자동 테스트)까지 왔다.

내가 사실 강남에서 놀아본 게 열 번도 안 되는데, 굳이 강남을 게임모드에 넣은 이유? 그 클라이언트를 강남 사업가 모임에서 만났거든.

## 개발자의 변

> 자유롭게 서울 전역을 둘러보거나, 다 부숴보는 프로젝트입니다. 1인 개발로 PoC 수준은 넘었고, 지금은 디버깅과 최적화를 진행하고 있습니다.

CRUD든, MSA든, 클린 아키텍처든, 헥사고날 아키텍처든—웹·iOS·Android·서버까지 한 번에 딸깍이면 끝난다는 시대다. 요즘 개발을 한다는 건 미국에서 얼굴에 문신을, 일본에서 등짝에 이레즈미를 새기는 것과 다를 바 없다는 말을 어디서 들었다. 그래서 차라리 웹에서 제일 빡세다는 3D로 가보기로 했다. 모바일 브라우저 메모리가 터져나가는 한계선까지, 대체 뭘 어디까지 손봐야 돌아가는지 끝장을 보고 싶었다. 이 프로젝트에는 도시 전체를 브라우저에 올려보고 싶다는 욕심, 처음부터 끝까지 직접 구상한 게임을 완성해 보고 싶다는 고집, 그리고 웹에서 가장 어렵다는 영역을 끝까지 밀어붙여 보겠다는 발악이 녹아 있다.

## 판단은 레딧에 맡긴다

나는 내 프로젝트가 어느 수준인지 잘 모르겠다. 10분이면 GTA6와 뉴욕시 전체를 60프레임 방어가 가능한 웹게임, 디오라마 페이지로 뽑아낼 수 있다고 하는 게 지금 시대니까. 그래서 난 판단을 하지 않겠다. 이 레포지토리를 공개로 풀고, 레딧에 공개했다. [이 레딧](<https://www.reddit.com/r/threejs/s/b5tFcuCAKw>)을 보고 판단을 맡기겠다.

<details open>
<summary>레딧 댓글 (2026년 12월 16일)</summary>

<img src="records/reddit-20261216/who-bit-the-soap.jpg" alt="who_bit_the_soap: 실패작이라기엔 강과 건물 밀도가 멋지다는 댓글과 답글" width="520">

> **who_bit_the_soap:** 실패작이라는데 강이랑 빽빽한 건물이 아주 멋지네요. 하드에서 썩히지 않고 공개한 건 고마운 일이에요. 푹 쉬시길 바랍니다.
>
> **Gelb8492 (작성자):** 고맙습니다, 큰 힘이 되네요. 쓸 만한 게 있으면 마음껏 가져가세요. 이제 좀 쉬려고요.

<img src="records/reddit-20261216/lazd-failure.jpg" alt="lazd: 왜 실패했는지, 고가도로와 다리 때문인지 묻는 댓글과 답글" width="520">

> **lazd:** 왜 실패한 거예요? 고가도로나 육교, 다리 처리가 더럽게 어려워서 그런 건가요?
>
> **Gelb8492 (작성자):** 다리도 골치였지만 그것 때문에 접은 건 아니에요. 어려웠던 건 많은 건물을 정확하게 만드는 일이었어요. 건물마다 모양, 높이, 입구를 실제와 맞춰야 했거든요. 남산 일대만 해도 5,103동 중 5동만 전체 검사를 통과했어요. 혼자 하기엔 너무 많았습니다.

<img src="records/reddit-20261216/lazd-data.jpg" alt="lazd: 데이터 출처와 전 세계 확장 가능성을 묻는 댓글" width="520">

> **lazd:** 데이터는 전부 어디서 가져왔어요? 전 세계로 넓힐 수 있는 구조였나요? 저도 미국 전체로 비슷한 걸 만들고 있는데, 분명 같은 문제를 많이 겪었을 거예요. 제 다음 숙제 하나가 미국에서 나오는 품질 그대로 전 세계로 넓히는 거예요. 손으로 만든 게 아니라 데이터로 만든 거라면, 만드신 거 정말 멋지네요!

<img src="records/reddit-20261216/invalidusername.jpg" alt="_invalidusername: 건물 95%는 자동 생성하고 특이한 건물만 따로 만든다는 댓글" width="520">

> **_invalidusername:** 저도 제가 사는 도시로 비슷한 걸 하고 있어요. 모든 건물을 완벽하게 맞추려고 하지는 않고, 이렇게 해요.<br><br>- 대부분의 건물은 자동으로 생성해요. 우리 도시 아파트는 일정한 스타일이 있어요. 95% 정도는 가진 정보(모양, 층수, 일부는 색)로 자동 생성해요.<br>- 특이한 건물은 OSM 건물 윤곽과 참고 사진으로 전용 모델을 만들어요. 두 단계예요. 먼저 LOD 시스템에서 쓰는 단순한 버전을 만들어요. 그다음 Claude가 제 제작 코드와 참고 사진으로 세밀한 버전을 만들어요. 제작 코드는 건물끼리 많은 부품을 같이 써서, 비슷한 문을 백 번씩 만들지 않아요.<br><br>시간은 걸리지만 4개월쯤 걸려서 5km × 5km 구역을 약 300개의 전용 모델로 꽤 정확하게 만들었어요.<br><br>계속하세요!

<img src="records/reddit-20261216/invalidusername-editor.jpg" alt="_invalidusername: 편집기와 자동 생성 부분을 먼저 만들라는 댓글과 앞선 답글" width="520">

> **Gelb8492 (작성자):** 95 대 5로 나누는 게 아마 더 현명한 방법 같네요. 저는 건물을 하나하나 실제와 대조하다가 거기에 파묻혔어요. 저는 2주 했는데, 5km × 5km에 전용 모델 300개로 4개월이라니 감이 오네요.
>
> **_invalidusername:** 100% 정확할 필요가 없으면 자동 생성 쪽에 집중하는 걸 추천해요. 건물을 하나씩 만들면 Claude가 도와줘도 몇 년은 걸려요.<br><br>저는 처음 몇 달을 편집기와 자동 생성 부분을 만드는 데 썼어요. 그래서 이제는 자동 생성한 특정 건물을 더 정확하게 하고 싶으면 편집기에서 설정만 조절해도 꽤 비슷하게 나와요. 외벽 종류(50개쯤), 장식, 창문과 문 스타일, 지붕 종류 같은 게 들어 있어요.

<img src="records/reddit-20261216/johannesbonn.jpg" alt="JohannesBonn: 독일 본을 운전 게임으로 만든 경험과 건물별 검증 대신 스타일을 정하라는 조언" width="520">

> **JohannesBonn:** 저희도 독일 본으로 비슷한 걸 만들고 있어요. 게임이나 스크린샷을 보세요.<br><br>OSM과 주 정부 공공데이터로 만든 오픈월드 운전 게임이에요. 건물이 약 6만 2천 동이고, 높이와 지붕 모양은 공식 3D 건물 모델에서 가져온 실제 값이에요. 트램과 버스가 노선대로 다니고, 라인강의 배, 경찰 추격전, 헬리콥터, 날씨, 낮과 밤이 있어요. 휴대폰에서도 돌아가도록 그래픽 파이프라인을 따로 뒀고요.<br><br>저희도 처음엔 사실적으로 만들려다 포기했어요. 데이터는 건물 윤곽, 높이, 지붕은 주지만 외벽이 실제로 어떻게 생겼는지는 절대 알려 주지 않아요. 건물을 하나씩 사진과 대조하는 건 규모가 커지면 감당이 안 돼요. 저희 같은 작은 프로젝트가 전부 실사처럼 만드는 건 불가능해요.<br><br>통했던 건 스타일을 하나 정해서 밀고 나간 거예요. 저희는 1986년의 본을 그 시절 콘솔 게임처럼, 신스웨이브풍 조명으로 만들었어요. 스타일이 있으면 아무도 모든 외벽이 똑같기를 기대하지 않고, 데이터의 빈틈도 문제가 안 돼요. 사람들이 실제로 알아보는 것(길 배치, 건물 높이, 지붕, 강, 명소)은 지키고, 나머지는 자동 생성하고, 유명한 건물만 손으로 만들어요. 위의 95% 자동 생성 댓글과 거의 같은 얘기예요.<br><br>어떤 렌더링 기술보다 중요했던 게 두 가지 더 있어요. 플레이어가 도시에서 할 일을 일찍 만들어 줄 것, 처음부터 실제 휴대폰으로 시험할 것.<br><br>타일 스트리밍과 강물 반사는 정말 좋아요. 다시 하신다면 저라면 지도는 살리고, 건물별 검증은 버리고, 실사를 약속하지 않는 스타일을 입히겠어요. 프로젝트에 행운을 빌어요. 저희 것도 이렇게 제약을 뒀는데 아직 만드는 중이에요.

</details>

댓글의 제안을 코드와 대조했다. [기술검토](records/REDDIT-REVIEW-20261216.md)

## 레딧에서 받은 PR

레딧에 공개한 다음 날, fifteenmania(Magpie Labs)가 이 저장소의 서울 지도로 [LQM 뷰어](https://lqm.magpielabs.co.kr/)를 만들어 [GitLab](https://gitlab.com/magpielabs-group/lqm-viewer)에 공개했다. 커밋 기록까지 옮긴 사본은 [gelb2/lqm-viewer](https://github.com/gelb2/lqm-viewer)에 있다. [기록과 분석 계획](records/LQM-VIEWER-20261218.md) · [최적화 분석](records/LQM-ANALYSIS-20261219.md) · [게임 모드 계획](records/GAME-MODE-PLAN-20261219.md)

해당 깃랩 오너에게 감사드린다. 내가 내년에도 살아있으면 고도화 꼭 하겠다.

연락처 · [sass.studio](https://sass.studio) · [contact@sass.studio](mailto:contact@sass.studio) · [+82-10-6211-3163](tel:+82-10-6211-3163)

## 라이선스

이 저장소는 **① 소스코드·기술 문서**, **② 순수 창작물(대본·시나리오·스토리·창작 미디어)**, **③ 외부 원천자료·라이브러리**를 세 갈래로 나누어 관리한다.

- **소스코드와 기술 문서**: [Apache License 2.0](LICENSE). 가져다 쓰고, 고치고, 팔아도 된다. 다시 배포할 때는 [NOTICE](NOTICE)에 적힌 출처(gelb2, 이 저장소 주소)와 라이선스 전문을 함께 싣고, 고친 파일에는 고쳤다고 적는다.
- **순수 창작물(대본·시나리오·스토리라인·오프닝 미디어·자체 OST·앱 아이콘·스토어 문구)**: [LICENSE-CONTENT](LICENSE-CONTENT) (**All Rights Reserved**, Apache 2.0 제외). 제작자(S∆SS Studio)의 사전 서면 허가 없이 복제·재배포·2차 창작·상업적 이용을 금지한다.
- **외부 원천자료·글꼴·라이브러리**: 아래 각 원천 조건을 따른다.

| 대상 | 조건 |
| --- | --- |
| 순수 창작 대본·시나리오·스토리·무전·뉴스 티커 (`game-map/src/battle/argos/original/`, `zero-day*.json`, `game-map/src/battle/copy/`, `player-copy.js`, `unit-copy.js`) | [LICENSE-CONTENT](LICENSE-CONTENT) (All Rights Reserved, Apache 2.0 제외) |
| 오프닝 대본·음성·이미지·자체 OST·앱 아이콘·스토어 문구 (`game-map/src/battle/opening/copy.js`, `opening/audio/`, `opening/images/`, `game-mode/public/audio/ost/`, `ios/native/Assets.xcassets/`, `ios/store/`) | [LICENSE-CONTENT](LICENSE-CONTENT) (All Rights Reserved, Apache 2.0 제외) |
| 공공데이터와 그 자료로 만든 지도 파일 | 자료마다 다르다. [지형 자료 목록](design/TERRAIN-DATA-CANON.md#원천-자료) · [장소 원천자료](db/places/sources.csv) |
| OpenStreetMap에서 온 자료 | ODbL 1.0 |
| 글꼴 | [SIL Open Font License](src/app/fonts/OFL.txt) |
| 3D 지도의 타임랩스 | [fifteenmania(Magpie Labs)의 lqm-viewer](https://lqm.magpielabs.co.kr/)를 본떴다. [MIT 전문](game-map/src/mapped/timeline.js) |
| three.js 스킬 문서 | [원저작자의 MIT](.agents/skills/LICENSE.threejs-skills) |
| `references/`의 다른 저장소 사본 | [각 저장소의 조건](SOURCE-INDEX.md) |
