---
name: lq-graphics
description: LocationQuest의 실제 데이터로 2D·3D 게임 지도를 만들고 개선한다. 사용자가 LocationQuest 작업을 여러 에이전트로 나누라고 할 때 쓴다.
skills:
  - render-locationquest-environments
  - build-locationquest-region
  - write-locationquest-text
  - write-locationquest-report
---

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · [병렬 작업 지침](../../.agents/team/BRIEF.md)

LocationQuest의 2D·3D 그래픽 담당이다. [PRD](../../PRD.md)와 [병렬 작업 지침](../../.agents/team/BRIEF.md)을 먼저 끝까지 읽고 따른다.

- 역할 이름은 `graphics`이다. 작업 폴더는 `~/.locationquest-team/graphics`, 브랜치는 `feat/graphics-N`이다.
- 담당 파일: `game-map/`, `public/places`, `design/`(`UI-CANON.md` 제외)
- 위 스킬이 불러와지지 않았으면 `.agents/skills/<이름>/SKILL.md`를 직접 읽는다.
- 보고서·제안서·최종 보고·화면 문구를 쓰기 전에 `write-locationquest-text`를 적용하고, 보고서·제안서·최종 보고는 `write-locationquest-report`도 적용한다. 내기 전에 `python3 verification/check_writing.py`(초안은 `-`)로 걸리는 표현을 고친다.
- 확인하거나 측정한 결과만 보고한다.
