# 서울 건물 자동 제작기

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../../PRD.md) · 정본: [지형 데이터와 렌더러 인계](../../../design/TERRAIN-DATA-CANON.md)

[서울 명소 사진 출처와 복구](../../../SOURCE-INDEX.md#서울-명소-사진)

`npm run factory -- run --zone gangnam`으로 강남 구역의 자료를 읽어 지도에 넣는다. 기본 실행과 7단계 검사는 로컬 자료를 쓴다. 외부 Claude를 쓰도록 별도 요청받은 실행에서만 `LQ_FACTORY_ALLOW_CLAUDE=1`을 설정한다. 검사 결과는 실행 여부와 통과·실패를 기록한다.

서울 762조각은 관광지 8곳과 나머지 구역 24개에 속한다. 2026년 12월 20일 양천과 노원을 다시 만들면서 공개 기록에 698조각만 남았고, 당시 커밋에서는 762조각의 설정 파일을 확인했다. [서울 조각 검사](../../../records/SEOUL-TILE-AUDIT-20261221.md) · [2026-12-19 경위서](../../../records/INCIDENT-SEOUL-FACTORY-20261219.md)

```
npm run factory -- run --zone gangnam            # 자료 읽기부터 지도에 넣기까지
npm run factory -- run --zone gangnam,jongno     # 구역 여럿을 나란히. 지도에 넣기와 빌드는 모아서 한 번
npm run factory -- run --zone gangnam --failed   # 앞 실행에서 안 된 조각만
npm run factory -- run --zone gangnam --fresh    # 조각을 원자료에서 다시 만든다
```

작업 복제본에서는 `LQ_FACTORY_CACHE`에 본 폴더의 `game-map/.terrain-cache`를 준다.

| 차례 | 하는 일 | 파일 |
| --- | --- | --- |
| 자료 읽기 | 자료 등록부와 다른 파일이 있거나 검사가 실패하면 결과표에 적고 해당 구역의 생성과 지도 반영을 중단한다 | `sources/sources.py scan` |
| 조각 | 지도에 서 있는 조각은 그대로 쓴다. 없는 조각은 원자료에서 만들고 층을 합쳐 묶는다 | [line.py](run/line.py), [tiles.py](run/tiles.py), `layers/run_set.sh` |
| 대조표 | 원본의 SHA-256을 등록부와 대조한다. 이웃을 포함해 조각 번호나 원본 판본이 다르거나 읽을 수 없는 표를 다시 만든다. 원본 판본이 달라지면 먼저 `python -m facts prepare`로 색인을 갱신한다 | `facts` |
| 확인해 고친 값 | 다시 대조해 고친 건물을 걸고, 해체를 마친 정비구역의 건물·담·나무·골목과 길 밖까지 덮은 횡단보도 면을 빼고 터를 놓는다 | [corrections.mjs](run/corrections.mjs), [corrections.json](run/corrections.json) |
| 지도에 맞추기 | 대조표에 없는 지도 건물의 줄을 만들고, 지도가 대장에서 읽은 층수·높이를 어림값이 덮지 않게 한다 | [standing.py](run/standing.py) |
| 지붕색 | 브이월드 항공 사진에서 건물별 지붕색을 잰다. 그늘 때문에 잴 수 없으면 주변 측정값을 이용한다. 건물 위의 사진이 없거나 깨지면 실패한다 | [rooftone.py](sources/rooftone.py) |
| 외벽 설정 | 외벽·창·1층·지붕·입구를 정한다 | `shape` |
| 겉모습 검사와 고침 | 벽돌 구조인데 벽돌 벽이 모자란 조각, 흰 벽에 쏠린 조각, 옆집과 같은 외벽, 항공 사진과 다른 지붕을 세고 고친다 | `shape/look.mjs`, [기준](shape/look-reference.json) |
| 검증 | 건물을 세워 보고 틀린 설정을 고친다 | `verify` |
| 명소 번호 잇기 | 명단에서 구역의 명소를 읽어 건물번호를 바로잡는다 | `landmarks/join_keys.py` |
| 명소 사진 대조 | 저장한 사진과 실물 대조 기록이 이번 모형과 일치해야 한다. 기본 실행에서는 새 사진을 수집하지 않는다 | [audit.mjs](looks/audit.mjs), [proof.mjs](looks/proof.mjs) |
| 명소 잇기와 모형 | 이름·용도·층수·거리가 맞는 건물에만 모형과 간판을 단다. 맞는 건물이나 모형이 없는 명소가 남으면 구역 반영을 중단한다 | [linking.mjs](landmarks/linking.mjs), [instances.mjs](landmarks/instances.mjs) |
| 지도에 넣기 | [원본 대조](sources/publish_inputs.py) 뒤 지도 밖에서 모든 설정을 다시 조립한다. 성공한 구역만 [공개 목록에 반영](run/publication.mjs)한다 | [publish.mjs](run/publish.mjs), [standing.mjs](run/standing.mjs) |
| 명소 묶음 잇기 | 구역을 다시 발행하지 않고 묶음 목록(`models/links/<묶음>.json`)의 건물만 바꾼다. 공용 모형은 종류와 간판을, 전용 모형은 `models/json`의 모형을 잇는다. `from`이 null인 줄은 모형이 없는 건물에 공용 모형을 세우고, `type`이 null인 줄은 잘못 이은 건물에서 공용 모형을 뗀다. 한 모형이 옆 건물까지 대신하면 목록의 `hide`에 적고 absorb.py로 합친 윤곽(`outline`)을 먼저 만든다. 가린 건물은 합친 윤곽 안에 90% 넘게 들어가야 한다. 한 모형의 동 사이 틈이 3m보다 넓으면 그 줄의 `close`(메울 틈의 절반, m)를 적는다. 떨어져 선 건물을 한 모형으로 묶으면 전투에서 한 동을 전차가 뚫고 지나가거나 한 동을 맞혀도 둘이 함께 무너진다. 이런 건물은 모형을 나눈다. `<묶음>-next.json`은 아직 잇지 않는 모형의 대기 목록이다. 옛 건물이 헐리고 새로 지은 건물은 `foot`을 적고 모형의 발자국을 `outline`으로 쓰며, absorb.py가 바꾸지 않는다 | [link-models.mjs](run/link-models.mjs), [absorb.py](run/absorb.py), [시험](run/link-models.test.mjs) |
| 구역 목록과 동 이름 | 새 구역을 목록에 넣고 동 이름을 다시 적는다 | [names.py](run/names.py) |
| 고가도로와 다리 | [viaducts.py](../geography/viaducts.py)([정본](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)) | |
| 지도에 실린 것 확인 | 조각마다 설정 없는 건물이 0인지, 파일 해시가 목록과 같은지, 지도와 같은 함수로 세웠을 때 건물이 다 서는지 본다 | [line.py](run/line.py), [stand_check.mjs](run/stand_check.mjs) |
| 화면 검사 | 지도를 빌드해 길가 벽의 선명도·결·밝은 화소 비율을 [운영판의 기준](run/look-baseline.json)과 견준다. 건물이 있어도 벽을 재지 못하거나 기준에 미달하면 실패한다 | [screen.mjs](run/screen.mjs) |

여러 구역을 주면 조각부터 명소까지는 구역끼리 나란히 돌고, 저장소 파일을 함께 고치는 지도에 넣기·구역 목록·고가도로와 지도 빌드는 모아서 한 번만 한다. 같은 빌드에서 구역별로 화면을 찍는다. 구역 검사 중에는 서울 전체가 사용하는 [공용 벽 설정](../../src/world-real/factory/wall-look.json)을 바꾸지 않는다. 나란히 돌릴 구역 수는 남은 메모리로 정하며 12%는 비워 둔다. 같은 폴더로 나가는 `build:map`은 잠금이 있어 뒤의 것이 기다린다.

시작할 때 [precheck.py](run/precheck.py)가 `game-map/tools`와 `game-map/src`의 자바스크립트와 파이썬에서 정의 안 된 이름을 찾는다. 하나라도 있으면 종료 코드 2로 끝나고 구역을 시작하지 않는다.

차례는 [modules.json](run/modules.json)의 `line`에 있다. 묶음으로 실행한 단계가 실패하면 조각별로 재시도한다. 하나씩 통과해도 전체 묶음이 실패하면 지도에 넣지 않는다. 모양 설정은 세 번까지 고치고 남은 항목을 장부의 `left`에 적는다. 지도 반영 전 실패가 한 건이라도 남으면 그 구역의 반영을 멈춘다. 반영 뒤에는 지도와 화면이 모두 통과해야 종료 코드가 0이다.

구역 잠금을 얻은 뒤에만 기존 장부와 로그를 `F/run/line/before`에 보존하고 실행을 시작한다. `--failed`는 실패한 조각, 검사에서 남은 조각, 누락되거나 중단된 조각을 다시 만든다. 화면 실패처럼 범위가 구역 전체이거나 성공 기록을 확인할 수 없으면 구역 전체를 검사한다.

지붕색 측정은 기본으로 `F/sources/downloads/vworld-18`의 원본을 읽는다. `LQ_FACTORY_FETCH_AERIAL=1`로 실행하면 없는 사진을 브이월드에서 받는다. 대조표, 사용한 사진, 계산 코드의 SHA-256과 기존 결과를 대조하고 바뀐 값이 있으면 다시 측정한다.

명소 모형은 가까이서 볼 때와 멀리서 볼 때 모두 세운다. 통과한 구역만 폴더와 연결 기록을 함께 교체한다. 이전 판은 `F/landmarks/models/before`에 남긴다.

일부 조각만 반영할 때는 새 설정과 기존 공개 기록을 [함께 검사](run/publication.test.mjs)한다. 이전 목록은 `F/run/published-history`에, 원본 파일 해시와 완성된 판의 조각별 시험 기록은 `F/run/published-checks`에 둔다. 구역의 `F/run/published/<구역>.json`에서 `tiles`는 유지한 조각을 포함한 목록이고 `updatedTiles`는 이번에 반영한 조각이다. `settings`는 건물 번호별 설정 해시다. 기존 목록에 없던 조각은 직접 반영할 때까지 과거 실적으로 추가하지 않는다.

장부는 `F/run/line/<구역>.json`이다. 조각마다 외벽을 정한 단계(OSM 재료·색, 대장 낱말, 용도·구조·연도·층수, 용도 어림, 둘레 60m 투표, 상가 여부), 층수와 높이의 출처, 지도 값으로 채운 건물 수, 검사에서 남은 문제가 있다. 구역의 조각은 [zone-tiles.json](../../geodata/cities/seoul/zone-tiles.json)이 정하고, 거기 없는 구역은 자료 목록의 5×5칸이다.

지도에 서 있는 조각에서 손으로 만든 모형이 선 건물과 한옥은 설정에 `keep`을 달아 손대지 않는다. 남산 측량으로 높이나 윤곽을 고친 건물은 외벽과 1층만 받는다.

건물 몇 채를 고칠 때는 [원본에서 후보 만들기](run/source_stage.py)에 현재 지도 폴더, 새 시험 폴더, 조각별 건물 번호와 수정 종류를 적은 목록, 이전 대조표를 준다. [좌표 포장](run/pack-repairs.mjs)은 건물 층만 바꾼다. 다른 층은 현재 목록에 있는 원본과 게임 좌표를 대조하고 그대로 복사한다. 같은 폴더에 남은 이전 판은 섞지 않는다. 모양과 검사를 다시 실행한 뒤 [선택한 건물 대조](run/verified-repairs.mjs)가 입력 해시, 검사 결과, 실제 게임에서 세울 도형과 범위 밖 건물을 확인한다. 이 단계의 결과는 시험 폴더에 둔다.

자료를 다시 대조해 고친 건물과 해체를 마친 정비구역은 [corrections.json](run/corrections.json)에 있다. "확인해 고친 값" 단계가 조각에 걸고 지도에 넣기가 설정에 건다([청량리 구역 건물](../../../design/landmarks/CHEONGNYANGNI-CANON.md)).

명소 모형은 지도를 빌드할 때 [미리 세워](../bake-landmarks.mjs) `buildings/meshes/`에 둔다. 값은 브라우저가 세워 GPU에 올리는 것과 바이트까지 같고, 다르면 빌드가 멈춘다. 설정을 바꾼 초안은 지문이 달라 브라우저가 그 자리에서 세운다.

일곱 단계 검사 실행(`run --modules real`)은 [runner.py](run/runner.py), 서버 기록은 `store`, 지도 연결 확인은 `mapuse`·`draw`에 있다.
