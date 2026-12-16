# Appendix: AI Models Used

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/models-appendix.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-Page Technical Briefing Summary](summary.en.md)

2026-12-09 · Sources: Claude Code conversation logs (the main LocationQuest coordination session and 241 subagent logs under `~/.claude/projects/`), Codex execution logs (`~/.codex/sessions/`), and repository commit trailers

## What Each Model Was Used For

Claude Opus 5.5 and Codex gpt-6.2-sol did the project work. Astra and Fable were each tried once at the start of their respective sessions, as described below, and contributed no deliverables.

| Tool | Model | Use |
| --- | --- | --- |
| Claude Code | Claude Opus 5.5 | The entire coordination session and most subagents. Opus 5.5 produced all 368 commits with Claude trailers (as of 9f5c65e8, 352 non-merge commits + 16 merge commits) |
| Claude Code | Claude Haiku 5.5 | 1 subagent (web document reader, checked licenses for photos and other materials, 12-07) |
| Codex | gpt-6.2-sol | Initial implementation from 12-02~12-04, testing on physical devices on 12-07 (iPhone Mirroring and Galaxy), and a full audit |
| Codex | gpt-6-astra | 1 turn, the first in the first Codex session on 12-02 |
| Claude Code | Claude Fable 5.2 | Launched 4 agents on 12-07 to audit the Seoul expansion. They hit the usage limit and stopped immediately. No deliverables |

## Verified Findings

- **Opus 5.5:** All 8,364 logged responses in the main coordination session came from Opus 5.5. Opus 5.5 was the primary model in 115 subagent logs.
- **Astra:** The first Codex session started at 2026-12-02 20:35 with gpt-6-astra. It handled the first turn (1 turn that surveyed repositories under the game development hub, made 22 tool calls, and collected 66 reference items in LocationQuest). The session switched to gpt-6.2-sol on the next turn and continued for 67 turns. Astra was never used for LocationQuest features, maps, the server, or documentation. That first turn was preliminary research that brought 66 items from other game repositories into LocationQuest. The `references/` folder for those materials first appeared in the following commit (12-03 00:49, `e8f9116f`).
- **Fable:** On 2026-12-07, Fable 5.2 launched 4 agents to audit the Seoul expansion. All 4 stopped on their first request with a Fable usage limit error (HTTP 429). The agents were relaunched on Opus 5.5 with the same instructions and completed the audit. Fable produced no deliverables.
- **Sonnet:** Sonnet does not appear in the LocationQuest records.
- The 77 commits from 12-02 20:35~12-04 12:42 have no Claude trailers. Their timestamps line up with the Codex logs for the same period, which attribute the work to Codex (gpt-6.2-sol).
