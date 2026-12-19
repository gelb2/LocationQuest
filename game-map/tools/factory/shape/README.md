# shape: 건물 모양 자동 결정

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · [병렬 작업 지침](../../../../.agents/team/BRIEF.md)

대조표(`F/facts/<조각>.json.gz`) 한 건에서 건물 설정(설계서 1.6)을 규칙으로 정한다. 같은 입력이면 같은 파일이 나온다. 설계는 `EDITOR-PLAN.md`의 5절, 1.6, 7.3, 20절이다. 설정의 정의와 검사는 `src/shared/buildings/`(공통 약속)를 불러 쓰고 여기에 복사해 두지 않는다. 병합 전에는 `SHARED_BUILDINGS=<폴더>`로 가리킨다.

```
cd game-map/tools/factory/shape
node index.mjs --zone cheongnyangni        # 구역의 조각 전부 (--tile <조각> 여러 번, --all, --out <폴더>)
node verify.mjs --zone cheongnyangni --rerun   # 설정 검사, 이웃 복사 일치, 차양·간판, 한옥 비율, 두 번 돌린 해시, 앞 실행과 비교 경고 (--accept: 이번 값을 새 기준으로)
node survey.mjs --zone cheongnyangni --json <파일>   # 외벽 분포, 실제 건물 종류와 맞대기, 이웃 반복 비율
node --test tests/shape.test.mjs
```

`F` = `game-map/.terrain-cache/seoul/factory`. 결과는 `F/shape/<조각>.json.gz`(설정), `<조각>.why.json.gz`(쓴 규칙), `summary-<구역>.json`이다.

## 실행기(run)에 연결

`run/modules.json`의 `shape` 항목에 아래 두 줄만 넣으면 된다(저장소 루트에서 부르는 형식이고 `{py}`는 쓰지 않는다).

```json
"cmd": ["node", "game-map/tools/factory/shape/index.mjs"],
"present": "game-map/tools/factory/shape/index.mjs"
```

- 실행기가 조각마다 `node …/index.mjs --tiles=<조각> --run <실행번호> --out <F/shape>`를 부른다. `--tiles`는 쉼표로 여러 조각도 받고, `--run`은 읽기만 하고 쓰지 않는다. 시험은 저장소 루트에서 `--tiles=-13_-3 --run r1 --out /tmp/x`로 했다.
- `LQ_FACTORY_CACHE`(없으면 `FACTORY_CACHE`)가 `.terrain-cache` 폴더다. 대조표는 `<캐시>/seoul/factory/facts/<조각>.json.gz`에서 읽고 명소 명단은 `…/landmarks/list.json`에서 읽는다.
- 출력은 `<out>/<조각>.json.gz`(실행기가 `outputs`로 보는 파일), `<조각>.why.json.gz`, `summary-<조각>.json`이다. 조각 파일에는 이웃에서 걸친 건물도 든다.
- 종료 코드: 0 정상, 1 설정 검사에 실패한 건물이 있음(조각 파일은 쓴다), 2 인자가 없거나 대조표가 없는 조각, 3 만드는 동안 대조표가 바뀜. 대조표가 없는 조각이 있으면 아무것도 쓰지 않는다.
- 입력 해시에는 `facts/<조각>.json.gz`와 이웃 조각의 대조표, 명소 명단이 든다. 설정 파일의 `inputs`에 이 해시들이 있어 이웃 대조표가 바뀌어도 다시 돌릴 때를 알 수 있다.
- 환경 변수 `LQ_FACTS_HASH`(실행기가 넘기는 대조표 해시)가 있으면 모든 결과 파일의 `inputs.LQ_FACTS_HASH`에 그대로 적는다. 끝났을 때 이번에 만든 조각들의 대조표를 다시 해시해 시작 때와 다르면 `summary-*.json`의 `factsChanged`에 조각을 적고 종료 코드 3으로 끝낸다(실행기는 실패로 본다).
- 구역 한 번에 돌릴 때는 `--zone <이름>`(조각 목록은 `places/<구역>-manifest.json`)이고 25조각에 약 10초다.
- 사후 검사는 `verify.mjs --zone <이름>`, 쏠림 검사는 `survey.mjs --zone <이름>`이다.

## 읽는 것

- 대조표: 그 조각과, 60m 안의 이웃 조각(14번 규칙과 단지 묶기). 읽은 파일의 해시는 설정 파일의 `inputs`에 남는다.
- 명소 명단 `F/landmarks/list.json`의 건물키. 든 건물은 `civic: "none"`.
- 지도 조각의 땅 높이·길 폭·건물 윤곽(elevation, mobility, structures). `F/layers/<조각>/`을 먼저 보고, 없으면 `LQ_TILES_DIRS`(실행기가 만든 `F/run/tiles/<구역>/public/tiles`)와 `public/cities/seoul/tiles`의 색인이 가리키는 파일을 읽는다. 없으면 기단·계단·길계수의 땅 항목을 0으로 두고 `why`의 `flags`에 `ground-unknown`, `road-unknown`을 적는다. 자료가 생긴 뒤 다시 돌리면 달라진다.
- 항공 사진 등으로 지붕 재료를 읽어 대조표의 `roof.material`이 채워지면 한옥으로 가정했던 건물(`hanok-roof-assumed`)을 다시 정한다. 기와가 아니라고 나오면 한옥에서 빠진다.

## 쓴 규칙

`why` 파일의 `facade`는 `<5.2의 줄>/<후보 안의 자리>`다. `1` OSM, `2` 대장 낱말, `3`~`13`, `14a` 이웃 투표(투표는 마감 계열만 정하고 외벽은 그 계열 안에서 건물마다 고른다), `14b` 상가 여부, `15` 갈래 밖 용도. 갈래를 나눈 줄: `10s` 역사, `10e` 역 출입구·역무, `7p` 주차장, `7g` 차고·정비, `8u` 대학, `13l` 2005년 전 숙박. 용도가 비었지만 구조나 연도가 있으면 상가 여부와 층수로 용도를 추정해 같은 줄에 `i`를 붙인다(`5i`, `13i`, `12i`). `roof`는 `r1` OSM 모양, `r2` 한옥(`r2a`는 지붕 재료 자료가 없어 가정), `r1r` 대장 등 대조표가 채택한 모양(검증 V4가 이 값과 견주므로 아래 재료 규칙보다 먼저 따른다), `r7` 현재 규칙(낡은 주택), 채택한 모양이 없을 때만 `r3` 기와(장단비), `r4` 슬레이트, `r5` 판넬·징크, `r6` 돔, 그 밖은 `r8` 평지붕. 오목한 윤곽의 hip은 flat으로 내리고 `!concave`를 붙인다. `entrance`는 `e1` 자동·회전문, `e2` 개방, `e3` 여닫이, `e4` 상가, `e5` 셔터, `e6` 필로티, `e7` 한옥 대문, `e8` 공공·업무 차양, `e9` 주택, `e10` 그 밖. 대조표의 입구 벽이 점에서 3m를 넘으면 가까운 벽으로 다시 잡고 `!moved`를 붙인다. `awning`은 `a1` 시장, `a2` 오래된 근생, `a0` 없음. `sign`은 `s1` 건물 이름 간판, `s0:shop-name` 같은 상호가 1층 가게에 있어 넣지 않음.

5절과 다르게 한 곳:

- 주택 4·5번 줄은 청량리 주택가 사진에서 센 비율로 후보 칸 수를 늘렸다. 근거와 사진은 `PHOTO-EVIDENCE.md`.
- 역·운수·자동차는 역사, 역 출입구·역무, 차고, 주차장으로 나눠 각자 후보를 둔다. 이름이나 용도 글에 역·차고·주차장·숙박·대학이 있으면 용도 칸이 비어도 빈 건물로 세지 않는다.
- 14번은 이웃의 외벽 번호를 베끼지 않는다. 계열(벽돌, 미장, 타일, 콘크리트, 석재, 금속, 유리, 단지형, 한옥)만 투표로 정한다.
- 놀이시설: 대조표 `x.venue`(건물이 든 OSM 이름 있는 면의 태그와 이름, 예 `tourism=theme_park`)의 태그가 theme_park·water_park·amusement·miniature_golf·attraction·zoo·aquarium이거나(박물관·미술관·놀이터 면은 뺀다), `x.planning`·`x.pois`에 유원지·놀이·테마파크·동물원이 들어 있으면 주택이 아닌 건물을 놀이시설로 읽는다. 외벽은 흰색·상아색 미장(`10a`), 지붕은 금속 재질에 밝은 색 여섯 가지 중 건물마다 하나이고, 실외기·창 차양·배관·옥상 물건은 없다. 종류는 면적 400㎡ 이상 승강장(큰 hip 지붕과 기둥), 60㎡ 이상이고 높이 9m 미만 상점 지붕(낮은 gable), 60㎡ 미만 키오스크(pyramid), 나머지 전시·공연(hip)이다. 구역 이름이 있으면 키오스크를 뺀 건물 정면 위쪽에 간판 띠 한 줄을 낸다. 건물키 목록은 쓰지 않는다. 자료에 `x.venue`가 없으면 일반 규칙으로 정한다.
- 주택 계열과 14번은 같은 외벽 번호라도 `facade.color`를 색상 ±5도·채도 ±10%·밝기 ±6%로 달리하고 마모를 ±1단계(1/15) 흔든다. 한옥과 같은 단지는 그대로 둔다.
- 대조표에서 값을 못 찾은 항목(`find`, 항목별 `state: 찾는 중`)과 자료 없이 이웃으로 정한 외벽은 `why`에 `state: "찾는 중"`과 `find`(항목 목록)로 남긴다. `summary-<구역>.json`의 `searching`에 항목별 건수가 있다. 값이 오면 다시 돌려 새로 정한다.

- `2h`: 목구조 2층 이하(공동주택 제외)는 용도와 관계없이 `hanok-plaster`(5.2는 단독주택만)이다. 지붕이 기와이거나 지붕 재료 자료가 없으면 한옥으로 읽고(자료가 없을 때는 `why.flags`에 `hanok-roof-assumed`와 `why.state: "찾는 중"`, `why.find`에 `roof`), 지붕이 평슬래브·금속·슬레이트 등 기와가 아니라고 대장이나 OSM이 적었으면 뺀다. 이웃에서 옮겨 온 지붕 값(`N`)과 현재 규칙(`k`)의 모양은 근거로 쓰지 않는다. 구조 글에 한식·한옥이 있으면 낱말 규칙(판넬 등)보다 먼저다. 지붕 재료 없이 가정한 건물과 기와가 아니라고 적혀 뺀 건물의 목록은 `F/shape/for-facts-hanok-<구역>.json`이다.
- 표에 없는 값: 마감별 낡음 계수 중 wood·hanok은 1.0, terracotta는 0.8, 용도 계수는 종교·문화 0.5, 의료 0.6, 노유자 0.9, 표에 없는 용도 1.0.
- 외벽 목록 7·28·30·49(`glass-light mosaic-blue render-gray glass-block`)는 5.2의 어느 줄에도 없었다. 7은 2000년 이후 근생·업무, 30은 주택과 교육, 28은 1990년대 전 근생과 2000~2012년 주택, 49는 2005년 전 숙박에 넣었다. 7과 30은 사진 근거가 있고 28과 49는 없다(`PHOTO-EVIDENCE.md`).

## 검사가 잡는 것

`verify.mjs`는 한옥 후보(목구조 2층 이하, 공동주택 아님, 기와이거나 지붕 재료 없음) 가운데 한옥 벽 비율이 0.97 아래면 실패로 끝낸다. 앞 실행(`F/shape/baseline-<구역>.json`)과 견줘 건물 수 5%, 규칙별 건수 25%(100채 넘게), 외벽 비율 2%포인트, 한옥 비율 0.02, 찾는 중 건수 25%가 바뀌면 `경고(앞 실행과 크게 다름)`를 stderr와 `warnings`에 낸다. 기준 파일이 없으면 이번 값을 기준으로 둔다.

## 약속

- 조각 파일에는 그 조각에 속한 건물(윤곽 상자의 가운데가 든 조각)과, 이웃 조각에서 걸쳐 들어온 건물이 함께 든다. 걸친 건물의 설정은 소속 조각에서 한 번 정한 것과 한 글자도 다르지 않다.
- 1층 차양은 `entrance.canopy`로 낸다. 시장(70%)과 1995년 전 5층 이하 근생(30%)에만 켜고 유리·고층·2000년 이후 건물은 `trims.hood: 0`도 낸다.
- 간판은 건물 이름 하나만 낸다. 1층 가게 이름과 같으면 내지 않는다(가게 간판은 지도가 낸다).
- `entrance.wall` · `at`는 지도 조각(structures 층)이 그리는 그 건물 윤곽의 변 번호와 그 변 위의 자리다. 번호 k는 `ring[k]→ring[k+1]`(0부터)이고 지도의 벽 번호(`ring[index-1]→ring[index]`)로는 k+1이다. 대조표 윤곽(`x.ring`)은 시작 꼭짓점이 달라 쓰지 않는다. 지도 조각이 아직 없거나 그 건물의 윤곽이 둘 이상이면 `wall`·`at`를 적지 않고(`type`·`steps`·`canopy`만) `why.entrance`에 `!no-wall`, `why.flags`에 `entrance-wall-unanchored`를 남긴다. 지도 조각이 다시 만들어지면 설정 파일 `inputs`의 `map/<조각>/structures` 해시가 달라지므로 shape를 다시 돌린다. 입구 점에서 가장 가까운 벽이 3m보다 멀면 `!far`가 붙는다.
