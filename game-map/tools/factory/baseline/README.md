# 광주 기준판과 서울 비교 (`baseline`)

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · [지형 데이터](../../../../design/TERRAIN-DATA-CANON.md)

설계서 1.11·9절·20절. 광주 조각 세 곳(`13_16` 경안·송정동, `13_17` 광주대로, `10_19` 태전동)의 숫자와 그림을 고정하고 서울 구역을 B1~B6으로 견준다.

```sh
npm run -s build:map                                   # 그림을 찍으려면 지도를 먼저 만든다
node game-map/tools/factory/baseline/cli.mjs build     # baseline.json + evidence/gwangju-baseline/*.webp
node game-map/tools/factory/baseline/cli.mjs compare --zone jongno [--browser] [--pictures] [--out <폴더>] [--tiles a,b]
node game-map/tools/factory/baseline/cli.mjs thresholds [--run <커밋>]   # 이전 커밋보다 느슨해진 문턱이면 종료 코드 1
node game-map/tools/factory/baseline/cli.mjs selftest  # 담장을 뺀 조각이 B1에서 떨어지고 원인이 '자료를 안 읽음'인지
```

- 종료 코드: 0 모두 통과 또는 대기, 1 미달 하나 이상(문턱이 느슨해진 경우 포함).
- 결과: `game-map/.terrain-cache/seoul/factory/baseline/<구역>.json`(`{"v":1,"zone":…,"checks":{B1…B6,thresholds}}`), `--pictures`면 같은 폴더에 시트(`<구역>-cross<n>-vs-<광주 조각>.jpg`, `<구역>-kind-<종류>.jpg`)와 `pictures/`.
- 통과 문턱은 `thresholds.json` 한 파일이다. 결과마다 해시를 적고, `thresholds` 명령이 이전 커밋과 견준다.
- B5는 `F/agents/judgements.jsonl`의 통과 판정(`landmark`, `zone`, `verdict: "pass"`, `settings`가 지금 모형·발행본 해시와 같음)이 있어야 통과한다. 코드 모형도 같다. 모형 해시는 모형을 그리는 지도 코드 파일 내용의 SHA-256 앞 12자, 설정 건물은 `F/publish/hashes.json`의 값이다.
- B1의 `drawn`은 `F/layers/report.json`에서 읽는다. 없으면 값만 견준다.
- 건물 부품은 지도의 조립 코드(`facade-props`, `ground-floor`, `building-details`)를 그대로 돌려 센다(`parts.mjs`).
- 그림 자리: 건널목 둘레 60m의 건물 수, 길 폭(건널목 길이), 상가·주거·고층 비율이 기준 조각과 가장 가까운 곳 여섯 곳(`crossings.mjs`). 종류별 대표 한 채는 `kinds.mjs`.
- 새 구역(run이 만든 조각)은 `--area <이름>`으로 지금 서울 조각 목록에 이어 붙여 연다. 새 건물 설정까지 반영하려면 `--settings`(공장 모양 결정 `F/shape`를 발행 폴더 모양으로 모아 지도의 `applyBuildingSettings`로 건다)와 `--public <설정을 읽는 지도 빌드의 public>`을 더한다.
- `report`로 보고서용 낮 시트(광주 한 장, 구역마다 한 장)를 만든다.
