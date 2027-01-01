# LocationQuest (Gemini · Antigravity 진입)
[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [작업 규칙](AGENTS.md)

[공통 작업 지침](AGENTS.md)을 먼저 읽는다. 이 저장소의 규칙 정본은 `AGENTS.md`, 스킬 정본은 [.agents/skills/](.agents/skills/)다. 규칙을 이 파일에 중복 정의하지 않는다.

## 저장소 진입 및 핵심 연동

- **2026-12-29 검사 절차 폐지·실패 보고 규칙**: [AGENTS.md](AGENTS.md) 최상단 조항대로 사용자가 명시적으로 요청할 때만 시험을 실행하며, 실패·미완료 항목은 막힌 단계와 기술적 근거를 먼저 밝힌다.
- **병렬 팀·역할 정의**: 다중 에이전트 작업은 [조정자 안내](.agents/team/COORDINATOR.md)와 [병렬 작업 지침](.agents/team/BRIEF.md)(24GB 맥미니 동시 최대 3개)을 따르며, [.claude/agents/](.claude/agents/) (`lq-ads.md`, `lq-cms.md`, `lq-game.md`, `lq-graphics.md`, `lq-product.md`, `lq-server.md`) 지침을 읽어 `define_subagent`·`invoke_subagent`로 스폰한다.
- **브랜치·위생**: [브랜치 관리 정본](BRANCH-MANAGEMENT.md)에 따라 `develop`에서 분기해 `develop` 대상 PR로 통합하고, `develop`·`main` 직접 커밋과 자동 배포를 금지한다. 작업 마감 전 `git status`, `git branch --no-merged develop`, `git worktree list`, `git stash list`를 확인한다.

## 3사 모델 협업·대체(Fallback) 및 업무 규율

- **단일 정본·비파괴 보존**: Antigravity는 `AGENTS.md`와 [.agents/skills/](.agents/skills/)를 자동 적용한다. 기존 [CLAUDE.md](CLAUDE.md)와 [.claude/](.claude/)를 삭제하거나 덮어쓰지 않는다.
- **3사 협업 및 1모델 부재 대체**: Codex·Claude·Antigravity(Gemini)가 역할을 분담하되, 어느 한 모델이 한도·계정 정지·장애로 부재하면 남은 두 모델이 구현과 독립 검수를 교차 담당한다. 한 모델이 임시로 단독 수행할 때도 구현 세션이 스스로 통과를 선언하지 않고, Antigravity에서는 `define_subagent`·`invoke_subagent`로 별도 독립 서브에이전트 컨텍스트에 실제 `git diff`와 사용자 원문만 넘겨 검수한다. 실제 사용 모델과 대체 사유를 보고에 남긴다.
- **증거 기반 보고·전역 오염 금지**: 같은 턴의 실제 도구 실행과 출력 없이 완료·커밋·병합·배포·시험 통과를 보고하지 않는다. 비용(과금)·계정/자격증명·사용자 소유물 삭제 외에는 이미 지시받은 일을 되묻지 않는다. `~/.gemini`, `~/.claude`, `~/.codex`, `~/.agents` 전역 폴더에 어떤 설정도 추가·수정하지 않는다.
