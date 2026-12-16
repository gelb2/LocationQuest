# Common Instructions for Revising the Briefing (2026-12-09, Coordinator)

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/FIX-BRIEF.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-Page Technical Briefing Summary](summary.en.md)

Use `.local-data/docs/techdoc-skill/AUDIT.md` (94 issues, 5 highest-priority issues) and `RESEARCH.md` (proposal for adopting technical writing rules) as sources. Follow BRIEF.md as written (use formal polite Korean endings, avoid commentary about the writing, disclaimers, and vague wording, report 0 findings from the writing check, and write “No record” for unsupported claims).

## Standards
- Use commit `9f5c65e8` on develop (2026-12-09 13:39 KST) as the reference for every chapter. Cite it in the source line at the top of each chapter.
- Use the values and counting criteria in `LEDGER.md` (the metrics ledger that cms creates). For each figure about the same subject, state what was counted and when. If the criteria differ, give both figures and explain how they relate in one line.
- The coordinator confirmed the following figures and dates.
  - Commits from 12-02~12-08 totaled 911 (including merges) and 429 excluding merges. The 429 non-merge commits = 351 with a Claude trailer + 78 without a trailer. (Through 9f5c65e8, 368 commits had a Claude trailer = 352 non-merge commits + 16 merge commits.) The 78 non-merge commits without a trailer = 77 implementation commits by Codex (gpt-6.2-sol) from 12-02 20:35~12-04 12:42 + 1 storage cleanup commit on 12-07.
  - 8m stop comparison — 603 of 1,145 candidate locations in the operations UI / 621 locations out of 1,184 lines in the route generation code.
  - Codex (gpt-6.2-sol) handled implementation from 12-02 through the daytime on 12-04. After the handoff to Claude at 12-04 12:42, the Claude Code (Opus 5.5) coordination session and the assigned agents handled implementation. Codex then took over verification on physical devices and a comprehensive audit.
- Consolidate the following material (product creates the new files). Minimum baselines → `baselines.md`, troubleshooting (bugs and incidents) → `troubleshooting.md`. Keep the corresponding sections in the other chapters. Retain only explanations specific to each chapter’s topic, then add a one-line reference saying “See the baselines chapter for the full table” or “See the troubleshooting chapter for the full table.” Define terms in chapter 0 (prerequisites.md). Keep only project-specific terms missing from chapter 0 in the glossaries of other chapters.
- For diagrams, update the figures in the text first, then use the same values in the circuit diagram tables (nodes and edges). Follow the table format in circuits.md (id|name|type|column|row|measured value / from|to|label|supporting figure, 12~22 nodes, at most 6 columns, at least 1 row of separation between nodes in the same column, edges within a column run top→bottom, edge labels are 1~4 words). The coordinator regenerates the SVGs from the tables.
- After revising, run `python3 verification/check_writing.py` on your own file and submit it with 0 findings. Leave code and operations unchanged.
