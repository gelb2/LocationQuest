---
name: release-locationquest
description: LocationQuest의 develop을 운영 주소에 올릴 때 쓴다. 조정자의 맥에서 배포 전 확인, 배포 명령, 출력별 대처, 운영 주소와 실기기 확인, 되돌리기를 순서대로 한다. 운영 DB를 손으로 바꿀 때는 apply-locationquest-migration을 쓴다.
---

# 운영 배포

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-06](../../../PRD.md#첫-시험-범위) · 규칙: [개발·운영 배포 마감](../../../INFRASTRUCTURE-MIGRATION-CANON.md#개발운영-배포-마감) · [Cloudflare R2 지도 저장소](../../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소) · [조정자 안내](../../team/COORDINATOR.md)

웹은 클라우드플레어 워커, 지도 자료는 Cloudflare R2, DB는 Neon에 있다. [배포 명령](../../team/unhold.sh)이 빌드, 지도 올리기, DB 변경, main 병합, 워커 배포, 상태 확인, 태그를 이 순서로 한다. 단계를 손으로 나눠 하지 않는다.

## 1. 배포 전

기준 폴더(본 체크아웃, develop)에서 본다.

```sh
git switch develop && git pull --ff-only && git status --short   # 출력이 없어야 한다
ls .git/team/lock 2>/dev/null; cat .git/team/hold-release         # 잠금이 있으면 끝날 때까지 기다린다
git diff --stat origin/main origin/develop -- db/migrations db/runtime-grants.sql
```

- 올릴 변경의 [관문](../../../verification/cheat/play.mjs)과 전체 시험을 통과한 커밋이 develop에 있다.
- 빌드한 지도를 브라우저로 열어 첫 화면부터 전투까지 간다. 두 크기에서 `첫 화면`과 `탐색`(3D 주소)을 한 번씩, 네 번 모두 `passed: true`여야 한다. 전체 시험의 브라우저 검사는 첫 화면에서 전투까지 가지 않아 첫 화면이 열리지 않는 고장을 잡지 못한다. 서버는 지도와 `/game-mode/audio`를 함께 내준다. [투입 검사](../../../verification/check-launch-ready.mjs)

```sh
for shape in phone desktop; do for from in "첫 화면" "탐색"; do
  node verification/check-launch-ready.mjs <로컬 주소> <기록 폴더> $([ $shape = phone ] && echo webkit || echo chrome) $shape "중간 길" "$from"
done; done
```

- 전투를 저장하고 잇는 코드를 고친 묶음이면 `무너진 채 다시 열기`를 치트 빌드에서 돈다. 이 길만 검사 손잡이 `__battle`을 읽고, 운영 빌드에는 그 손잡이가 없다. 위의 네 번과 아래 일곱 길은 운영 빌드에서 돈다.

```sh
npm run build:cheat && npm run cheat   # 다른 터미널에 둔다. http://127.0.0.1:4310
node verification/check-launch-ready.mjs http://127.0.0.1:4310 <기록 폴더> chrome desktop "무너진 채 다시 열기"
```

- 로딩에서 받는 파일이나 지도를 여는 순서를 고친 묶음이면, 막이 걷힌 뒤 내려받는 파일이 없는지 두 크기에서 일곱 길을 돈다. 검사가 빌드 폴더를 운영과 같은 캐시 규칙으로 열고 서버가 보낸 바이트를 센다. 길 이름을 끝에 적으면 하나만 돈다.

```sh
for shape in phone desktop; do
  node verification/check-launch-ready.mjs <빌드 폴더> <기록 폴더> $([ $shape = phone ] && echo webkit || echo chrome) $shape "모든 길"
done
```

- `db/migrations`에 새 파일이 있으면 SQL을 읽는다. 배포가 자동으로 적용한다.
- 다른 작업 갈래가 develop에 합치는 중이 아니다.

## 2. 배포

보류 파일은 늘 있다. 배포할 때만 치우고 끝나면 되돌린다. 백그라운드로 실행한다.

```sh
KEEP=$(mktemp) && cp .git/team/hold-release "$KEEP" && rm .git/team/hold-release
bash .agents/team/unhold.sh "<이번 판의 변경, 한국어 한 줄>"; R=$?
cp "$KEEP" .git/team/hold-release; git fetch -q --tags; git tag --sort=-creatordate | head -1; echo "종료 $R"
```

지도 파일은 1만 6천 개쯤이다. 저장소에 있는지 확인하는 동안 `저장소에 있는지 확인 4000/16072`가 나온다. 바뀐 파일만 올린다.

## 3. 출력별 대처

| 출력 | 운영 상태 | 할 일 |
| --- | --- | --- |
| `tag v1.0.N` | 새 판이 열렸다 | 4로 간다 |
| `DEPLOY STOPPED before main` | 이전 판 그대로 | 함께 나온 빌드 오류나 로그인 안내를 고치고 2를 다시 한다 |
| `MAP STORE UPLOAD FAILED` | 이전 판과 이전 지도 그대로 | 실패한 파일의 오류를 읽는다. `5xx`나 연결 오류면 2를 그대로 다시 한다. 올라간 파일은 건너뛴다. `4xx`면 로그인과 버킷 권한을 본다 |
| `MIGRATION FAILED`, `HELD` | 이전 판과 이전 DB 그대로 | [운영 DB 변경](../apply-locationquest-migration/SKILL.md) |
| `DEPLOY FAILED` | main만 앞섰고 운영은 이전 판 | 오류를 고치고 2를 다시 한다 |
| `ANSWERS <200이 아닌 값>` | 새 판이 열렸지만 상태 확인 실패 | 5로 되돌린다 |
| `TAG FAILED` | 새 판이 열렸다 | `git tag -a v1.0.N -m "<제목>" origin/main && git push origin v1.0.N` |

## 4. 운영 확인

1. 태그가 원격에 있고 main과 develop의 파일이 같다: `git diff --quiet origin/main origin/develop && echo 같음`.
2. 첫 화면, 서울 지도, 전투 주소가 200이고, `Cross-Origin-Opener-Policy`가 쿠키 `lq_page`에 따라 번갈아 온다. 이 값이 빠지면 아이폰에서 앞 화면의 지도가 메모리에 남는다.
3. 아이폰과 갤럭시에서 운영 주소를 함께 연다. 두 기기의 판이 같아야 한다. 첫 화면 → 투입 → 전투 → 같은 탭에서 다시 열기까지 탭이 닫히지 않는지, 메모리와 프레임이 앞 판과 어떤지 적는다. Safari는 `http` 주소에서 스크립트가 느려지므로 속도는 `https` 운영 주소에서만 잰다.
4. 바뀐 화면을 직접 본다.
5. [배포 마감](../../../INFRASTRUCTURE-MIGRATION-CANON.md#개발운영-배포-마감)대로 띄운 서버와 임시 파일, 병합된 브랜치와 작업 사본을 정리한다.

보고에는 태그, 바뀐 것, 기기에서 확인한 값, 남은 문제를 적는다.

## 5. 되돌리기

[배포와 되돌리기](../../../OPERATIONS-HANDOVER.md#배포와-되돌리기)의 `wrangler deployments list`와 `wrangler rollback <Version ID>`로 워커를 앞 판으로 옮긴다. 앞 판은 자기 지도 판본을 읽으므로 지도는 손대지 않는다. DB는 되돌리지 않는다. 마이그레이션은 이전 코드와 함께 도는 변경만 넣는다.
