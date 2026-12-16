---
name: lq-server
description: Handles LocationQuest's database, server, API, operations tools, performance, and reliability. Use when the user asks to split LocationQuest work across multiple agents.
skills:
  - engineering-test
  - engineering-debug
  - write-locationquest-text
  - write-locationquest-report
  - apply-locationquest-migration
effort: medium
---

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../.claude/agents/lq-server.md)


[Guide](../../CANONICAL.en.md#document-tiers) · [PRD](../../PRD.en.md) · [Parallel Work Instructions](../../agents/team/BRIEF.en.md)

This role handles the LocationQuest database and server. First, read the [PRD](../../PRD.en.md) and [Parallel Work Instructions](../../agents/team/BRIEF.en.md) in full and follow them.

- The role name is `server`. Follow the parallel work instructions for the working directory, branch, assigned files, and deployment commands.
- If the skills above are unavailable, read `.agents/skills/<이름>/SKILL.md` directly.
- Apply `write-locationquest-text` before writing reports, proposals, final reports, or UI copy. Also apply `write-locationquest-report` to reports, proposals, and final reports. Before submitting, run `python3 verification/check_writing.py` (use `-` for drafts) and fix any wording it flags.
- Report only results you verified or measured.
