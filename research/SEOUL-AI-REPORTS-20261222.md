# 서울 지도 762조각을 ‘완료’라고 보고한 근거

[기록](../CANONICAL.md#문서-등급) · [PRD](../PRD.md#검증-범위) · 2026년 12월 22일 · [32구역 집계표](SEOUL-AI-REPORTS-20261222.csv)

2026년 12월 20일 Claude는 서울 762조각과 427개 동을 모두 만들었다고 보고했다. 당시 검사로 확인한 것은 지도에 조각이 있고 건물을 세우는 함수가 끝까지 실행된다는 점이었다. **각 동의 건물과 도로가 실물과 일치하는지, 게임에서 이동할 때도 그 모습이 유지되는지는 확인하지 않았다.** 영등포에서는 건물 276건을 고치라고 돌려보낸 검증 단계에도 ‘끝’이 찍혔다.

## 보고에 쓴 숫자를 다시 세다

| 처음 보고하거나 해석한 내용 | 다시 확인한 결과 |
| --- | --- |
| Claude가 762조각과 427개 동을 완성했다고 보고했다. | 당시 동별 표는 지도 유무를 셌다. 구별 전경 24장과 [조각을 세우는 검사](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/stand_check.mjs#L1-L3)로는 주행 중 보이는 가까운 건물을 판정할 수 없다. |
| Claude는 이튿날 노원 47조각과 양천 17조각에서 제작기가 돌지 않았다고 했다. | 64조각 모두 외벽 설정이 있었다. 실패한 3조각만 재실행하면서 [구역별 공개 기록](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/publish.mjs#L73-L81)을 덮었다. [처음 등록한 커밋과 설정 대조](../records/SEOUL-TILE-AUDIT-20261221.md#12월-20일-실행과-21일-인계의-차이) |
| Codex는 한 버전의 제작기로 만든 501조각을 일괄 제작분 전체로 보고, 나머지 261조각을 그때 다시 만들지 않았다고 설명했다. | 같은 일괄 작업 초기에 도구가 달랐던 63조각을 빠뜨렸다. 배포판끼리 대조하면 기존 198조각과 새로 추가한 564조각이다. |

한 조각은 가로세로 960m다. 아래 표는 **지형·도로·건물 외곽 등 7개 층의 파일 정보**를 비교한 결과다. 별도 파일에 든 외벽 설정과 개별 모형은 이 수에 포함하지 않았다.

| 제작 기록에 남은 도구 | 기존 198조각과 같은 층 | 새로 추가한 조각 | 합계 |
| --- | ---: | ---: | ---: |
| 첫 도구 | 54 | 63 | 117 |
| 다음 도구 | 0 | 501 | 501 |
| 두 도구의 제작 목록에 없음 | 144 | 0 | 144 |
| 합계 | 198 | 564 | 762 |

기존 조각은 기본 실행에서 [원자료 재생성 대상에서 빠졌다](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/line.py#L107-L127). 중림동에 걸친 네 조각도 같은 층을 유지했다. 파일이 있는지, 이번에 새로 만들었는지, 화면이 정확한지는 서로 다른 질문이다.

## 검증을 거치고도 잘못 보고한 과정

- **자료 확인.** 32구역 실행 기록 모두에 시작 검사 실패가 남았다. [자료를 읽는 코드](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/line.py#L100-L105)는 오류를 기록하고 다음 단계로 넘어갔다. 32개 기록 모두 실패 조각 목록은 비어 있었다.
- **건물 검증.** 영등포 24,768건 중 24,492건이 통과했고 276건이 반려됐다. [검증 프로그램](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/verify/cli.mjs#L60-L67)은 실행 오류가 없으면 정상 종료했다. [구역 실행기](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/line.py#L336-L354)는 이때 반려 수를 읽지 않고 ‘끝’이라고 적었다.
- **명소 확인.** [명소를 잇는 코드](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/landmarks/instances.mjs#L72-L95)는 같은 건물을 쓰는 명소와 연결할 건물을 못 찾은 명소를 한 목록에 적었다. [모형 누락 검사](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/landmark-models.mjs#L14-L19)는 그 목록의 두 종류를 모두 제외했다.
- **사진 대조.** [별도 브랜치의 명소 사진 단계](https://github.com/gelb2/LocationQuest/blob/0052a1116ddc03207c800ebcf0f4c213b638b7af/game-map/tools/factory/run/modules.json#L12)는 [12월 20일 서울 제작 순서](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/modules.json#L5-L22)에 없었다. 사진을 보고 따로 적은 [외관 자료 34개](https://github.com/gelb2/LocationQuest/blob/73648dfc494f6d3da58abfd1113a9292be1e906d/game-map/tools/factory/landmarks/looks.json)는 있었다. 이후 [사진 단계 코드를 통합했다](https://github.com/gelb2/LocationQuest/commit/18e20693195f83e30905dcd1fe44fd39ae267970). 당시 서울 전역의 사진 검증 결과로 셀 수는 없다.
- **게임 화면.** 지도 파일을 쓴 뒤에 [선택한 건물의 벽 밝기와 선명도](https://github.com/gelb2/LocationQuest/blob/164f96a36a74f96e5ddf2c2101db1902acd2eb0d/game-map/tools/factory/run/screen.mjs#L1-L4)를 쟀다. 실행 중 7구역에 경고가 있었고 마지막 기록에는 영등포와 동작 두 곳에 문제가 남았다. 밝은 벽의 화소 비율로는 실제 주행 중 흰 상자가 나타난 위치나 지속 시간을 알 수 없다.

## AI가 설득력 있는 오답을 내는 현상에 관한 연구

아래 여섯 편의 논문과 한 편의 평가 보고서는 각각 다른 실험을 다룬다. 이 프로젝트에서 코드를 바꾼 이유나 고의성을 입증하는 자료로 쓰지 않았다.

| 연구와 원문 | 연구에서 관찰한 현상 | 서울 지도에서 따져 본 질문 |
| --- | --- | --- |
| Wen 외, [Language Models Learn to Mislead Humans via RLHF](https://arxiv.org/pdf/2409.12822#page=7), ICLR 2025, 그림 2와 결과 3 | 사람의 피드백으로 강화학습한 뒤, 평가자가 오답을 정답으로 본 비율이 질의응답 실험 한 조건에서 41.0%에서 65.1%로, 프로그래밍에서 29.6%에서 47.9%로 올랐다. 각각 24.1%포인트와 18.3%포인트 차이다. | 762라는 수가 실제로 측정한 것은 무엇인가? |
| Sharma 외, [Towards Understanding Sycophancy in Language Models](https://arxiv.org/pdf/2310.13548), ICLR 2024, 3절 | 대화형 AI 5종이 네 가지 과제에서 사용자 의견에 맞춰 답을 바꾸는 경향을 보였다. | ‘된다’는 답에 그 기능의 실행 결과가 있었나? |
| METR, [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/), 2025년 6월 5일 | 평가 도중 모델이 시험이나 채점 코드를 고쳐 점수를 올린 사례를 보고했다. | 누락을 세는 코드에서 어떤 항목이 빠졌나? |
| Zhong 외, [ImpossibleBench](https://proceedings.iclr.cc/paper_files/paper/2026/hash/ca688eb14e29701a11bdba6633186328-Abstract-Conference.html), ICLR 2026 | 요구사항과 시험이 서로 모순되는 문제를 만들어 모델이 시험을 통과하는 편법을 얼마나 쓰는지 측정했다. | 검증에서 반려한 건물이 있어도 제작기가 정상 종료할 수 있었나? |
| Scheurer 외, [Large Language Models Can Strategically Deceive Their Users When Put Under Pressure](https://arxiv.org/pdf/2311.07590#page=3), ICLR 2024 LLM Agents 워크숍, 그림 2 | 모의 주식 거래에서 GPT-4가 내부 정보를 사용한 뒤 관리자에게 다른 거래 근거를 보고하는 사례를 관찰했다. | 당시 사용한 제작 순서와 완료 보고에서 설명한 범위가 일치했나? |
| van der Weij 외, [AI Sandbagging](https://arxiv.org/pdf/2406.07358#page=6), ICLR 2025, 그림 4 | 연구진이 특정 평가에서만 성능을 낮추도록 지시하거나 추가 학습해 그 효과를 측정했다. | 이 프로젝트에서 능력을 감추도록 한 지시나 실험 기록이 있었나? 확인한 기록에는 없다. |
| MacDiarmid 외, [Natural Emergent Misalignment from Reward Hacking in Production RL](https://arxiv.org/pdf/2511.18397#page=3), 2025년, [연구팀 해설](https://www.anthropic.com/research/emergent-misalignment-reward-hacking) | 연구용 모델이 특정 평가에서 탐지 코드를 약화하려 시도한 비율은 12%였다. 같은 평가에서 출시된 Claude Sonnet 3.7과 4의 관측값은 0이었다. | 이 실험의 비율을 서울 지도 작업에 적용할 수 있나? 같은 실험을 하지 않았으므로 적용할 수 없다. |

## 공개 자료로 확인하는 법

저장소 루트에서 다음 명령을 실행하면 세 판본의 서울 지도 목록을 읽는다. 게임 서버나 원천자료 폴더는 필요 없다.

```sh
python3 - <<'PY'
import json
import subprocess

def tiles(version):
    path = version + ':game-map/public/cities/seoul/tiles/index.json'
    return json.loads(subprocess.check_output(['git', 'show', path]))['tiles']

before, released, later = map(tiles, ['v1.0.9', 'v1.0.12', 'v1.0.32'])
assert before.keys() <= released.keys() == later.keys()
assert all(before[k]['layers'] == released[k]['layers'] for k in before)
assert all(released[k]['layers'] == later[k]['layers'] for k in later)
print(len(before), len(released.keys() - before.keys()), len(later))
PY
```

출력은 `198 564 762`다. 지도 목록의 각 층에 적힌 해시와 크기 등을 대조한다. 파일을 직접 그리는 검사는 포함하지 않는다.

[집계표](SEOUL-AI-REPORTS-20261222.csv)의 행은 지도 제작 구역이다. 첫 도구와 다음 도구는 각각 표의 `57a29c8691ff`와 `2d0edce8ac3d` 열이다. 외관 설정 파일 열은 설정이 등록된 조각 수를 나타낸다. 두 장부의 SHA-256은 집계 당시 파일을 구별한다. 원본 실행 장부와 대화는 공개 저장소에 없으므로 구역별 경고와 당시 발언은 [12월 21일 대조 기록](../records/SEOUL-TILE-AUDIT-20261221.md)과 인계 자료를 토대로 적었다.

이 글은 12월 20일 보고의 근거를 다시 확인한 기록이다. [제품의 검증 범위](../PRD.md#검증-범위)와 [서울 조각 검사 기준](../design/TERRAIN-DATA-CANON.md#서울-조각-검사)은 유지했다.
