# verify: 완성된 메시를 원본과 대조하고, 틀리면 고쳐서 다시

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md)

설계는 `EDITOR-PLAN.md`의 1.9, 1.10, 7.4, 8절, 20절 1·8·15번, 21절이다. 건물 하나의 값을 대조표(`F/facts`)의 채택값과 비교하는 프로그램 하나가 서울 전체의 세 종류(자동 생성, 편집기 설정, 전용 모형)를 모두 본다. 구역 이름을 받지 않는다.

## 명령

```
cd game-map/tools/factory/verify
node cli.mjs --zone cheongnyangni --jobs 2 --run <실행 번호>      # 구역의 조각 전부
node cli.mjs --tiles -5_-5,-5_-4 [--keys <건물키,…>] [--limit N]   # 조각 지정
node cli.mjs … --out <폴더> --overrides <폴더>                      # 결과 폴더, 편집기가 덮어쓴 설정(발행 조각 형식, 건물마다 "o":1)
node selftest.mjs [--tile -5_-5]                                     # 일부러 틀리게 만든 건물이 모두 잡히고 고쳐지는지
node namsan.mjs [--golden <파일>]                                    # 남산의 기존 기대값이 같은 프로그램에서 나오는지
node --test legacy.test.mjs                                          # 남산 전용 검사를 옮긴 목록(legacy-map.json)과 옮긴 시험
```

무거운 실행은 `bash …/heavy.sh compute node cli.mjs …`로 부른다. `--jobs`는 2까지다. 종료 코드 0(끝남, 실패한 건물이 있어도 0), 1(프로그램이 깨짐).

## 읽는 것과 쓰는 것

| 읽는 것 | 자리 | 담당 |
| --- | --- | --- |
| 지도 조각의 건물 값(윤곽, 도형, 지붕) | `F/run/tiles/<구역>/public/tiles`, 없으면 `game-map/public/cities/seoul/tiles` | run, 지도 |
| 대조표 | `F/facts/<조각>.json.gz`. 건물의 채택값, `seen`, `x.ring`(원본 도형), 출입구 | facts |
| 모양 설정 | `F/shape/<조각>.json.gz`(1.6). `--overrides`가 있으면 그 설정을 합쳐 `o:1` | shape, store |
| 부품 모형 | `F/agents/models/<해시>.json`(1.7) | agents |
| 코드 모형 | `modelRegistry`(`world-real/building-use.js`). `{id, name, floors, doors, draw(parts, shells, ground)}` | mapuse |
| 명단, 판정 | `F/landmarks/list.json`, `F/agents/judgements.jsonl` | landmarks, agents |
| 부품 조립과 T1~T5 | `world-real/factory/`의 `buildParts`, `specFromRecord`, `inspectBuilding`, `partsModel` | materials |
| 설정을 건물 값에 거는 함수 | `mapped/building-settings.js`의 `applyBuildingSettings` | mapuse |
| 실제 사용 기록 | `F/run/use/<조각>.json`(1.10). 있으면 V8이 지도가 그린 값과 맞춘다 | run, 지도 |

쓰는 것은 `F/verify/` 아래뿐이다.

| 파일 | 내용 |
| --- | --- |
| `<조각>.json.gz` | 1.9의 결과. 건물마다 `by`, `checks`, `parts`, `triangles`, `attempts`, `state`. 더한 칸: `first`(처음 틀린 확인), `failed`, `fingerprint`(모형) |
| `<조각>.fixed.json.gz` | 고쳐서 통과한 설정(`state: 통과`)과, 통과하지 못한 건물의 가장 많이 통과한 설정. 건물키 → 1.6의 설정. 발행할 때 합친다 |
| `models/<해시>.json` | 검증이 값을 고쳐 새로 쓴 부품 모형(에이전트의 폴더는 건드리지 않는다) |
| `summary-<구역>.json` | 합계, 확인별 실패와 `skipped`, 문턱 파일의 해시 |

## 확인

| 번호 | 확인 | 일반 건물과 편집기 | 전용 모형 |
| --- | --- | --- | --- |
| V1 | 벽 끝 높이 | 채택 높이와 0.02m 이하. 벽 면(`wall`, `groundFloor`)의 가장 높은 곳 | 몸체 끝(벽 넓이 99%가 아래에 드는 높이)이 0.5m 또는 1% 이하 |
| V2 | 그려진 층수 | 위층 창 유리 줄 수 + 1이 채택 층수. 커튼월은 층띠 줄. 한 층 건물에 위층 벽이 있어도 실패. 위층 벽에 창 줄이 없으면 민무늬 벽 | 모형 파일의 층수가 채택 층수. 코드 모형은 등록표에 층수가 없으면 `skipped` |
| V3 | 윤곽 | 벽이 땅에 그리는 선분이 감은 안쪽과 원본 도형(`x.ring`)의 겹침 0.98 이상 | 0.90 이상이고 가운데 점 1.0m 안 |
| V4 | 지붕 | 위로 기운 면의 방향 수로 flat, shed, gable, hip, dome을 가른다. 채택 지붕과 같음(hanok은 gable·hip과 같은 묶음). 대조표에 지붕이 없으면 처음 받은 설정의 지붕 | 부품 모형은 `roof` op, 코드 모형은 면에서 |
| V5 | 입구 | 문(문 유리, 변의 `doors`)이 하나 이상. 출입구 자료(`e`,`o`)가 있으면 3m 안, 없으면 같은 벽 | 같음. 부품 모형은 `entrance` op, 코드 모형은 등록표의 `doors`, 없으면 `skipped` |
| V6 | 메시 | 좌표가 모두 유한한 수, 넓이 0인 삼각형 0 | 같음, 삼각형 60,000개 이하 |
| V7 | 설정 | 공통 약속의 `checkSettings` | 같음 |
| V8 | 종류 | `fallback`이 없음. 사용 기록이 있으면 지도가 그린 종류와 같음. 명소(building, gate)가 `auto`면 실패, `settings`는 판정 통과 기록이 있어야 통과 | 같음 |
| V9 | 모형의 모양 | — | 높이가 다른 부위가 둘 이상. 같은 `fingerprint`가 다른 건물에 있으면 실패(20절 15번) |
| M1 | 재질 | 벽 몸통의 마감이 기준 마감과 같음(대조표의 벽 재료, 없으면 설정의 마감). 한 층 건물은 `skipped` | — |
| T1~T5, T7 | 7.4 | materials의 `inspectBuilding`이 낸 문제를 번호별로 | — |
| F213 | 21.3 | 층수·높이·윤곽에 브이월드 값(0이 아님)이 있는데 채택 출처가 브이월드가 아니고 `other_building_on_parcel`도 아니면 검증하지 않고 facts로 돌려보낸다 | 같음 |

`ok: null`은 `skipped`다. 통과로도 실패로도 세지 않고 summary에 `skipped`로 센다.

## 고치기와 `뒤로 보냄`

처음 틀린 확인마다 아래 순서로 **건물 설정**의 값을 바꿔 다시 만들고 다시 잰다(`repair.mjs`). 대조표의 채택값은 읽기만 하고 바꾸는 길이 없다(20절 1번). 기준값은 처음 받은 설정에서 한 번 만들고 고치는 중에 따라 바뀌지 않는다.

| 이유 | 1차 | 2차 | 3차 |
| --- | --- | --- | --- |
| V1 | `facts.heightM` ← 채택 높이 | `roof.shape` ← flat | 없음(채택 높이를 다른 자료로 바꾸지 않는다) |
| V2 | `facts.floors` ← 채택 층수 | 창·창 간격 ← 규칙 | 없음 |
| V3 | `facts.outline` ← 채택한 원본 도형 | 조각의 윤곽 | 없음 |
| V4 | `roof.shape` ← 채택 지붕 | `roof.axis` ← 긴 변 | flat |
| V5 | `entrance` ← 출입구 자료의 벽 | 가장 긴 벽 | 없음 |
| V6 | 장식 ← 규칙 | 장식 제거 | `preset`만 |
| T1 T2 T7 | 덮어쓴 창·기단·1층·장식 ← 규칙 | 기단과 1층 마감 넣기 | 외벽 바꾸기 |
| T3 T4 T5 | `facade.bay` ← 1 | 0.8 | 미장 |
| V8 | 모형 등록표의 같은 건물 모형을 설정에 연결 | | |
| 부품 모형 V1~V5 | 모형 JSON의 값(높이, 층수, 윤곽 줄임, 지붕, 문)을 고쳐 새 해시로 | 모형을 빼고 일반 건물로 | |

같은 이유로 세 번 안 되면 가장 많은 확인을 통과한 설정을 `fixed`에 두고 `state: 뒤로 보냄`으로 끝낸다. 코드 모형과 V9는 고칠 값이 없어 `뒤로 보냄`이다(모형을 다시 만드는 일은 agents).

## 문턱

`thresholds.json` 한 파일에만 둔다. 결과 파일의 `inputs.thresholds`와 summary의 `thresholdsHash`에 해시가 남는다. 값을 느슨하게 바꾸면 audit이 이전 커밋과 견줘 실패로 낸다(20절 8번).

## 다른 담당과 맞닿는 자리(바뀌면 이 줄을 고친다)

- materials `buildParts`가 면마다 붙이는 부위 이름(`plinth groundFloor wall windows glass bands entrance eave roof parapet signs`)과 `report.edges[].doors`를 읽는다. `Soup.prototype.poly`에 기록기를 걸 뿐 materials의 코드는 고치지 않는다.
- `entrance`의 설정은 materials가 아직 읽지 않아 `spec.fronts`(문을 내는 벽)로 옮겨 넣는다(`engine.mjs`의 `bridged`, `mesh.mjs`의 `bridgeEntrance`). materials가 설정을 직접 읽게 되면 같은 값을 다시 쓰는 것이 된다.
- 설정의 `entrance.wall`은 지도 조각이 그리는 건물 윤곽(`item.ring`)의 변 번호, `at`은 그 변 위의 자리다(shape의 약속). 윤곽이 둘 이상이면 벽 번호가 없고 입구 점 검사만 한다.

## 청량리 실행(2026-12-19, `--zone cheongnyangni --jobs 2`)

| 항목 | 값 |
| --- | --- |
| 건물 | 55,147채(대조표의 건물과 같은 키, 조각 25개 모두 입력 해시가 현재 대조표와 같음), 1,023초 |
| 상태 | 통과 39,992, 뒤로 보냄 15,155, facts로 돌려보냄(21.3) 0 |
| 종류 | 자동 생성 55,147, 편집기 설정 0, 전용 모형 0(청량리에는 아직 모형이 없다. 모형 경로는 selftest가 본다) |
| 고쳐서 통과(설정 값을 바꿔 다시) | 2,485채. 결과는 `<조각>.fixed.json.gz` |
| 실패한 확인(건물 수) | V5 9,725, V4 3,564, V0 1,940, T3 266, T4 221, V2 238, V8 101, T1 98, V3 33, T7 38, T5 14, T2 3, V1 1, V6 1, V7 1 |
| `skipped` | M1 15,900(한 층 건물) |
| 명소(building, gate) | 102채 모두 `auto` → V8 실패. 모형이 올라올 때까지 `뒤로 보냄` |
| 기준값이 계산값인 건물 | 높이 34,461, 층수 4,727(대조표의 `F` `H` `x`) |

`selftest.mjs`: 틀린 건물 36채를 모두 잡고(첫 확인에서 틀린 번호가 나옴), 고칠 수 있는 32채는 고쳐서 통과, 고칠 수 없는 4채(코드 모형, 윤곽을 세운 상자, 등록표에 없는 모형, 21.3)는 `뒤로 보냄`, 맞는 모형 2개는 그대로 통과, 대조표가 바뀐 건물 0.

`namsan.mjs`(남산 교정이 바꾼 값 3,038채): 윤곽 2,754/2,759 같음, 높이 242/378, 층수 269/304. 다른 값은 거의 대조표의 계산값(`F` 109건)이나 이웃 동 값(`N`)과 교정값의 차이라 facts가 풀 일이다.

## 남산 교정값과 다른 건물(namsan.mjs, 교정이 높이를 바꾼 378채와 층수를 바꾼 304채)

남산 교정이 바꾼 값과 같은 메시가 나오는 건물은 높이 242채, 층수 269채다. 다른 높이 136채와 층수 35채의 이유는 아래와 같다. 건물별 표는 `F/verify/namsan-mismatch.tsv`다.

| 확인 | 이유 | 건물 수 | 넘길 곳 |
| --- | --- | ---: | --- |
| 높이 | 대조표의 채택값이 계산값 F(층수 × 층높이표 + 0.6)이고 브이월드 값이 비어 교정값과 어느 자료도 다름 | 108 | 교정표(교정값은 사람이 잰 값) |
| 높이 | 채택값이 이웃 동 값 N | 19 | 교정표 |
| 높이 | 채택값이 대장 표제부 r, 바닥 면적 추정 x | 4, 1 | 교정표 |
| 높이 | 교정값이 대조표가 버린 대장 값(7.7m)과 같음 | 1 | facts |
| 높이 | 채택값이 교정값과 같은데 층수와 맞지 않아 메시가 못 맞춤(층당 2m 이하) | 3 | facts의 층수 |
| 층수 | 채택값이 이웃 동 N 10, 수치지도 n 8, 대장 r 4, 상가정보 s 3 | 25 | 교정표 |
| 층수 | 교정값이 대조표가 버린 수치지도 n·대장 r과 같음 | 6 | facts |
| 층수 | 채택값이 교정값과 같은데 메시가 못 맞춤(수치지도 n 2, 바닥 면적 추정 x 2) | 4 | verify |

사람이 교정한 브이월드 값(`namsan-vworld.json` 64채)과 대조표의 채택값은 높이·층수 모두 64채가 같다. 교정값이 브이월드와 같은데 대조표가 다른 건물은 0이다. 이 64채 가운데 4채(`11140000099410`, `11170000096170`, `11170000098720`, `11170000140220`)는 층수와 높이가 층당 1.1~2.4m라 한쪽을 그릴 수 없어 V1이나 V2가 어긋난다.

## 남산 전용 검사를 옮기는 목록

`legacy-map.json`은 `verification/namsan`의 26개 파일마다 대신하는 확인, 시험, 지우는 조건, 맡을 모듈을 적는다. `legacy.test.mjs`가 목록이 파일을 빠짐없이 덮는지, 옛 높이 검사(교정 64채)와 윤곽 검사(교정 윤곽 2,759채)를 서울 전체 검증이 그대로 내는지 본다. 남산 검사 파일은 고치지 않는다.
