# LocationQuest (Gemini · Antigravity 진입)
[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [작업 규칙](AGENTS.md)

[공통 작업 지침](AGENTS.md)을 먼저 읽는다. 이 저장소의 규칙 정본은 `AGENTS.md`, 스킬 정본은 [.agents/skills/](.agents/skills/)다. 규칙을 이 파일에 중복 정의하지 않는다.

## 3사 모델 상호운용과 역할 실행

- Antigravity는 `AGENTS.md`와 [.agents/skills/](.agents/skills/)를 자동 적용한다. 기존 [CLAUDE.md](CLAUDE.md)와 [.claude/](.claude/)를 유지해 Gemini·Claude·Codex가 감독·실무·임시 겸임 어느 역할로 참여해도 동일한 절차와 규칙을 쓴다.
- 역할 분리가 필요한 작업은 [.claude/agents/](.claude/agents/) (`lq-ads.md`, `lq-cms.md`, `lq-game.md`, `lq-graphics.md`, `lq-product.md`, `lq-server.md`)의 지침을 읽어 `define_subagent`·`invoke_subagent`로 스폰한다. 임시 단독 겸임 시에도 검수는 별도 하위 에이전트 컨텍스트로 분리한다.
- 전역(`~/.gemini`, `~/.claude`, `~/.codex`, `~/.agents`)에는 설정을 추가하지 않고 이 저장소 안에서만 관리한다.
