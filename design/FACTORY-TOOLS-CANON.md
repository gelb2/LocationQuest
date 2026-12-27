# 건물과 유닛 제작 도구 정본

[정본](../CANONICAL.md#문서-등급) · [PRD LQ-05](../PRD.md#첫-시험-범위) · [지형 자료](TERRAIN-DATA-CANON.md#서울-조각-검사) · [에셋 제작](ASSET-BUILD-CANON.md#모델-적층-순서) · [지도 전투](BATTLE-CANON.md#적-기종과-3면도)

**서울 구역은 [건물 제작기](#서울-건물-제작기), 개별 건물은 [명소 모형](#명소-모형), 게임 유닛은 [유닛 제작기](#유닛-제작기)에서 시작한다.** [사진 출처와 복구](#사진-출처와-복구), [전투기 3면도 대조](#전투기-3면도-대조)는 각각 원본을 찾고 제작 결과를 검사할 때 쓴다.

명령은 LocationQuest 저장소 맨 위에서 실행한다. 명령 안의 `<구역>`, `<기종>`, `<결과폴더>` 등은 실제 이름이나 경로로 바꾼다. 구역 예시는 `cheongnyangni`다. 구역 제작 절차는 [지도 자료 만들기](../.agents/skills/build-locationquest-region/SKILL.md), 화면 대조는 [환경 그래픽](../.agents/skills/render-locationquest-environments/SKILL.md)을 따른다.

## 서울 건물 제작기

[실행 명령](../package.json)은 [구역 실행기](../game-map/tools/factory/run/cli.py)를 부른다. [캐시 위치](../game-map/tools/factory/run/paths.py)는 기본으로 `game-map/.terrain-cache`다. 다른 작업 사본에서 `LQ_FACTORY_CACHE`로 지정할 때도 이 폴더를 준다. 아래 표의 캐시 경로는 그 안의 `seoul/factory/`부터 읽는다.

| 할 일 | 명령과 도구 | 입력 | 출력과 확인 방법 |
| --- | --- | --- | --- |
| 구역 만들기 | `npm run factory -- run --zone <구역>` · [일반 실행](../game-map/tools/factory/run/line.py) | 구역의 지도 조각, 원천 자료와 명소 목록 | 캐시의 `run/line/<구역>.json`과 같은 이름의 로그를 읽는다. 실행 단계, 실패한 조각, 남은 항목과 화면 판정을 구분한다. 지도에 넣는 단계는 작업 사본의 파일도 바꾼다. |
| 실패한 범위 다시 만들기 | `npm run factory -- run --zone <구역> --failed` · [재시도와 검사](../game-map/tools/factory/run/test_line.py) | 앞 실행의 구역 장부 | 이전 기록은 `run/line/before/`에 남는다. 재시도한 조각과 전체 [공개 기록](../game-map/tools/factory/run/publication.mjs)을 대조한다. |
| 원자료로 다시 만들기 | `npm run factory -- run --zone <구역> --fresh` · [조각 제작](../game-map/tools/factory/run/tiles.py) | 원자료와 구역의 조각 번호 | 기존 조각도 다시 만든다. 기본 실행에서는 이미 지도에 있는 조각을 재사용한다. |
| 일곱 단계 검사 | `npm run factory -- run --zone <구역> --modules real` · [단계별 검사](../game-map/tools/factory/run/runner.py) | 실제 자료와 [검사 항목](../game-map/tools/factory/run/checks.json) | `run/evidence/<실행번호>/`의 근거와 `run/result/<구역>.json`의 판정을 읽는다. `--modules fixture`는 시험 자료를 쓴다. [결과 묶기](../game-map/tools/factory/run/report.py)는 `npm run factory -- report --zone <구역>`이며 출력은 `run/report/<구역>/`이다. |

일곱 단계 검사는 구역 경계, 조각과 대조표, 건물 생성과 검증, 명소, 장소 그림, 성능, 기준판 비교와 기록을 다룬다. 일반 실행의 단계 이름과 번호는 [실행 순서](../game-map/tools/factory/run/modules.json)의 `line`에서 찾는다. 다음 표의 번호는 그 순서다.

| 단계 | 호출하는 도구 | 입력 | 출력과 확인 방법 |
| --- | --- | --- | --- |
| 1 자료 읽기 | [등록부 검사](../game-map/tools/factory/sources/sources.py) · `python3 game-map/tools/factory/sources/sources.py scan` | [등록부](../game-map/tools/factory/sources/registry.json)와 보관 파일 | 파일 차이는 구역 장부의 자료 읽기 결과에 남는다. |
| 2 조각 | [조각 제작](../game-map/tools/factory/run/tiles.py) · [지도 층 수집](../game-map/tools/factory/layers/run_set.sh) | 구역의 조각 목록과 원천 자료 | `run/tiles/<구역>/public/tiles/`에서 새로 만든 조각을 확인한다. 기존 조각을 재사용한 수도 장부에 남는다. |
| 3~5 건물 대조와 보정 | [대조표](../game-map/tools/factory/facts/build.py) · [보정](../game-map/tools/factory/run/corrections.mjs) · [지도와 맞추기](../game-map/tools/factory/run/standing.py) | [입력 판본](../game-map/tools/factory/facts/inputs.py), 이웃 조각, [고친 값](../game-map/tools/factory/run/corrections.json) | `facts/<조각>.json.gz`와 지도에 맞춘 `run/line/facts/<구역>/<조각>.json.gz`의 건물 번호를 대조한다. |
| 6~8 지붕색과 외관 | [항공사진](../game-map/tools/factory/sources/rooftone.py) · [외벽 설정](../game-map/tools/factory/shape/index.mjs) · [외관 검사](../game-map/tools/factory/shape/look.mjs) | 건물 대조표와 항공사진 | `sources/roofs/tiles/`의 측정값, `shape/<조각>.json.gz`와 `<조각>.why.json.gz`의 설정과 근거, `run/line/<구역>.look.json`의 남은 항목을 본다. |
| 9 건물 검증 | [건물별 검사](../game-map/tools/factory/verify/cli.mjs) · `node game-map/tools/factory/verify/cli.mjs --tiles <조각>` | 해당 조각의 대조표와 외벽 설정 | `verify/<조각>.json.gz`에서 건물별 판정을 읽는다. 명령이 끝나도 반려된 건물이 남을 수 있다. |
| 10~12 명소 | [건물 번호](../game-map/tools/factory/landmarks/join_keys.py) · [사진 대조](../game-map/tools/factory/looks/run.mjs) · [모형](../game-map/tools/factory/landmarks/instances.mjs) | 명소 명단, 건물 번호와 사진 | [명소 모형](#명소-모형)에서 사진 판정과 건물 연결을 따로 확인한다. |
| 13~15 지도 반영 | [설정 반영](../game-map/tools/factory/run/publish.mjs) · [동 이름](../game-map/tools/factory/run/names.py) · [고가도로와 다리](../game-map/tools/geography/viaducts.py) | 검사를 거친 조각과 명소 모형 | 캐시의 `run/published/<구역>.json`, 작업 사본의 `game-map/public/cities/seoul/tiles/index.json`과 `buildings/current.json`을 대조한다. 여기서 공개란 작업 사본의 목록에 넣었다는 뜻이다. 실제 배포 결과는 [배포 마감 절차](../INFRASTRUCTURE-MIGRATION-CANON.md#개발운영-배포-마감)에서 확인한다. |
| 16~17 건물과 화면 검사 | [건물 세우기](../game-map/tools/factory/run/stand_check.mjs) · [화면 검사](../game-map/tools/factory/run/screen.mjs) | 반영한 지도와 구역별 촬영 위치 | `node game-map/tools/factory/run/stand_check.mjs game-map/public/cities/seoul <조각>`으로 조립을 검사한다. 화면 판정은 `run/line/<구역>.screen.json`과 `run/line/screens/<구역>/`에서 확인한다. |

### 단계별 설명과 확인 화면

| 확인할 일 | 안내와 도구 |
| --- | --- |
| 자료 출처와 건물별 판정 확인 | [자료 대조](../game-map/tools/factory/facts/README.md) · [누락 검사](../game-map/tools/factory/audit/README.md) · [기준 기록](../game-map/tools/factory/baseline/README.md) |
| 거리와 건물 확인 | [지도 층](../game-map/tools/factory/layers/README.md) · [건물 설정](../game-map/tools/factory/shape/README.md) · [사진 근거](../game-map/tools/factory/shape/PHOTO-EVIDENCE.md) · [형상 검증](../game-map/tools/factory/verify/README.md) |
| 화면에서 재질과 모형 확인 | [재질 안내](../game-map/tools/factory/materials/README.md) · [재질 시연](../game-map/tools/factory/materials/demo.html) · [거리 시연](../game-map/tools/factory/materials/street.html) · [모형 보기](../game-map/tools/factory/models/view.html) |
| 보완할 건물과 작업 절차 확인 | [보완 대상](../game-map/tools/factory/revive/README.md) · [연결](../game-map/tools/factory/revive/wiring/README.md) · [작업자](../game-map/tools/factory/agents/README.md) · [기록 양식](../game-map/tools/factory/agents/FORMS.md) |

## 서울 실행 기록 읽기

| 구분 | 확인한 범위 | 근거 |
| --- | --- | --- |
| 일반 실행 | 2026년 12월 20일의 구역 장부 32개가 서울 762조각을 다룬다. 당시 `164f96a3`의 실행 순서는 16단계였다. 현재는 명소 사진 대조가 추가돼 17단계다. 당시 장부에 이 사진 단계를 실행한 기록은 0건이다. | [일반 실행과 명소 사진 단계](../records/SEOUL-TILE-AUDIT-20261221.md#일반-구역-실행과-명소-사진-단계) · [당시 실행 순서](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/modules.json) |
| 설정 공개 기록 | 12월 21일 인계 때 공개 기록 32개에 698조각이 남았다. 노원 1조각과 양천 2조각만 다시 처리하면서 이전 성공분인 노원 47조각과 양천 17조각이 두 기록에서 빠졌다. 빠진 64조각도 처음 만든 설정 파일이 운영 설정 목록에 있었다. | [첫 등록과 재시도 대조](../records/SEOUL-TILE-AUDIT-20261221.md#12월-20일-실행과-21일-인계의-차이) · [공개 기록 병합 검사](../game-map/tools/factory/run/publication.test.mjs) |
| 별도 일곱 단계 검사 | 12월 19일의 `run/evidence/`에 남은 실행 폴더 27개는 모두 청량리다. 시간순 16번째인 `20261219-192240-cheongnyangni`의 실행 기록에는 `--modules real --no-wait`와 `complete: false`가 있다. 청량리의 결과 장부는 불합격이다. 다른 31구역의 일곱 단계 통과 근거는 없다. | 캐시의 `run/<실행번호>.json`, `run/result/cheongnyangni.json` · [청량리 실행 결과](../records/INCIDENT-SEOUL-FACTORY-20261219.md#결과) |
| 지도 층과 게임 화면 | 12월 22일 대조에서 지형과 도로 등 일곱 층의 제작 기록이 없는 조각은 144개, 이전 제작기를 쓴 조각은 117개였다. 두 수는 외벽 설정의 공개 기록과 별도로 센다. 게임에서 읽은 건물 수와 사진으로 대조한 범위도 구분한다. | [조각별 제작 이력](../records/SEOUL-INVENTORY-20261222.md#261조각은-어떻게-나왔나) · [게임에서 읽은 수](../records/SEOUL-INVENTORY-20261222.md#게임에서-읽은-수) |

[게임 기록 대조 도구](../verification/check-seoul-inventory.mjs)는 `node verification/check-seoul-inventory.mjs <서울전체검사폴더> <결과폴더>`로 실행한다. 같은 작업판의 전체 서울 치트 검사 결과와 지도를 읽고 `inventory.json`을 쓴다. [동별 집계 도구](../verification/seoul-inventory-report.py)는 `python3 verification/seoul-inventory-report.py <결과폴더>/inventory.json <집계폴더>`로 실행한다. 출력은 `tiles.csv`, `dongs.csv`, `inventory.json`이다. [검사 결과 예시](../records/SEOUL-INVENTORY-20261222.md)에서 기준 커밋과 셈 단위를 확인한다.

## 명소 모형

명소 번호와 실제 건물 번호는 [명소 잇기](landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)를 따른다. 모형 하나의 자료와 코드가 연결된 예는 [경희의료원 본관](landmarks/CHEONGNYANGNI-CANON.md#경희의료원-본관)에 있다.

| 할 일 | 명령과 도구 | 입력 | 출력과 확인 방법 |
| --- | --- | --- | --- |
| 명단과 건물 잇기 | `python3 game-map/tools/factory/landmarks/join_keys.py --zone <구역>` · [번호 대조](../game-map/tools/factory/landmarks/join_keys.py) | [명소 목록 도구](../game-map/tools/factory/landmarks/README.md)가 만든 `game-map/.terrain-cache/seoul/factory/landmarks/roster.json`과 지도 건물 | 구역 실행기는 `--write`를 붙여 `game-map/.terrain-cache/seoul/factory/landmarks/list.json`을 갱신한다. [연결 판정](../game-map/tools/factory/landmarks/linking.mjs)에서 대상과 건물 번호를 대조한다. |
| 사진 판정 | `node game-map/tools/factory/looks/run.mjs --zone <구역>` · [대조](../game-map/tools/factory/looks/audit.mjs) | 보관한 사진, `looks/<구역>.state.json`, 현재 건물과 모형 | [판정 파일](../game-map/tools/factory/looks/proof.mjs)은 `looks/reviews/<구역>.json`이다. 일부만 검사한 결과에는 `.sample.json`이 붙는다. 기본 명령은 외부 수집을 하지 않는다. [사진 단계 시험](../game-map/tools/factory/looks/test/proof.test.mjs)에서 원본과 판정의 연결을 검사한다. |
| 개별 모형 대조 | `bash game-map/tools/factory/models/round.sh <모형이름> <점.json> - <결과폴더>` · [구도 계산](../game-map/tools/factory/models/solve.py) · [촬영](../game-map/tools/factory/models/shoot.mjs) · [비교](../game-map/tools/factory/models/pair.py) | [전용 모형 목록](../game-map/src/world-real/factory/models/index.js), 기준 사진과 같은 지점을 적은 파일 | [한 번에 실행](../game-map/tools/factory/models/round.sh)하면 `shots.json`, 나란히 놓은 `-pair.jpg`, 겹쳐 본 `-blend.jpg`가 나온다. [모형 검사](../game-map/src/factory-models.test.js)는 `node --test game-map/src/factory-models.test.js`로 실행한다. |
| 부지와 모형 맞추기 | [항공사진](../game-map/tools/factory/models/aerial.py) · [바닥 대조](../game-map/tools/factory/models/fit.py) · [두 명령의 인자](../game-map/tools/factory/models/README.md) | 대조표 조각, 건물 번호와 `game-map/tools/factory/models/foot/`의 바닥 윤곽 | 위치와 회전 결과를 `game-map/tools/factory/models/json/`의 해당 모형 값과 대조한다. |
| 구역 모형 만들기 | `node game-map/tools/factory/landmarks/instances.mjs --zone <구역> --check` · [모형 기록](../game-map/tools/factory/landmarks/write-models.mjs) | 건물 명단, 외벽 설정, 전용 모형과 사진 판정 | 통과하면 `--check`를 붙여도 `landmarks/models/<구역>/`과 `landmarks/models/links-<구역>.json`을 쓴다. [연결 검사](../game-map/tools/factory/landmarks/ownership.test.mjs)에서 명소와 건물의 관계를 확인한다. |
| 배포용 모형 확인 | `npm run build:map` · [지도 빌드](../game-map/vite.config.js) · [모형 미리 만들기](../game-map/tools/bake-landmarks.mjs) | 작업 사본의 서울 지도와 `buildings/current.json`에 연결된 모형 | 빌드 출력 `public/game-map/cities/seoul/buildings/meshes/`와 같은 빌드의 `buildings/current.json`에서 조각 번호와 모형 파일을 대조한다. |

### 명소 명단과 참고자료

- **명단이 먼저다.** 서울 40구역의 [명소 근거표](../records/SEOUL-SOURCES-20261212.md#랜드마크-근거)와 사용자가 준 자료에서 [명단](../game-map/tools/factory/landmarks/roster.py)을 만든다. 명단에서 빼는 일은 사용자만 정한다.
- **만든 담당과 판정하는 담당을 나눈다.** 완성 판정에는 실물 사진과 우리 화면을 같은 방향에서 나란히 놓은 그림이 있어야 한다.
- **받은 자료를 쓰지 않았으면 이유를 적는다.** 이유가 빈 명소는 완성이 되지 않는다.
- **필요한 면을 먼저 적는다.** [면](../game-map/tools/factory/landmarks/faces.py)은 정면, 왼쪽, 오른쪽, 뒤, 지붕, 입구, 특징 부위다. 자료가 모자라는지는 어느 면이 비었는지로 정한다.
- **빈 면은 정한 순서로 찾는다.** 사용자가 준 자료 → 건축물대장과 건물 윤곽·높이 → 국가유산청·서울시·시설 공식 누리집 → 설계사무소와 건축 매체 → 위키미디어 공용 같은 공개 사진 → 거리와 항공 사진 → 드론과 답사 영상이다. 한국어 이름으로 나오지 않으면 영어 이름, 옛 이름, 주소, 설계자 이름으로 다시 찾는다. [장부](../game-map/tools/factory/landmarks/ledger.py)는 앞 단계의 기록이 없으면 다음 단계의 자료를 받지 않는다.
- **같은 건물인지 두 가지로 확인한다.** 간판, 주소, 길 모양, 옆 건물 가운데 둘이 맞은 사진만 면을 채운 것으로 센다. 고쳐 짓기 전 사진은 최근 사진과 대조해 거른다.
- **일곱 단계를 다 찾은 기록이 있어야 `자료 없음`으로 적는다.** 그 면만 윤곽과 높이에 맞춰 만들고 기록에 추정으로 적는다. 화면에는 `미완성`이나 `추정` 표시를 넣지 않는다.

2026-12-19에 정한 [서울 명소 규칙](../records/SEOUL-LANDMARK-RULES-20261219.md)에서 지금 도구가 지키는 것을 옮겼다.

## 사진 출처와 복구

[사진 보관 기준](TERRAIN-DATA-CANON.md#사진과-이미지-보관) · [서울 명소 사진 출처](../SOURCE-INDEX.md#서울-명소-사진)

| 할 일 | 명령과 도구 | 입력 | 출력과 확인 방법 |
| --- | --- | --- | --- |
| 보관 사진 찾기 | `python3 game-map/tools/factory/landmarks/photo_inventory.py` · [사진 목록](../game-map/tools/factory/landmarks/photo_inventory.py) | 보관 사진, [사진별 대상과 면](../game-map/tools/factory/landmarks/photo-annotations.json), 게임 캡처 | 캐시의 `game-map/.terrain-cache/seoul/factory/landmarks/photos-index.json`에서 참고 사진과 게임 캡처를 나눠 본다. |
| 사진 출처 등록 | `python3 game-map/tools/factory/landmarks/add_photos.py <명세.json>` · [명세 항목](../game-map/tools/factory/landmarks/add_photos.py) | 사진 원본 경로와 출처, 명소 번호, 보이는 면 | `landmarks/photos/<명소번호>/`에 복사한 사진과 `game-map/.terrain-cache/seoul/factory/landmarks/references.json`을 대조한다. [판정 반영](../game-map/tools/factory/landmarks/review.py)은 `python3 game-map/tools/factory/landmarks/review.py apply`로 [열어 본 기록](../game-map/tools/factory/landmarks/reviews.json)을 반영한다. |
| 원본 다시 받기 | `python3 game-map/tools/factory/landmarks/restore_photos.py --output <새폴더>` · [복구 도구](../game-map/tools/factory/landmarks/restore_photos.py) | [복구 목록](../game-map/tools/factory/landmarks/photo-sources.jsonl)의 파일 주소, 크기와 SHA-256. `--folder`, `--landmark`, `--site`로 범위를 고른다. | 새로 받은 파일은 크기와 해시가 같을 때만 저장한다. 기존 파일은 건너뛴다. [복구 시험](../records/LANDMARK-PHOTO-SOURCES-20261221.md#복구-시험-40장)과 [주소가 없는 원본 4장](../records/LANDMARK-PHOTO-SOURCES-20261221.md#주소를-찾지-못한-사진-4장)을 구분한다. |

## 유닛 제작기

[유닛 촬영대](../game-mode/tools/unit-factory/bench/index.html)는 [촬영 함수](../game-mode/tools/unit-factory/bench/bench.js)가 받은 기종과 거리 단계를 그린다.

[게임 유닛 목록](../game-mode/tools/unit-factory/units.json)에서 기종 번호를 찾는다. 2026년 12월 22일 작업 사본에서 [외곽선 자료](../game-mode/README.md#외곽선-자료), 출처, 게임 등록 파일은 각각 32개다. [저장 경로](../game-mode/tools/unit-factory/common.py)의 기본 작업 폴더는 `~/Library/Caches/locationquest-unit-factory/units/<기종번호>/`다. `LQ_UNIT_CACHE`를 지정하면 그 아래의 `units/<기종번호>/`를 쓴다.

| 할 일 | 명령과 도구 | 입력 | 출력과 확인 방법 |
| --- | --- | --- | --- |
| 진행 상태 확인 | `npm run unit-factory -- status` · [명령 진입](../game-mode/tools/unit-factory/cli.py) | 목록과 각 작업 폴더의 `ledger.json` | 기종별 마지막 단계와 검사 결과를 읽는다. |
| 게임 모형 등록 | `npm run unit-factory -- run "<기종>"` · [제작과 등록](../game-mode/tools/unit-factory/run.py) | `game-mode/tools/unit-factory/forms/<기종번호>.json`과 작업 폴더의 사진·중간 파일 | [게임 모형 코드](../game-mode/src/enemies/factory/form.js)가 읽을 값은 `game-mode/src/enemies/units/<기종번호>.json`, 출처는 `game-mode/tools/unit-factory/sources/<기종번호>.json`에 남는다. [등록 검사](../game-mode/tools/unit-factory/tests/test_registration.py)는 `python3 game-mode/tools/unit-factory/tests/test_registration.py`로 실행한다. |
| 사진과 게임 화면 비교 | `npm run unit-factory -- pair "<기종>"` · [비교표](../game-mode/tools/unit-factory/report.py) | 작업 폴더의 `photos/`, `2-pick.json`, [검사 결과](../game-mode/tools/unit-factory/check.mjs) `7-check.json`과 `report/`의 게임 캡처 | 같은 폴더의 `pair.jpg`는 사진과 게임 화면을 나란히 보여 준다. 제작 검사표는 `report.jpg`다. |

## 전투기 3면도 대조

| 할 일 | 명령과 도구 | 입력 | 출력과 확인 방법 |
| --- | --- | --- | --- |
| 게임 에셋 대조 | `npm run unit-factory -- plan "<기종>" --output <결과폴더>/plan.jpg` · [입출력](../game-mode/tools/unit-factory/plan.py) · [게임 모형 그리기](../game-mode/tools/unit-factory/plan.mjs) | 외곽선 파일의 `plan`과 같은 기종의 게임 등록 파일. 변경 전 파일은 `--before <이전등록파일.json>`으로 지정한다. | 위·옆·앞 그림은 `plan.jpg`, 판정은 `plan.json`의 `passed`에 남는다. [판정 기준](BATTLE-CANON.md#적-기종과-3면도)과 [공중 기종 시험](../game-mode/tools/unit-factory/tests/air.test.mjs)을 따른다. 시험 명령은 `node --test game-mode/tools/unit-factory/tests/air.test.mjs`다. |
