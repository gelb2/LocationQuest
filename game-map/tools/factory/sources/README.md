# 서울 원천 자료 등록부와 읽기 추적

[안내](../../../../CANONICAL.md#문서-등급) · [PRD LQ-05](../../../../PRD.md#첫-시험-범위)

정본: 건물 자동 제작기 설계서 1.1(등록부), 1.2(읽기 기록), 4.1(시작 검사와 끝 검사), 4.2(묶음), 20절 5·19번.

원천 파일 2,532개(`SOURCES-ALL.tsv`의 852개와 팀 사진 폴더 다섯 개의 1,680개)가 묶음 49개 가운데 정확히 하나에 든다. 서울 묶음은 모두 `use: true`이고 읽는 모듈·단계·층이 적혀 있다. `use: false`는 이유 `광주 자료` 하나뿐이다.

| 파일 | 내용 |
| --- | --- |
| `registry.json` | 뿌리 폴더, 묶음(`match` 정규식, `uses`, 쓰는 항목, 출처 문구, 파일마다 SHA-256), 파일이 없는 서울 자료(`absent`) |
| `inventory.json` | 파일마다 묶음, 바이트, 해시, 종류, 행 수, 문자 인코딩, 좌표계, 항목 이름과 채워진 수, ZIP 안 파일 |
| `code-status.json` | 파일마다 지금 코드가 읽는지(`build` 타일 제작, `places` 장소 후보, `count` 개수만 셈, `check` 해시 검사, `never` 한 번도 안 읽음)와 묶음마다 쓸 곳 |
| `groups.py` | 묶음 정의. `registry.json`은 여기서 만든다 |
| `track.py` · `track.mjs` | 읽기 추적. 같은 줄을 `F/<읽는 모듈>/reads.jsonl`에 쓴다 |
| `sources.py` | `scan`(시작 검사), `report`(끝 검사), `groups` |
| `probe.py` · `build_registry.py` · `code_search.py` | 파일을 열어 재고, 등록부와 목록을 만들고, 코드를 찾는다 |

## 명령

```text
python3 game-map/tools/factory/sources/sources.py scan            # 종료 코드 0 통과, 2 거절
python3 game-map/tools/factory/sources/sources.py report [--run 실행번호] [--readers facts,layers] [--files] [--strict-files] [--json]   # 0 통과, 1 실패
python3 -m unittest game-map/tools/factory/sources/test_sources.py
```

`scan`은 뿌리 폴더를 훑어 어느 묶음에도 안 들거나 두 묶음에 드는 파일, 쓴다고 적혔는데 없거나 해시가 다른 파일, 서울 자료의 `use: false`, 읽는 모듈이나 층이 빈 묶음의 이름을 모두 출력한다. 처음 한 번은 파일 11GB를 읽어 해시를 확인하고, 크기와 수정 시각이 같으면 `F/sources/hash-cache.json`을 믿는다.

`report`는 `F/*/reads.jsonl`을 합쳐 자료·읽는 모듈·층마다 읽은 행, 구역 안 행, 채택 값을 낸다. 아래가 하나라도 있으면 종료 코드 1이다.

- 쓴다고 적힌 서울 묶음의 읽은 행이 0
- 묶음에 적힌 (읽는 모듈, 층)의 읽은 행이 0
- 구역 안 행이 있는데 채택이 0
- `absent`에 적힌 서울 자료(받지 못한 15147477 보행자전용도로)

읽은 행은 있고 구역 안 행이 0인 것은 `구역 안 0`으로 따로 적고 실패로 세지 않는다.

## 다른 단계가 쓰는 법

```python
from track import Tracker
t = Tracker(reader="facts")
with t.read("seoul/seoul-open/OA-22424/서울시 건축물대장 표제부.csv", layer="건물") as r:
    r.row(); r.in_zone(); r.adopt("높이")
```

```js
import { Tracker } from "./track.mjs";
const r = new Tracker({ reader: "verify" }).read("seoul/seoul-open/OA-22424/서울시 건축물대장 표제부.csv", "건물");
r.row(); r.inZone(); r.adopt("높이"); r.end();
```

등록부에 없는 파일을 열면 예외(`not in the source registry`)가 난다. 파일은 절대 경로, `뿌리:상대경로`, 캐시 기준 상대 경로로 부른다. 줄 형식은 설계서 1.2와 같고 파이썬과 노드가 바이트까지 같은 줄을 쓴다.

## 다시 만들기

```text
probe.py                     # 파일 2,532개를 끝까지 열어 F/sources/probe.jsonl
build_registry.py            # registry.json, inventory.json
code_search.py               # code-status.json
```

## 구역별 읽기 장부 (설계서 21절)

서울 파일마다 한 구역의 내용을 끝까지 읽고 판정 하나를 남긴다.

```text
zonecut.py --zone 청량리 --jobs 2       # 파일 2,336개를 읽어 F/sources/zone/<구역>/results, data
sources.py ledger --zone cheongnyangni   # 장부 F/sources/ledger/<구역>.json과 .txt, 종료 코드 1이면 빈칸이나 반려가 있다
sources.py ledger --building <건물키>    # 그 건물에 걸리는 모든 자료의 행
height_eval.py --zone cheongnyangni      # 받은 공개 자료의 높이·층수 오차
```

- `쓴다`: 구역 안 행이 있고 값이 구역 읽기 결과(`data/*.ndjson.gz`)에 들어갔다. 읽은 행, 구역 안 행, 채택 수를 적는다.
- `안 쓴다`: 이유는 `참고할 데이터 없음` 하나다. 프로그램이 원자료를 끝까지 다시 읽어 구역 안 행이 0일 때만 받는다. 상자와 센 방법, 가장 가까운 행의 거리를 남긴다.
- 반려: 다른 이유, 구역 안 행이 있는데 안 쓴다는 주장, 채택 0, 다른 모듈이 적은 구역 안 행과 다른 수, 대조에만 쓴 자료. 반려마다 작업 지시가 `F/sources/orders/<구역>.json`에 생기고, 세 번 반려되면 다음 담당(마지막은 `agents`)으로 넘어간다. 담당이 `F/sources/claims/<구역>.json`에 `{"file","verdict":"안 쓴다","reason"}`를 적으면 같은 규칙으로 검사한다.
- 검수가 읽는 기록 `F/sources/claims.jsonl`, `rejections.jsonl`, `uses.jsonl`(설계서 21.6)과 열어 본 파일의 `claim-checks.ndjson`을 함께 쓴다.
- 읽은 줄은 reader `sources`, 단계 1로 `F/sources/reads.jsonl`에 남는다. `sources.py report --readers sources`가 이 줄을 센다.

## 받은 공개 자료 (`download` 뿌리: `F/sources/downloads/`)

`solar-2018`(서울 건물 태양에너지 등급도 OA-15944), `permits`(건축인허가 OA-22404·22405·22406과 건축물대장 총괄표제부 OA-22423), `apartments`(한국부동산원 단지 식별정보 15106861·15106866), `gba`(GlobalBuildingAtlas LoD1 한국 타일). 로그인이 필요한 자료의 이름과 주소는 `registry.json`의 `login_required`에 있다.

## 헐린 건물과 지붕 영상 (설계서 21.7)

| 묶음 | 자료 | 건물별 날짜 열 | 기준일 |
| --- | --- | --- | --- |
| `closed-register` | 서울시 폐쇄말소대장 표제부 OA-22432(386,014동), 기본개요 OA-22430 | 폐쇄말소일자, 사용승인일자, 허가일자, 착공일자(지번 `대지위치`와 `동명`으로 잇는다) | 데이터 수집일 2024-11-19 |
| `permits` | 건축인허가 기본개요 OA-22404, 동별개요 OA-22405, 층별개요 OA-22406 | 건축허가일자, 실제착공일자, 사용승인일자(철거 구분은 없다) | 2026-12-19 내보내기 |
| `redevelopment` | 정비사업 현황 OA-20281·22253·23112·23113, 도시계획사업 공간정보 OA-22712 | 고시일, 추진단계(구역 단위, 주소 문자열) | 2021~2026-09-10 |
| `aerial-vworld` | 브이월드 항공영상 타일 레벨 19(0.237m 한 픽셀) | 타일 최종 수정 2026-04-12 | 키 없이 받는다. `aerial_tiles.py --zone <구역>` |

철거멸실관리대장(건축HUB), 국토지리정보원 정사영상, 도로명주소 건물 도형은 로그인이나 신청이 필요해 `registry.json`의 `login_required`에 이름과 주소만 있다.

## 지붕 영상 읽기 (`roofs.py`)

`roofs.py --zone <구역>`은 구역의 브이월드 건물 윤곽 안 영상 색·무늬로 지붕 종류를 가르고, 대장 지붕 값이 있는 건물로 정확도를 잰다(필지 하나에 도형 하나와 주건축물 한 줄이 맞는 건물). 학습과 시험은 필지 절반씩 나누고, 시험 반쪽에서 종류별 정밀도가 0.80 이상이고 시험 건물이 30채 이상인 종류만 facts에 넘긴다. 결과는 `F/sources/roofs/<구역>.json`(표)과 `.ndjson.gz`(건물마다 `kind`, `p`, `passed`, `rgb`).

청량리(건물 53,370채 측정, 대장 지붕이 있는 34,947채, 시험 17,474채, 시험 맞힌 비율 0.903):

| 종류 | 시험 건물 | 정밀도 | 재현율 | facts에 넘김 |
| --- | ---: | ---: | ---: | --- |
| 평지붕(대장 (철근)콘크리트) | 14,636 | 0.926 | 0.967 | 넘김, 건물 43,458채 |
| 기와(모든 건물) | 2,530 | 0.801(확률 0.58 이상) | 0.540 | 넘기지 않음(아래 목구조 2층 이하만) |
| 슬레이트 | 76 | 맞힌 것 없음 | 0 | 넘기지 않음 |
| 금속·판넬 | 232 | 0.0(3채만 금속이라 했다) | 0 | 넘기지 않음 |

기와는 대장 구조가 목구조이고 층수가 2층 이하인 건물만 넘긴다. 그 묶음의 시험 건물 317채(기와 301채라 대장 값만으로도 0.95가 맞는다)에서 정밀도 0.962(가장 가능성 높은 종류로 고를 때), 확률 0.5 이상으로 고르면 0.983(120채 선택, 재현율 0.392)이고 이 문턱으로 건물 736채를 넘긴다. 대장 구조가 목구조가 아닌 건물의 기와 판정은 시험 2,050채에서 정밀도 0.731이라 넘기지 않는다. 슬레이트와 금속은 시험 표본이 적어(76·232채) 맞히지 못했고 다른 구역 타일로 다시 재지 못해 넘기지 않은 채 둔다.

녹색 방수·회색·옥상 정원은 값과 대조할 대장 열이 없어 `subtypeEvaluated: false`로 적고 넘기지 않는다. 대장 지붕이 있는 건물의 `kind`는 학습에 쓴 것이라 그 건물에는 대장 값을 쓴다.

## 그 자리에 지붕이 있는가 (`presence.py`)

`presence.py --zone <구역> [--keys <건물키 목록>] [--sample N]`은 브이월드 건물 윤곽 안과 둘레의 항공 영상으로 `있음`·`다른 건물`·`공사장`·`빈 땅`을 가른다. 지붕이 있는 건물(대장 주건축물 행만 있고 말소 행이 없는 건물)과 그 윤곽을 건물 없는 땅으로 25~70m 옮긴 것을 학습한다. 시험(다른 필지) 6,131곳에서 지붕이 있다는 판정의 정밀도 0.955, 재현율 0.926, 맞힌 비율 0.913이다.

헐린 건물 판정에는 이 숫자보다 약하다. 청량리 서울 폐쇄말소 의심 7,585채에서 50곳을 직접 열어 센 4분류 일치는 24곳(0.48)이다. 그래서 키 목록 판정(`demolish-<구역>.ndjson.gz`)은 확신할 때만 쓴다:

- `roof`: 지붕 확률 0.8 이상. `gone`: 확률 0.15 미만이고 2024 수치지도와 2025 GlobalBuildingAtlas 윤곽이 그 자리에 없다. 그 밖은 `unknown`.
- facts의 청량리 보류 건물 1,105채: roof 212, gone 174, unknown 719. label별 층화 표본 50채를 판정을 가리고 직접 열어 센 결과 roof 18채 중 14채가 지붕(정밀도 0.78), gone 22채 중 18채가 지붕 없음(0.82), unknown 10채는 맨땅 5·지붕 4·가리기 어려움 1. 표본의 실제 지붕 21채 중 roof가 14채(재현율 0.67), 실제 없음 26채 중 gone이 18채(0.69)다. 표는 `F/sources/roofs/demolish-cheongnyangni-check.json`에 있다.

## 지붕의 실제 색 (`roofcolor.py`)

`roofcolor.py --zone <구역> [--sheet N]`은 건물마다 윤곽을 1m(4화소) 들인 안쪽에서 그림자(건물 안 가장 밝은 쪽의 절반보다 어둡거나 0.18 미만)와 나무(황록색에 거친 무늬)를 뺀 화소의 가장 넓은 색과 그와 55 이상 떨어진 둘째 색을 낸다. 색 묶음의 중앙값을 쓰므로 평균처럼 섞여 깎이지 않는다. 항공 타일의 색 치우침은 타일마다 어두운 무채색(도로 아스팔트)과 밝은 무채색(흰 차선·흰 지붕)을 각각 회색으로 맞추는 채널별 배율과 더하기값(주변 8타일과 평균, 배율 0.88~1.12, 더하기값 ±15)으로 고친다. 청량리의 평균 보정은 배율 약 1.00, 더하기값 R +4, G -9.5, B +5로 초록 쏠림을 뺀다.

결과는 `F/sources/roofs/<구역>-colors.ndjson.gz`(건물키 `gis_buildings/<id>`, `dominant`·`second`의 `hex`(보정)·`rawHex`(원본)·`frac`, `shadowFrac`, `treeFrac`, `confidence`, `usable`)이고, shape가 읽는 `F/sources/roofs/<구역>.ndjson.gz`의 `rgb`를 같은 색으로 바꾼다(`meanRgb`는 옛 평균, `rgb2`는 둘째 색, `subtype`은 색 종류).

청량리 건물 53,375채 중 52,554채가 `usable`이다(`confidence` 0.35 이상, 맑은 화소 40개 이상). 대표색 분포(보정 후): 회색 50.6%, 녹색 17.9%, 파랑 16.9%, 흰색 6.1%, 갈색·적색 4.8%, 기타 3.6%(보정 전은 녹색 42.1%, 회색 27.4%). 평지붕으로 넘긴 43,458채의 분포는 회색 53.1%, 녹색 20.3%, 파랑 12.6%, 흰색 7.1%, 갈색·적색 2.5%, 기타 3.8%, 옥상 정원 0.4%다. 무작위 40채를 직접 열어 본 시트(`F/sources/roofs/colors-sample/`, 판정 `cheongnyangni-colors-check.json`): 35채는 윤곽 안이 지붕이고 색이 그림과 맞았다. 나머지 5채는 윤곽 안이 지붕이 아니라 땅·그림자였다(색은 그 땅의 색). 보정한 흰 지붕은 약간 분홍빛(#fff6fe)이고 초록 방수 지붕은 그림보다 조금 덜 선명하다.

## 의심 건물 목록 (`suspects.py`)

`suspects.py --zone <구역> [--max 2000] [--labels <눈 판정 ndjson>]`은 대장·수치지도·폐쇄 대장 어디에도 신호가 없는 헐린 건물을 찾는 첫 단계다. 순서는 모델이 의심 목록을 만들고, 눈 판정 담당이 한 채씩 보고, 그 판정이 근거가 되는 것이다. 구역의 항공 타일과 구역 장부(`zonecut.py`, `sources.py ledger`)가 있어야 한다. facts가 이미 헐림 후보나 교체로 올린 건물(`F/facts/replaced-<구역>.json`의 옛 키, `demolish-candidates-<구역>.ndjson.gz`)은 뺀다. 나머지 건물 전부에 지붕이 있을 확률(pRoof)을 구해 낮은 순서대로 `--max`채를 `F/sources/roofs/<구역>-presence-suspects.ndjson.gz`에 쓴다(key, pnu, a0, address, center, areaM2, pRoof, kind, ngii2024Cover, gba2025Cover, ring). 자동으로 빼지 않는다. 눈 판정 담당이 낸 `{key, label}`을 `--labels`로 주면 빈 땅·공사장·다른 건물·있음이 학습 예시로 더해져 모델이 다시 학습한다.

청량리: 지붕 있음 판정에 쓸 수 있는 건물 50,243채(facts가 올린 3,137채 제외) 중 pRoof 0.15 이하 2,000채. 모델 종류는 빈 땅 1,676, 다른 건물 316, 공사장 8이고, 2024·2025 건물 도형이 전혀 덮지 않는 건물이 910채다. pRoof 분포(0.1 단위): 0.0은 561, 0.1은 1,436, 0.2는 1,273, 0.3은 1,190, 0.4는 1,347, 0.5는 1,687, 0.6은 2,143, 0.7은 2,969, 0.8은 4,998, 0.9는 10,711, 1.0은 21,928채다. 눈 판정 담당(a4c496a9038f1cc17)에게 넘겼다.
