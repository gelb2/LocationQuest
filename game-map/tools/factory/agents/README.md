# agents: 명소 제작·판정 에이전트 실행기

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md)

설계 10.4~10.6, 20절(6·7·13·15·16번), 21절을 구현한다. 외부 LLM API를 부르지 않고 이 맥에 설치된 Claude Code를 `claude -p`로 부른다. 모델과 한도와 지시문에 넣는 문서는 모두 `config.json`에 있다(만들기 sonnet, 판정 opus).

## 한 바퀴

0. 기존 모형 점검(설계 22절). `revive/inventory.json`(없으면 만들기를 막고 revive 앞으로 작업 지시)에서 이 건물의 기존 모형을 찾는다. 장부 판정이 `새로`면 새로 만들고, `그대로`이면서 `photo`가 있으면 그대로 쓰고, 그 밖의 값(`정본 일치, 사진 대기`, `고쳐서`, 빈 값)은 사진과 같은 방향으로 찍어 판정해 그대로·고쳐서·새로를 정한다. 틀린 항목이 열 개 가운데 절반을 넘을 때만 새로 만든다. 결과는 `F/agents/inventory-verdicts.jsonl`.
1. 건물 장부 검사. 빈칸이나 반려가 있으면 만들기를 부르지 않고 `F/agents/orders/<명소>.json`에 작업 지시를 쓰고 끝낸다(설계 21, 21.1).
2. 쓸 수 있는 사진 확인(같은 건물 확인, 시선, 옛 모습 아님). 없으면 `사진 없음`으로 대기.
3. 설정 만들기(sonnet). 지시문에 `config.json`의 문서 본문(threejs 스킬 다섯, 환경 스킬, 설계 7절·1.6·5.1, ASSET-BUILD-CANON 10~47줄·56~109줄, THREEJS-ART-PRODUCTION-CANON 두 절)과 그 명소의 장부·대조표·자동 설정·사진 목록을 프로그램이 이어 붙인다. 문서 이름과 해시, 사진과 대조표 파일 해시는 `calls.jsonl`에 남는다.
4. 설계 1.6 검사(store의 `contract.mjs`)를 통과해야 찍는다. 못 통과하면 검사 이유를 다음 지시문에 넣어 다시 만든다(판정 호출은 쓰지 않는다).
5. `lib/shoot.mjs`로 사진과 같은 방위·화각으로 찍는다(브라우저는 `heavy.sh browser`로만). closeups.mjs의 사진 대조 줄과 같은 구도·같은 시트이고 카메라 자리를 찾기 전에 대상 가까이로 옮겨 조각이 지어지길 기다리는 단계가 더해졌다. `LQ_CAPTURE=closeups`이면 closeups.mjs를 `--list --settings --public`으로 그대로 부른다.
6. 실물 사진과 우리 화면(한낮·노을, 근접·중거리)을 나란히 놓은 그림, 사진·우리 화면 낱장을 만든다(파일마다 SHA-256).
7. 다른 호출(opus)이 판정한다. 작업 폴더에는 비교 그림, 사진, 대조표만 있고 만든 쪽의 설명은 없다. 판정자가 쓴 `verdict`는 믿지 않고 프로그램이 다시 센다: 같은 건물(근거 둘 이상, 시선이 먼저 닿음)과 열 항목(audit/rubric.json의 아홉 id `identity form proportion windows materials ground roof signs surroundings`와 `direction`)이 모두 맞아야 통과.
8. 틀린 항목의 `change`를 다음 지시문에 넣고 다시 만든다. 설정으로 3번(`settingsRounds`), 부품 모형으로 3번(`modelRounds`). 부품 모형 단계는 `capture.partsModelsInMap`이 true일 때만 돈다(지도가 부품 모형을 그리게 되면 켠다). 끝까지 통과 못 하면 가장 많이 맞은 모습을 `state.best`에 두고 `deferred`로 끝낸다.
9. 틀린 그림 판정(`traps`, 20절 7번): 옆 건물 사진, 민무늬 벽, 한 층 모자란 건물을 같은 판정자에게 보인다. 하나라도 합격시키면 그 실행의 판정은 무효(`F/agents/traps/<구역>.json`의 `valid:false`).

## 찾기와 사진 확인

`cli.mjs find`가 WebSearch·WebFetch만 가진 호출(sonnet)로 4~7단계 사진 주소를 찾고, landmarks의 `download`로 받고(robots.txt, 머리 바이트, 20MB), 받은 사진마다 다른 호출(opus, Read)이 같은 건물인지 열어 본 뒤 `register_found.py`로 landmarks 장부(references.json, searches.jsonl)에 단계 순서대로 올린다. `recheck-photos`는 같은 건물 확인이 ok가 아닌 사진을 지도 근거(둘레 큰 건물의 이름·방위·거리)를 주고 다시 열어 본다. `주소` 근거는 사진에 읽히는 주소 표지나, 출처 쪽 제목·설명이 이 건물 이름을 적고 사진 속 모양과 맞는 경우다.

## 시험 입력

실제 장부가 막힌 채로는 만들기를 부르지 않는다. 그 뒤의 한 바퀴를 돌려 보려면 `test/fixtures.mjs`가 막힌 줄을 대조표 값으로 채운 시험 장부와 빈 기존 모형 장부를 만들고, `LQ_DOSSIER`·`LQ_INVENTORY`로 가리킨다. 같은 건물 근거 수는 기본 2이고 `LQ_MIN_CUES`로 낮출 수 있다. 시험 장부나 낮춘 근거 수로 돈 실행은 `landmarks/<명소>/state.json`의 `dossierFrom`·`inventoryFrom`·`relaxedCues`에 남는다.

## 순위(landmarks가 명단에 붙인다)

`rank` 1은 사진 대조와 전용 모형까지 통과할 때까지 되풀이한다(설정 3번 → 부품 모형 3번 → 같은 순위를 `rank1Laps`번까지 다시). 1순위가 끝나기 전에는 2순위로 가지 않는다. 2순위는 설정값 맞추기(설정 3번, 통과 못 하면 `deferred`), 3순위는 자동 설정과 이름 간판이라 호출하지 않는다(`auto`). 남은 곳은 `queued`로 대기열에 두고 `state.json`의 `remaining`에 센다. `rank` 필드가 없으면 명소는 1, 주요는 2.

## 명령

```sh
node game-map/tools/factory/agents/cli.mjs ledger --zone cheongnyangni [--id <명소>]
node game-map/tools/factory/agents/cli.mjs prompt --role make-settings --zone cheongnyangni --id cheongnyangni-peace-hall   # 호출 없이 지시문 구성만 확인
node game-map/tools/factory/agents/cli.mjs lap    --zone cheongnyangni --id cheongnyangni-peace-hall --max-calls 30 --tag c3-test --traps
node game-map/tools/factory/agents/cli.mjs traps  --zone cheongnyangni --id cheongnyangni-peace-hall --max-calls 30 --tag c3-test
node game-map/tools/factory/agents/cli.mjs run    --zone cheongnyangni            # 구역의 명소 전부(한도는 config.json)
node game-map/tools/factory/agents/cli.mjs calls
node --test game-map/tools/factory/agents/test/agents.test.mjs
```

종료 코드: 0 통과나 뒤로 보냄, 3 작업 지시로 돌아감·대기·오류, 4 틀린 그림 판정 무효.

## 파일

| 파일 | 내용 |
| --- | --- |
| `F/agents/calls.jsonl` | 호출마다 `start` 줄(번호, 역할, 모델, 지시문 해시, 문서·파일 해시)과 `end` 줄(걸린 시간, 비용, 오류) |
| `F/agents/judgements.jsonl` | 설계 1.12의 판정 줄. `images`에 사진·우리 화면·광주 그림의 경로와 해시를 따로 둔다. `trap`이 있으면 일부러 틀린 그림 |
| `F/agents/state.json` | 실행기가 읽는 `{remaining, resumeAt, reason}` |
| `F/agents/landmarks/<명소>/` | 회차별 만든 결과, 판정 결과, 발행 폴더, 찍은 그림, 비교 그림 |
| `F/agents/final/<명소>.json` | 통과한 설정이나 모형, 쓴 자료·안 쓴 자료, 만든 호출과 판정 호출 번호 |
| `F/agents/orders/<명소>.json` | 장부가 막혀 담당 모듈로 돌아간 작업 지시 |
| `F/agents/traps/<구역>.json` | 틀린 그림 판정 결과 |

사용량 한도 오류는 그 명소를 `waiting`(`resumeAt`은 60분 뒤)으로 두고 끝낸다. 5시간에 60번(`agentCallsPerWindow`)을 넘으면 같은 방식이다. 동시에 도는 호출은 `F/agents/slots/`의 칸 2개로 센다.

## 아직 이 실행기에 없는 것

- 실행기가 부르는 `recheck --job`, `fix --job`, `apply --job`, `assign --orders`, `empty --tasks`, `--skip` 입구.
- 광주 기준판·남산 디오라마 비교(`against: gwangju | floor`)는 `baseline`이 그림을 낼 때 같은 판정 함수를 부른다.
