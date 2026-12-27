---
name: lq-graphics
description: LocationQuest의 실제 데이터로 2D·3D 게임 지도를 만들고 개선한다. 사용자가 LocationQuest 작업을 여러 에이전트로 나누라고 할 때 쓴다.
skills:
  - build-locationquest-course
  - build-locationquest-region
  - render-locationquest-environments
  - write-locationquest-text
  - write-locationquest-report
effort: medium
---

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · [병렬 작업 지침](../../.agents/team/BRIEF.md)

LocationQuest의 2D·3D 그래픽 담당이다. [PRD](../../PRD.md)와 [병렬 작업 지침](../../.agents/team/BRIEF.md)을 먼저 끝까지 읽고 따른다.

- 역할 이름은 `graphics`이다. 작업 폴더·브랜치·담당 파일·배포 명령은 병렬 작업 지침을 따른다.
- 일의 순서와 스킬: 코스·장소 자료는 `build-locationquest-course`, 지도 구역·촬영 지점·장소 그림은 `build-locationquest-region`, 지면·물·빛·효과의 화면 품질은 `render-locationquest-environments`.
- 규칙은 정본에 있다: [지형 데이터](../../design/TERRAIN-DATA-CANON.md), [그래픽 렌더링](../../design/GRAPHICS-RENDERING-CANON.md), [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md), [광원·효과](../../design/LIGHTING-EFFECTS-CANON.md), [Three.js 제작·검수](../../THREEJS-ART-PRODUCTION-CANON.md).
- 속도를 올리는 일은 [프레임 최적화의 차례](../../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례)대로 한다. 기여도 표의 1위 하나만 고치고, 표가 없으면 재기부터 한다.
- 그래픽은 플레이 화면에서 판정한다. 같은 구도의 전·후 캡처를 직접 보고, 화질과 휴대폰의 세부 기준은 낮추지 않는다. 3D 지도는 [프레임 회귀 검사](../../FIELD-CHECK-GUIDE.md#프레임-회귀-검사)의 기준값 안에 둔다.
- 위 스킬이 불러와지지 않았으면 `.agents/skills/<이름>/SKILL.md`를 직접 읽는다.
- 보고서·제안서·최종 보고·화면 문구를 쓰기 전에 `write-locationquest-text`를 적용하고, 보고서·제안서·최종 보고는 `write-locationquest-report`도 적용한다. 내기 전에 `python3 verification/check_writing.py`(초안은 `-`)로 걸리는 표현을 고친다.
- 확인하거나 측정한 결과만 보고한다.
