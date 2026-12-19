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
