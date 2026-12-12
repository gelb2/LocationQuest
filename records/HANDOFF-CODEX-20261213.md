# 인계와 진행 상태 (2026-12-13)

[기록](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md) · [구역 절차](../.agents/skills/build-locationquest-region/SKILL.md) · [Codex Astra 진단](../../docs/audits/locationquest-20261213/REPORT.md)

기준: develop `3087e8a9`(진단 시점), 갱신 2026-12-13 07:30 KST. 링크는 저장소 루트 `/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest` 기준이다.

## 운영 범위
- 운영 주소는 `https://locationquest-self.vercel.app`이고 접근 암호를 걸었다. 마지막 운영 배포는 PR #592로 서울 삼성·코엑스까지다.
- 서비스 범위는 [PRD 서비스 방향](../PRD.md)과 `src/shared/service.ts`에 따른다.
  - 동결: 참가자 가입·로그인·공개 코스·미션 수락·사진·순위
  - 제공: MCP 읽기와 개인 코스
- 서울 지도 파일은 Cloudflare R2(`locationquest-maps`)에서 나간다. 근거는 [인프라 정본](../INFRASTRUCTURE-MIGRATION-CANON.md)이다.
- 운영 DB에는 서울 장소 1,834곳(남산·종로·강남·동대문·홍대)이 있다. 삼성 212곳은 server의 미병합 커밋 `7ef746ae`에 있다.
- 프레임 측정은 사용자 지시로 2026-12-15 00:50까지 하지 않는다(`.git/team/frames-off`). 기한 뒤 그동안 만든 구역을 모두 잰다.

## 사용자 지시
- 서울 구역을 광주 절차 그대로 다시 정밀화한다. [구역 절차](../.agents/skills/build-locationquest-region/SKILL.md) 1~7단계를 하나라도 건너뛰거나 "해당 없음"으로 넘기면 실패다.
- 3D 작업은 `.agents/skills/threejs-*` 여덟 스킬을 모두 읽고 따른다.
- ShuraHall 방식(`/Users/sokol/Git/ProjectGameDev-Hub/ShuraHall`, 읽기만)을 따른다: 원시 도형 금지, mesh-utils, 부위 표, 18구도(6구도×3빛) 근접 캡처, 실물 사진 같은 화각 대조 시트.
- 이름 있는 건물은 실물 외관대로 만든다.
- 에이전트는 지시하면 복제해 병렬로 돌린다.

## 진행 중인 작업 (작업 사본 `/Users/sokol/.claude/jobs/6b9d0ebb/tmp/team/wt/`)
| 사본 | 담당 | 내용 |
| --- | --- | --- |
| graphics | 남산·공통 파일 소유자 | 남산 정밀화. shots.mjs, build_courses.py, cities/seoul/landmarks.json, game-map/src/mapped/*, mesh 도구, 18구도 검수 도구를 소유한다. 잠실 WIP는 stash에 있다 |
| gfx-jongno, gfx-gangnam, gfx-dongdaemun, gfx-hongdae, gfx-samseong | 구역 담당 | 각 구역 정밀화. 공통 파일은 고치지 않는다 |
| server | server | Astra C01~C04·G03·H01·H03, 미커밋 대기열 개선, 삼성 장소 병합 |
| product, cms, ads | — | 미병합 커밋이 각각 2·1·5개 있다. 보존한다 |
| coord2 | 조정자 | three.js 스킬 여덟 개, 필수 규칙, 이 인계문 |

랜드마크 근거는 40구역 모두 `game-map/.terrain-cache/seoul/places/<구역>-landmarks.json`에 있다. 원천 기록은 [서울 원천](SEOUL-SOURCES-20261212.md)이다.

## 배포
- 작업 사본에서 `.agents/team/ship.sh`로 develop까지 보낸다.
- 운영 배포는 보류 사유를 처리한 뒤 `.agents/team/unhold.sh`로 한다. `release.sh`는 직접 실행하지 않는다.
- 병합이 끝난 작업 사본과 브랜치는 지운다.
