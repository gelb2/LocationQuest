# 빌드 정리 도구

[안내](../../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-06](../../PRD.md#첫-시험-범위) · 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)

저장소 본체와 모든 작업 사본을 합쳐 앞선 치트·테스트·정식 빌드를 지우고 종류마다 최신 정상판 하나를 남긴다. 저장소의 아무 작업 사본에서나 실행한다.

| 명령 | 하는 일 |
| --- | --- |
| `npm run clean:builds` | 지울 것, 건너뛸 것, 남길 것과 예상 절약량을 표로 보여 준다. 파일을 쓰거나 지우지 않는다 |
| `npm run clean:builds -- --apply` | 지우고 예상 절약량과 정리 전후의 실제 빈 공간을 따로 적는다. `--why=까닭`은 기록에 남고, `--after=새 빌드`는 그 빌드를 만든 뒤에 이미 정리했으면 그대로 끝낸다 |
| `npm run clean:builds -- --left` | 지울 것을 한 줄씩 적고 끝 코드 3으로 끝난다. 없으면 0이다 |

`--apply`가 `.clean-builds-left.`로 시작하는 경로를 알리면 지우는 동안 새 파일이 생긴 것이다. 그 안의 파일을 확인해 옮긴 뒤 폴더를 직접 지운다. 다음 정리는 이 폴더를 찾지 않는다.

| 파일 | 맡은 일 |
| --- | --- |
| [`places.mjs`](places.mjs) | 빌드를 찾는 자리의 표, 빌드가 만드는 이름, 앱 식별자 맞추기 |
| [`find.mjs`](find.mjs) | 표의 자리에서 빌드를 찾아 치트·테스트·정식, 식별자, 만든 시각 읽기. 출처를 모르는 것은 까닭을 적고 넘기기 |
| [`choose.mjs`](choose.mjs) | 남김, 지움, 건너뜀을 정하기 |
| [`keep.mjs`](keep.mjs) | 보존 목록과, 그 기한을 판단할 운영 판 번호 읽기 |
| [`busy.mjs`](busy.mjs) · [빌드 도구 이름](builders.json) | 열린 파일, 도는 빌드, 켜 둔 서버 보기 |
| [`sizes.mjs`](sizes.mjs) · [`sizes.py`](sizes.py) | APFS 사본이 나눠 쓰는 내용을 한 번만 세어 예상 절약량 내기 |
| [`remove.mjs`](remove.mjs) | 지울 판과 남길 판을 지우기 직전에 재확인, 삭제, 남긴 빌드의 해시 대조, 기록 |
| [`after.mjs`](after.mjs) | 새 빌드가 돌아간 것을 확인한 대본이 부르는 자리 |
| [`git.mjs`](git.mjs) | 작업 사본마다 깃에 묻기 |
| [`clean-builds.test.mjs`](clean-builds.test.mjs) · [`editions.test.mjs`](editions.test.mjs) | 임시 폴더에서 도는 시험. 정리의 차례와 삭제, 치트·테스트·정식 가르기를 본다. `npm run workflow:test`에 들어 있다 |

## 빌드를 만드는 자리를 더할 때

1. 그 자리를 만든 작업자가 `places.mjs`의 표에 자리와 모양을 한 줄 더한다. 표에 없는 자리의 빌드는 지워지지 않고 쌓인다.
2. 모양이 새로우면 `find.mjs`의 `shapes`에 플랫폼, 식별자, 대표 파일을 읽는 함수를 더한다.
3. 새 빌드를 띄워 확인하는 대본의 끝에서 `cleanAfter(빌드 경로, 까닭)`를 부른다.
4. 시험에 그 자리의 앞선 빌드와 최신을 더한다.

## 하나를 더 남길 때

지금 비교 중인 빌드만 `<팀 상태 폴더>/clean-builds/keep.json`에 경로(`path`), 까닭(`why`), 지울 때(`until`)를 적는다. 셋 가운데 하나라도 빠지면 정리가 멈추고 아무것도 지우지 않는다.

```json
{ "keep": [{ "path": "/절대/경로/.local-data/dist/h5", "why": "아이폰 비교 기준", "until": "v1.0.73" }] }
```

`until`이 판이면 그 판이나 더 새 판이 운영에 나간 때, 날짜면 그날이 지난 때부터 남기지 않는다.
