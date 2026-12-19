# 건물 제작기 검수

[안내](../../../../CANONICAL.md#문서-등급) · [PRD LQ-05](../../../../PRD.md#첫-시험-범위) · [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md) · [건물 원천 대조](../../../../verification/BUILDINGS.md)

제작기가 낸 결과를 원자료, 실제 지도 화면, 실물 사진에서 다시 확인한다. 다른 모듈의 코드는 가져오지 않는다. 배포 절차와 연결하지 않는다.

## 명령

파이썬은 `game-map/tools/geography/requirements.txt`와 Pillow, NumPy를 설치한 3.13이다. `--drawn`과 `zone`은 `npm run -s build:map`을 먼저 돌린다.

| 명령 | 하는 일 |
| --- | --- |
| `audit.py zone --zone <구역> --run <번호>` | 모듈 파일을 모으고, 씨앗을 정해 200채를 고르고, 지도를 열어 재고, 요구 목록 전체를 검사한다. 결과는 원천 폴더의 `factory/audit/<구역>.json`이다 |
| `audit.py recompute --region <구역> [--drawn] [--count 200] [--seed <씨앗>]` | 제작기 없이 지금 지도 조각을 원자료와 비교한다. `--drawn`은 화면의 높이·윤곽·재질까지 잰다 |
| `prepare.py <원천 폴더> <출력 폴더> --zone <구역>` | 제작 전에 모든 건물의 값을 계산해 두고 사진과 견줄 일반 건물을 무작위로 정한다. 출력 폴더는 제작 쪽에 알리지 않는다 |
| `street.mjs near` · `views.py` · `street.mjs shoot` | 로드뷰 공개 링크에서 표본 건물이 보이는 자리를 정해진 규칙으로 고르고 화면을 남긴다 |
| `score.py <실행 폴더> <정답> <표본> <봉인 폴더>` | 사진으로 정답을 정한 표본에서 헐린 것을 놓친 비율과 멀쩡한 것을 지운 비율을 낸다 |
| `audit.py traps <실행 폴더>` | 실제 실행 결과의 사본에 함정을 놓고 잡는지 본다 |
| `audit.py sheet <실행 폴더> <건물>` | 사진, 우리 화면, 광주 기준 그림을 한 장으로 붙이고 빈 판정 기록을 낸다 |
| `audit.py requirements` | 요구 목록 |
| `python -m unittest test_audit` | 합성 구역에서 함정 전부와 바른 결과를 시험한다(이 폴더에서) |

작업 사본에서 돌릴 때 `--cache`에 기준 저장소의 `game-map/.terrain-cache/seoul`을 준다.

## 파일

| 파일 | 내용 |
| --- | --- |
| [`requirements.json`](requirements.json) | 번호, 검사 문장, 검사 코드, 눈으로 볼 항목 |
| [`thresholds.json`](thresholds.json) | 문턱. 지난 커밋보다 느슨해지면 검사가 실패한다 |
| [`rubric.json`](rubric.json) | 사진 판정 기준표 |
| [`rules.json`](rules.json) | 폴백 순서, 단계, 면, 검색 단계, 층높이 범위 |
| [`origins.json`](origins.json) | 2026-12-19에 남아 있던 멈춘 브랜치와 stash |
| [`raw.py`](raw.py) | 브이월드, 건축물대장, 수치지도를 직접 읽는 코드 |
| [`count.py`](count.py) | 자료마다 구역이나 건물에 걸리는 행을 다시 센다 |
| [`drawn.mjs`](drawn.mjs) · [`drawn.py`](drawn.py) | 지도 장면의 삼각형을 꺼내 잰다 |
| [`intake.py`](intake.py) | 모듈 파일을 실행 폴더 형식으로 옮긴다 |
| [`audit.py`](audit.py) · [`recompute.py`](recompute.py) | 검사와 다시 계산 |
| [`traps.py`](traps.py) · [`test_audit.py`](test_audit.py) | 함정과 시험 |

## 사진 판정

1. `review-inputs.ndjson`에 `{"target":"<건물 번호>","name":"…","photo":{"path","sha256"},"ours":{…},"gwangju":{…}}`를 적고 `audit.py sheet`를 돌린다. 경로는 `run:`, `repo:`, `cache:` 가운데 하나로 시작한다.
2. 만들지 않은 담당이 붙인 그림을 보고 [기준표](rubric.json)의 아홉 항목에 `pass`와 `observed`를 적는다. `observed`에는 사진에서 본 것과 화면에서 본 것을 함께 적는다(`사진은 한 층 14칸, 화면은 9칸`).
3. 광주의 같은 종류 건물과 비교해 기준표 `gwangju`의 스물네 항목마다 `value`(`better`, `same`, `worse`)와 `observed`를 적는다. `worse`가 하나라도 있으면 불합격이다.
4. 기록은 `reviews.ndjson`에 한 줄씩 더한다. 판정한 담당과 세션은 실행 기록의 `makers`에 없어야 한다.
5. 구역마다 일부러 틀린 그림을 두 장 이상 섞는다. 결과는 실행 기록의 `controls`에 `{"fault":"옆 건물 사진","verdict":"fail"}`로 남긴다. 하나라도 합격시킨 판정자의 기록은 쓰지 않는다.

## 다른 모듈이 남길 것

원천 폴더의 `factory/<이름>/`에 둔다. 한 줄이 JSON 하나이고 `run`과 `zone`을 적는다. 자료는 `seoul/`로 시작하는 파일 경로다.

| 파일 | 한 줄 |
| --- | --- |
| `claims.jsonl` | `{"source","key","rows","reason":"참고할 데이터 없음"}`. 구역 단위는 `key`를 비운다. 모든 줄을 원자료에서 다시 센다 |
| `rejections.jsonl` | `{"source","reason","at","resolvedAt","resolvedBy":"used"}` |
| `uses.jsonl` | `{"source","count","at":[{"path":"cache:factory/layers/…","id":"fence/12"}]}`. `id`는 그 결과 파일에 실제로 있는 값이다 |
| `facts/<조각>.json.gz` | `seen`에 찾은 차례대로 `[자료 글자, 값 또는 null, 행이나 이웃 건물키, 버린 이유]`. 계산값은 `"state":"찾는 중"`. 자료 이름은 `register-basic`, `open-data`, `neighbour`, `new-public`, `photo`, `street`, 계산값은 `height-from-register-ratio`, `height-from-floors`, `floors-from-height`, `floor-area-estimate` |
| `facts/replaced-<구역>.json` | `parcels`의 필지마다 `pnu`, `old`(뺀 건물), `state`(`바꿈`, `빈 땅`, `공사장`, `찾는 중`). 새 건물은 대조표 `x.replaced`에 `parcel`, `removed`, `dates`(자료별 날짜)를 적는다 |
| `run/<실행 번호>.json` | `{"command","humanSteps":[],"deployBlocked":false,"complete","readFinishedAt","makeStartedAt","configFormat","editorFormat","limits","controls"}`. `limits`는 [`thresholds.json`](thresholds.json)의 이름 전부 |
| `run/captures.jsonl` | `{"key","view":"front","file","bearing","wall":[x,y,폭,높이],"at"}`. 구역 화면은 `key` 없이 `view`가 `3d`, `2d`, `dusk`, `night` |
| `agents/judgements.jsonl` | 설계서 형식에 `photoFile`, `oursFile`, `rivalFile`, `kind`, `at`을 더한다. 광주 비교 항목은 기준표 `gwangju`의 `id`를 쓴다 |
| `game-map/tools/factory/revive/inventory.json`(저장소) | `entries`의 항목마다 `name`, `keys`, `verdict`(`그대로`, `고쳐서`, `새로`), `reason`, `photo`(사진 대조 기록), `commit`(반영한 커밋). `새로`면 `parts`와 `wrongParts`(`part`, `reason`)를 더한다 |
| `store/<구역>.jsonl` | `{"landmark","model","sources","emptyFaces","updatedAt"}` |

셀 수 없는 파일(사진, 영상, 문서)과 사진 설명은 만들지 않은 담당이 열어 보고 실행 폴더의 `claim-checks.ndjson`에 `{"claim","judge":{"agent","session"},"ok","observed"}`로 적는다. `claim`은 자료 근거의 `id`(`<자료>|<구역이나 건물>`), 사진의 SHA-256, 헐린 건물의 `replaced|<필지번호>` 가운데 하나다.
