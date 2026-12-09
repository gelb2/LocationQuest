# 숫자 원장

[기록](../../CANONICAL.md#문서-등급) · 2026-12-09 · [LocationQuest PRD](../../PRD.md) · [기술 브리핑 한 장 요약](summary.md)

기준 커밋은 develop `9f5c65e8`(2026-12-09 13:39:15 KST)입니다. 브리핑의 모든 장은 이 표의 값과 기준을 씁니다. 기준이 다른 값은 줄을 나누고 "관계" 줄에 차이를 적었습니다. "오늘 셈"은 2026-12-09 이 맥미니에서 기준 커밋의 파일과 `game-map/.terrain-cache/`·`.local-data/`의 원천 파일을 직접 읽어 센 값입니다. 장 이름은 파일 이름으로 적었습니다(sources = 1장, crossval = 1-2장, graphics = 2장, buildings = 2-2장, circuits = 2-3장, agents = 3장, product = 4장, models = 별첨, prereq = 0장, req = 0-2장, index = 표지).

## 1. 저장소와 작업

| 대상 | 값 | 단위 | 기준(무엇을·어떻게 셌나) | 시점 | 근거 | 쓰는 장 |
| --- | --- | --- | --- | --- | --- | --- |
| 커밋, 병합 포함 | 911 | 개 | `git rev-list --count --since='2026-12-02 00:00 +0900' --until='2026-12-09 00:00 +0900' 9f5c65e8` | 12-02~12-08 | 오늘 셈 | index, product, models, agents |
| 커밋, 병합 제외 | 429 | 개 | 위 명령에 `--no-merges` | 12-02~12-08 | 오늘 셈 | product, models |
| 병합 커밋 | 482 | 개 | 911 − 429 | 12-02~12-08 | 계산 | — |
| 병합 제외 중 Claude 꼬리말 있음 | 351 | 개 | 본문에 `Co-Authored-By: Claude` | 12-02~12-08 | 오늘 셈 | models |
| 병합 제외 중 꼬리말 없음 | 78 | 개 | 429 − 351 = Codex(gpt-6.2-sol) 77개(12-02 20:35~12-04 12:42) + 12-07 06:01 저장 공간 정리 1개(`a097694e`) | 12-02~12-08 | 오늘 셈 · models.md:23 | models, product, agents |
| Claude 꼬리말 있는 커밋, 전체 이력 | 368 | 개 | 기준 커밋까지 전체 913개 가운데 꼬리말 있는 것 = 병합 제외 352 + 병합 16 | ~12-09 13:39 | 오늘 셈 | models |
| 관계 | 368 − 351 = 17 | 개 | 12-02~12-08 병합 제외 351 + 같은 기간 병합 16 = 367. 12-09 커밋 `d77cf122` 1개를 더해 368 | — | 계산 | — |
| GitHub PR 병합 | 278 | 건 | 제목이 `Merge pull request`인 병합 커밋(12-02 이후). 접두어 feat 262·docs 10·chore 4·perf 1·fix 1 | ~12-09 | 오늘 셈 | agents |
| 관계 | 278 = 34 + 220 + 24 | 건 | Claude 단독 세션 PR 34(12-04 12:43~12-05 01:23), 담당 PR 220(server 69·product 75·graphics 46·cms 27·cms2 3), 나머지 24는 나눠 센 기록 없음 | — | agents.md:18,149-152 · 계산 | agents |
| 병렬 작업 시작 | 12-05 01:24:37 | 시각 | 업무별 에이전트와 병렬 작업 도구를 넣은 커밋 `7e2057f1`의 커밋 시각 | 12-05 | git log | agents(01:20으로 적음), product |
| 12-07 위생 작업 | 06:19:45~06:46:07 | 시각 | 제목에 `위생`이 든 커밋의 첫 시각(`b06e0893`)과 끝 시각(`5a56f238`). 마지막 병합은 06:54:56(`c0328249`) | 12-07 | git log | agents(06:13~06:56), product(06:19~06:53) |
| 관계 | 06:13~06:56 | 시각 | agents.md에 적힌 값. 저장소에서 이 시각의 근거는 기록 없음 | — | agents.md:133 | agents |
| 제품 코드 줄 | 약 48,100 (3D 10,660) | 줄 | 표지 값. 셈 기준(폴더·제외 파일) 기록 없음 | — | index.html:72 | index |
| 제품 코드 줄(이번 셈) | 41,308 | 줄 | `src/` 24,246 + `game-map/src/` 17,062. 시험 파일과 생성 파일(첫머리 `Written by`) 제외, 빈 줄 포함 | 기준 커밋 | 오늘 셈 | — |
| 3D 코드 줄(이번 셈) | 11,078 | 줄 | `game-map/src/world-real/`, 시험 파일 제외 | 기준 커밋 | 오늘 셈 | — |
| 관계 | 48,100 ↔ 41,308 | 줄 | 표지 값의 기준을 찾지 못함. 표지는 기준을 적거나 이번 셈으로 바꿈 · 조정자 | — | — | index |
| 화면 | 49 | 개 | `src/app` 아래 `page.tsx` | 기준 커밋 | 오늘 셈 | index |
| API | 92 | 개 | `src/app` 아래 `route.ts` | 기준 커밋 | 오늘 셈 | index |
| DB 표 | 73 | 개 | `db/migrations`의 `CREATE TABLE` 표 이름(중복 제거) | 기준 커밋 | 오늘 셈 | index |
| 운영 공개 → 정지 | 12-06 공개, 12-07 08:5x 정지 | 날짜 | 로그인 없이 운영 주소 공개(12-06), Vercel 프로젝트 일시 정지(12-07) | — | product.md:44,107 · records/PAUSE-TODO-PLAN-20261207.md:9 | index(“12-07 운영”으로 적음), product |

## 2. 원천

| 대상 | 값 | 단위 | 기준 | 시점 | 근거 | 쓰는 장 |
| --- | --- | --- | --- | --- | --- | --- |
| 원천 보관 폴더 | 5.5 | GB | `game-map/.terrain-cache/` 전체(`du -sh`). 건물 4.6GB, 공공데이터 817MB | 오늘 | 오늘 셈 | sources |
| 장소·코스용 원천 | 65 | 파일 | `db/places/sources.csv` 행. 근거 대조가 해시 65개 모두 같음 | 오늘 | 오늘 셈 · `db/places/check_places.py` | sources, crossval |
| 광주시 공간정보 | 38 | 파일 | `public-data/city/`의 번호 파일(`.bin`). 거리 시설 23종과 받았지만 안 쓰는 15종 | 오늘 | 오늘 셈 · design/TERRAIN-DATA-CANON.md | sources |
| 라이선스 화면 지도 자료 | 9 | 항목 | `src/app/licenses/page.tsx`의 `data` 배열 | 기준 커밋 | src/app/licenses/page.tsx:9-19 | sources |
| 관계 | 65 · 38 · 9 · 7 | — | 셈 단위가 다름: 파일(65·38), 화면 항목(9), 흐름도에 그린 원천 묶음(7) | — | — | sources, index 흐름도 |
| 경기도 건물(AL_D010) | 2,298,190 | 채 | 세 SHP의 `.dbf` 행 수 1,000,000 + 1,000,000 + 298,190 | 2026-11-09 판 | 오늘 셈 | sources, buildings |
| 넓힌 추출본 | 245,412 | 채 | 위 파일을 경도 127.11~127.49°, 위도 37.26~37.53°로 추림 | 같은 판 | 오늘 셈 · `ed20476def12` | index, sources, buildings, graphics |
| 장소용 추출본 | 199,682 | 채 | 경도 127.12~127.48°, 위도 37.29~37.53° | 같은 판 | 오늘 셈 · `4facc6827a9c` | sources |
| 이전 추출본 | 81,896 | 채 | 경도 127.145~127.362°, 위도 37.335~37.495° | 같은 판 | 오늘 셈 · `1becb4b8189f` | sources |
| 광주시 건물 | 58,364 | 채 | 넓힌 추출본 가운데 필지 번호가 41610으로 시작 | 같은 판 | 오늘 셈 | index, sources, buildings |
| 타일 건물 | 67,307 | 채 | 556타일 건물 레이어 파일(`structures-*.json`)의 건물 수 = GIS 65,406 + OSM 1,901 | 기준 커밋 | 오늘 셈 | sources, buildings, circuits, graphics |
| 관계 | 65,406 − 58,364 = 7,042 | 채 | 타일은 시 경계에 닿은 960m 칸 전체라 시 밖 건물을 담음. 시 밖 건물 수를 따로 센 기록 없음 | — | 계산 | buildings |
| 타일 건물 높이 출처 | 37,153 · 13,040 · 15,213 | 채 | GIS 65,406채의 `heightQuality`: 대장 높이 56.8% · 대장 층수 19.9% · 추정 23.3% | 기준 커밋 | 오늘 셈 | crossval, buildings, circuits |
| 타일 OSM 건물 높이 출처 | 504 · 23 · 1,374 | 채 | OSM 1,901채: OSM 높이 · OSM 층수 · 추정 | 기준 커밋 | 오늘 셈 | crossval, circuits |
| 첫 지도 건물 | 551 중 542 추정 | 채 | 12-03 경안천 한 장면, OSM·Overture 외곽 | 12-03~04 | evidence/verification.md:220 | buildings(한 곳), graphics |
| 상가 | 16,662 | 행 | 상가정보 2026-09-30 판 경기 CSV에서 시군구명 광주시 | 2026-09-30 | 오늘 셈 · `616f4bf61f1b` | index, sources, circuits |
| 상가 1층 | 4,570 | 곳 | 광주시 행 가운데 1층 | 2026-09-30 | records/SEOUL-DIAG-SOURCES-20261207.md:56 | sources |
| 전국 정류장 | 227,102 | 줄 | 2026-11-09 판 CSV 데이터 줄(머리 행 제외) | 2026-11-09 | 오늘 셈 | sources |
| 광주시 정류장 줄 | 1,373 | 줄 | `도시명`이 `경기도 광주시` | 2026-11-09 | 오늘 셈 | sources, crossval |
| 광주시 측량 정류장 | 1,117 | 점 | 15120724 도형 수 | 2025-11-24 | 오늘 셈 | sources, crossval |
| `전남광주통합특별시` 줄 | 23,207 | 줄 | 같은 전국 파일 | 2026-11-09 | 오늘 셈 | sources |
| OSM 지형 타일(terrain tile) 추출본 | 556 | 파일 | `.local-data/sources/graphics-raw/osm/*.osm.gz` 31MB | — | 오늘 셈 | sources, graphics |
| OSM 추출본 받은 때 | 319 · 237 | 파일 | 파일 수정 시각: 12-05 22:04~22:20 319개, 12-06 02:58~03:10 237개 | — | 오늘 셈 | sources, graphics |
| OSM 237개 지워짐 | 12-06 02:57 전 | 시각 | 보관 도구가 지운 시각은 기록 없음. 12-06 02:49 다시 시작한 빌드가 456초 뒤 `8_20.osm.gz`가 없어 멈춤 → 02:58부터 다시 받음 | 12-06 | evidence/verification.md:590 · .local-data/docs/interview/2026-12-06-macmini-crash/INTERVIEW.md:58 | sources, graphics(“같은 날 12-05”로 적음) |
| OSM 타일 요청 | 793 이상 | 번 | 556 + 다시 받은 237 | — | 계산 | sources |
| OSM 구역 추출본 | 18 | 파일 | `public-data/world2/osm/`의 구역 파일(행정 경계 13개 제외). 장소 이름·도형 확인용 | 12-03, 12-05 | 오늘 셈 | sources |

## 3. 장소·코스·미션

| 대상 | 값 | 단위 | 기준 | 시점 | 근거 | 쓰는 장 |
| --- | --- | --- | --- | --- | --- | --- |
| 코스 | 30 | 개 | `db/places/*.json` 코스 파일 | 기준 커밋 | 오늘 셈 | 전 장 |
| 장소 = 미션 = 촬영 지점 | 232 | 곳·개 | 코스 파일의 장소. 장소 1곳에 입구 표지 미션 1개, 촬영 지점 1개 | 기준 커밋 | 오늘 셈 | 전 장 |
| 장소 원본 종류 | 89 · 62 · 32 · 24 · 24 · 1 | 곳 | 정류장 · 건물 · 다리 · 공원 · OSM(way 20, node 3, relation 1) · 국가유산 | 기준 커밋 | 오늘 셈 | sources, circuits |
| 정류장 아닌 장소 | 143 | 곳 | 232 − 89 | 기준 커밋 | 계산 | crossval |
| 사람이 고른 장소 행 | 128 | 행 | `db/places/landmarks.csv` = 공원 24 + 다리 32 + 건물 62 + OSM 9 + 국가유산 1 | 기준 커밋 | 오늘 셈 | crossval, sources |
| 관계 | 143 = 128 + 15 | 곳 | 경안천 한 바퀴 8곳·남한산성 성문 걷기 7곳은 코스 파일에 손으로 적어 장소 목록 행이 없음. 15곳 모두 OSM이라 OSM 24 = 장소 목록 9 + 15 | — | db/places/README.md 근거 추적 결과 | crossval |
| 정류장 8m 대조, 운영 화면 기준 | 603 / 1,145 | 곳 | 번호 있음·뺄 시설 아님·좌표 상자 안 후보 가운데 측량 점 8m 안 | 2026-11-09 판 | 오늘 셈 | crossval, product |
| 정류장 8m 대조, 코스 생성 기준 | 621 / 1,184 | 줄 | 번호 있음·뺄 시설 아님(좌표 상자 검사 없음) 가운데 8m 안. 지금 코스는 이 기준으로 만듦 | 2026-11-09 판 | 오늘 셈 · `db/places/build_walks.py` `confirmed` | crossval, sources, product |
| 관계 | 621 − 603 = 18 | 줄 | 상자 밖 39줄(위도 37.29 남쪽 33, 37.53 북쪽 6, 모두 경기도 광주시) 가운데 8m 안 18줄 | — | 오늘 셈 | crossval |
| 코스에 넣은 정류장 | 89 / 621 | 곳 | 코스 생성이 621곳 가운데 고른 정류장 | 기준 커밋 | 오늘 셈 | crossval |
| 12-06 운영 DB 등록 정류장 | 49 | 곳 | 17개 코스 132곳의 정류장. 같은 49곳의 표지 번호 특징이 `위치 일치` 49건 | 12-06 | SOURCE-PIPELINE-CANON.md:192 · db/places/README.md | sources, crossval |
| 관계 | 89 − 49 = 40 | 곳 | 12-07 새 코스 13개가 더한 정류장. 이 40곳의 특징이 운영 DB에 들어갔는지 조회 기록 없음 | — | 계산 | sources |
| 운영 DB 특징 확인 상태 | 위치 일치 49 · 두 자료 일치 20 · 현장 확인 0 | 건 | 조정자의 운영 DB 조회 | 12-06 | SOURCE-PIPELINE-CANON.md:192 | sources, crossval |
| 미션 문구 종류 | 143 · 89 | 개 | 입구 이름이 `…보이게`로 끝나는 표지 미션 143(`<장소> <찍을 것> 찍으세요.`), 정류장 표지 미션 89(`<장소> <번호>번 승차장의 표지판 전체를 찍으세요.`). 둘 다 입구 표지 미션 | 기준 커밋 | 오늘 셈 · `db/places/backfill_courses.mjs` | sources, crossval |
| 장소 이야기 | 82 확인 · 150 없음 | 줄·곳 | 근거 대조 결과 | 오늘 | 오늘 셈 | sources, crossval |
| 촬영 지점 수, 시점별 | 96 → 93 → 132 → 232 | 곳 | 12-05 오전 12코스 96(정류장 84) → 12-05 다시 짠 12코스 93(정류장 40) → 12-05 17코스 132(정류장 49) → 12-07 30코스 232(정류장 89) | 시점별 | AUDIT-FOLLOWUP.md 정류장 대신 서로 다른 곳 · 커밋 `8fc26042` | sources, graphics, buildings, circuits |
| 3D 촬영 지점 목록 | 232 | 곳 | `game-map/src/mapped/shots.json`. 12-07 백필 직후 132에 머물렀다가 `d89b7421`에서 232 | 기준 커밋 | 오늘 셈 | graphics, circuits |
| 장소 그림 | 247 | 장 | `public/places/*.webp` = 원본 번호 그림 232 + 경안천 둘레 측량 정류장 이름 그림 14(`stop-<번호>`) + 기본 그림 1(`gyeongan`) | 기준 커밋 | 오늘 셈 | graphics, buildings, circuits |
| 코스 지도 그림 | 336 | 파일 | `public/maps/` 335 WebP + 폴더 1, 5,351,458바이트 | 기준 커밋 | 오늘 셈 | sources, circuits(“7.8MB”로 적음) |
| 코스 지도 그림, 12-05 | 167 | 장 | 시 지도 1 + 코스 지도 17 + 작은 그림 17 + 촬영 지점 지도 132 | 12-05 | db/places/README.md 다시 만들기 확인 | sources |
| 공유 그림 | 30 | 장 | `public/share/` | 기준 커밋 | 오늘 셈 | sources |
| 구역(2D·장소 표시용) | 11 → 16 → 29 | 곳 | 12-05 05:55 11곳 → 12-05 퇴촌·남종·도척·탄벌·쌍령 더해 16곳(17개 코스, 경안천 한 바퀴·경안동 걷기가 같은 구역) → 12-07 지형 타일에서 자른 13곳 더해 29곳(30개 코스) | 시점별 | game-map/geodata/regions.json · graphics.md:31,134 | graphics, index(“근접 구역”으로 적음) |
| 관계 | 구역 29 ↔ OSM 구역 18 | — | 다른 것: OSM 구역 18은 장소 확인용 OSM 내려받기 상자 | — | — | sources, graphics |

## 4. 지도와 측정

| 대상 | 값 | 단위 | 기준 | 시점 | 근거 | 쓰는 장 |
| --- | --- | --- | --- | --- | --- | --- |
| 지형 타일 | 556 | 개 | 광주시 경계(OSM relation 2409170)에 닿는 960m 칸과 코스 칸 | 12-06 | game-map/geodata/tiles.json | 전 장 |
| 타일 크기 | 960 | m | EPSG:5186 격자, 하이트맵(heightmap) 12m × 80 | — | game-map/geodata/tiles.json | graphics |
| 타일 파일 | 3,892 | 파일 | 원본 114.5MB, gzip 29.1MB, brotli 22.4MB | 12-06 | evidence/verification.md:593 | graphics |
| 타일 확장 | 167 → 556 | 개 | 12-05 22:27 코스 둘레 167 → 12-06 04:57 전체 556 | 시점별 | evidence/verification.md:566 · graphics.md:34,36 | graphics, sources |
| 빌드 사고 ① 12-05 | 작업자 7개, 각 17,304~18,369MB | MB | 22:35 `--all --jobs 7`, 22:59:51 커널 패닉(맥미니 24GB). 패닉 기록의 작업자 메모리 | 12-05 | INTERVIEW.md:22,40,83 | graphics, agents |
| 빌드 사고 ② 12-06 | 작업자 5개, 02:30 14~17GB → 02:35 21~24GB, 스왑 75.1GB | GB | 02:25 같은 생성기 재실행, 02:34:37 SIGTERM. 75,057MB는 같은 측정의 MB 표기 | 12-06 | INTERVIEW.md:23,48,50,53 · evidence/verification.md:585 | graphics, agents |
| 관계 | "15~24GB" | GB | 두 사고를 합친 요약 표기(records). 본문은 ①·② 두 줄로 씀 | — | records/MAP-RENDERING-HISTORY-20261207.md:86 | graphics |
| 고친 뒤 빌드 메모리 | 1,171 · 1,196 | MB | 코스 타일 14개 작업자 최고 1,171(12-06 02:45) · 556타일 전체 작업자 최고 1,196(03:57~04:20) | 12-06 | evidence/verification.md:589,592 | graphics, agents |
| 외벽 판 | 10 → 12 | 개 | `game-map/src/mapped/spatial.js`의 외벽 판: 12-05 00:04(`ee904d42`) 10개 → 12-05 06:19(`93c79dd3`) 12개(아파트 고층 띠 3개 포함) | 시점별 | git show 각 커밋 | graphics(10종), buildings(10종·12개), circuits, prereq |
| OPEN CRAB 나란히 비교 | 8 | 번 | 12-03 1(Safari) + 12-05 3 + 12-06 4 | 12-03~06 | records/MAP-RENDERING-HISTORY-20261207.md:91-118,126 | graphics(8로 적음), buildings·circuits(“12-06까지 네 차례”) |
| 관계 | 7 ↔ 8 | 번 | 점검 시점 graphics 값은 12-05를 2번으로 셈. 경과 기록은 12-05에 세 번(:93, :106, :108) | — | — | — |
| 프레임 목표 | 16.7 | ms | 60Hz 한 프레임. 맥 휴대폰 조건 회귀 검사의 기준 | — | design/RENDERING-STRATEGY-CANON.md:13 | graphics, prereq |
| 해상도 낮추기 시작 | 18.4 | ms | 36프레임 동안 프레임 타임(frame time) 중앙값이 16.7ms × 1.1을 넘을 때 | — | design/RENDERING-STRATEGY-CANON.md:85 | graphics |
| 실기기 점검 통과선 | 25 | ms | 휴대폰 점검 p95. 제때 온 프레임 16.7ms와 한 번 놓친 프레임 33.3ms의 가운데 | — | FIELD-CHECK-GUIDE.md:41 · DEVICE-REHEARSAL.md:50 | product |
| 관계 | 16.7 · 18.4 · 25 | ms | 목표(16.7) · 화질을 낮추기 시작하는 값(18.4, 중앙값) · 실기기 점검에서 `정상`으로 판정하는 선(25, p95) | — | — | graphics, product, baselines |
| 드로우콜(draw call), 터미널 지상 | 332 | 회 | 강 평면 반사(planar reflection)를 시야에 들 때만 그린 뒤. 고치기 전 441 | 12-06 | evidence/verification.md:714 | graphics, prereq |
| 그림자가 덮는 화면, 태전동 위에서 | 8.2 → 18.9 | % | 그림자 고침(해 높이·안개)의 결과 | 12-06 | evidence/verification.md:653,657 | graphics(그림자 절 한 곳), prereq |
| 팔당 탭 메모리 | 1,005 | MB | 아이폰 15 설정 WebKit 탭 최고, 구역 둘레 800m 판 | 12-05 17:25 | evidence/verification.md:520 | graphics |
| 탭 메모리, 메모리 줄이기 | 1,370 · 874 → 802 · 704 | MB | 같은 도구, 두 값이 어느 구도인지 기록 없음. 목표 750MB를 한 번 넘음 | 12-05 19:07 | evidence/verification.md:508 | graphics |
| 팔당 탭 메모리, 타일 1단계 | 873 → 557 | MB | 같은 도구, 167타일 판 | 12-05 22:27 | evidence/verification.md:542 | graphics |
| 3D 구역 처음 열기 | 0.85~1.87(중앙값 1.39), 상림리 4.39 | 초 | 주소 `?view=3d&region=<구역>`을 열고 3D 화면이 뜰 때까지, 29곳 | 12-07 08:16~08:23 | records/GWANGJU-DATA-TRAFFIC-20261207.md:95 | graphics |
| 미션 3D 지도 뜨기 | 1.31~1.84 | 초 | 코스 하나를 처음부터 끝까지 할 때 미션 3D 지도 8곳 | 12-07 | records/GWANGJU-DATA-TRAFFIC-20261207.md:109 | circuits |
| 구역 열림(12-05) | 1.9~3.1 · 4.1~4.7 | 초 | 12-05 구역 파일 방식의 열리는 시간(구역 11곳 · 둘레 800m 판 경안천) | 12-05 | graphics.md:31-32 | graphics |
| 3D 구역 첫 방문 받는 양 | 3.42~4.55(중앙값 3.85) | MiB | 구역 29곳, 빈 프로필 | 12-07 | records/GWANGJU-DATA-TRAFFIC-20261207.md:82 | graphics(“3.4~4.6”) |
| 코스 하나 첫 방문 받는 양 | 5.73 | MiB | 경안천 한 바퀴 8곳 처음부터 끝까지, 요청 285 | 12-07 | records/GWANGJU-DATA-TRAFFIC-20261207.md:90 | circuits |
| 모형 없는 물건 | 6 · 9 | 곳 | 6 = 모형 없는 물건을 찍는 새 공원 수, 9 = 고친 뒤 화면으로 연 장소 수(페이지 오류 0). 모집단이 다름 | 12-07 | evidence/verification.md:1150,1152 | graphics, circuits |

## 5. 장소 대조 결과

| 대상 | 값 | 단위 | 기준 | 시점 | 근거 | 쓰는 장 |
| --- | --- | --- | --- | --- | --- | --- |
| 정류장 두 자료 거리, 후보 | 중앙값 7.3, 90% 148.2, 최대 978 | m | 운영 화면 후보 1,145곳의 전국 목록 점 → 가장 가까운 측량 점 | 오늘 | 오늘 셈 | crossval |
| 정류장 두 자료 거리, 코스 | 중앙값 3.0, 90% 6.8, 최대 7.7 | m | 코스의 정류장 89곳 | 오늘 | 오늘 셈 | crossval |
| 표준데이터 두 번째 자료 | 70 / 155 | 곳 | 공원 22/46 · 교량 40/87 · 도서관 5/16 · 박물관 3/6 | 12-05 | evidence/cms-record.md 두 번째 자료 | crossval, sources |
| 광주시 공간정보 두 번째 자료 | 22/113 · 39/279 · 8/26 | 곳 | 공원 · 교량 · 기호건물 | 12-05 | 같음 | crossval |
| 촬영 지점 ↔ 원본 기록 | 232 / 232 | 곳 | 허용 거리(정류장 0.5m, 공원 1m, 다리 2m, 건물 3m, OSM 15m) 안 | 오늘 | 오늘 셈 | crossval, sources |
| 다리 아래 하천 | 282곳 283줄 / 559 | 곳 | 광주시 하천과 OSM 물이 교량 15m 안에서 같은 이름 | 12-06 | SOURCE-PIPELINE-CANON.md:172 | crossval |
| 등고선 ↔ 위성 고도 | 터미널 자리 21.6 → 7.2m, 시내 경사 중앙값 5.4% → 약 0% | m·% | 위성 표면 모형 지면을 광주시 등고선 159개로 바꾼 전후 | 12-05 | evidence/verification.md:238 | crossval |
