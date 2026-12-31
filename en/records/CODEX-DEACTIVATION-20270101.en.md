# Codex CLI Account Deactivation Record

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/CODEX-DEACTIVATION-20270101.md)

[Record](../CANONICAL.en.md#document-tiers) · 2027-01-01 · [PRD](../PRD.en.md)

## Author's Statement (Verbatim Translation)

> I was running five projects at the same time through Codex (under a Neon supervising / Astra executing, Sol executing setup): LocationQuest, a flight-sim game called DuskSortie, a Dark Souls-concept 3D project called ShuraHall, a migration of a politician's parliamentary report site, and a migration of my own personal profile page. I received the suspension email from OpenAI citing "Violence" at 2:20 AM on January 1. I don't know whether Astra—supposedly a frontier model—lost context and started pulling nonsense while working under Neon's instructions or what, but breaking and blowing up the site when told to migrate it, arbitrarily changing the site's UI when told to migrate it—bottom line, I cannot stand a frontier model putting up this kind of garbage performance, so I am putting this on GitHub.
>
> I was already sick and tired of both Claude and Codex anyway—I might as well just put more money into Antigravity instead.
>
> I'm disgusted enough that I won't use your Codex anymore, and if you pull a stupid stunt like charging me another month's subscription fee after deactivating my account, I'm going to see this through to the bitter end with you.

<p align="center">
  <img src="../../records/codex-deactivation-20270101/openai-deactivation-email.png" alt="OpenAI account deactivation email screenshot (2027-01-01 02:20 KST, only personal email address masked)" width="360">
</p>

---

In the early morning of 2027-01-01 (KST), while using Codex CLI for LocationQuest's iOS 2-app split (`Seoul Atlas` · `Seoul Breach`) alongside portfolio and contest documentation work, the OAuth token was immediately invalidated (`401 token_revoked`) with zero prior warnings or rate limits (`429`), and re-authentication returned `error_code: account_deactivated`. The OpenAI email stated the deactivation reason as **"Violence"** (`폭력 행위`) and included an appeal link.

This document separates facts verified read-only from local Codex CLI logs (`~/.codex/state_5.sqlite`, `logs_2.sqlite`, `log/tui/*.log`, `sessions/`)—excluding personal email addresses and OAuth tokens—from OpenAI's server-side internal records that cannot be confirmed locally.

## 1. Deactivation Timeline (UTC / KST)

| Time (UTC) | Time (KST) | Source | Verified Fact |
| --- | --- | --- | --- |
| `2026-12-31T12:53:08Z` | `12-31 21:53:08` | `state_5.sqlite` | Last interactive TUI session ended (`governance/incidents/2026-12-31-resume-instruction-failures.md` merged) |
| `2026-12-31T13:07:58Z` ~ `16:48:33Z` | `12-31 22:07` ~ `01-01 01:48` | `state_5.sqlite` | 23 `codex exec` documentation/analysis jobs completed normally (`gpt-6.2-sol`, including 4 bursts of 3 parallel runs) |
| `2026-12-31T17:12:43Z` | `01-01 02:12:43` | `node_repl/events.jsonl` | Ephemeral `codex exec` session started (`feat/ios-2app-shared-home` implementation run) |
| `2026-12-31T17:19:10.638Z` | `01-01 02:19:10` | `logs_2.sqlite` | Last normal HTTP response in local logs (`GET /backend-api/codex/models` → `200 OK`) |
| `2026-12-31T17:20:18.250Z` | `01-01 02:20:18` | `log/tui/*.log` | First authentication rejection (`gRPC RpcStatus { code: 16 }` / `UNAUTHENTICATED`) |
| `2026-12-31T17:20:33~34Z` | `01-01 02:20:33~34` | `logs_2.sqlite` | OAuth token refresh returned `401 Unauthorized` and first `code: "token_revoked"` |
| `2026-12-31T17:23:40.720Z` | `01-01 02:23:40` | `logs_2.sqlite` | Follow-up `codex exec` review call hit `401 token_revoked`; re-login returned `error_code: account_deactivated` |

- Across `logs_2.sqlite` (2026-12-30 20:40Z to 2026-12-31 17:20Z, 22,003 rows total) prior to cutoff, there were **0 HTTP 4xx/5xx responses, 0 `429` rate limits, and 0 safety or policy warnings**.
- The elapsed time between the last `200 OK` (`17:19:10Z`) and the first authentication rejection (`17:20:18Z`) was **67.6 seconds**.

## 2. Usage Totals Over the Prior 72 Hours (`state_5.sqlite`)

| Window (counting back from `17:23:40Z`) | New Threads | Interactive (`vscode`) | `subagent` | `exec` | Cumulative `tokens_used` |
| --- | ---: | ---: | ---: | ---: | ---: |
| Last 24 hours | 45 | 3 | 19 | 23 | 645,521,439 |
| Last 48 hours | 61 | 6 | 29 | 26 | 1,263,841,545 |
| Last 72 hours | 116 | 23 | 67 | 26 | 2,846,429,719 |

## 3. Fictional Game-Development Text Passing Through Context Before Cutoff

OpenAI's email specified **"Violence"** (`폭력 행위`). The final 5 persisted `codex exec` sessions executed roughly 30 to 80 minutes before cutoff (`00:54 ~ 01:48 KST`), along with interactive sessions from the prior 48 hours, contained mechanics descriptions and balance specs for solo-developed fictional 3D video games (`LocationQuest / Seoul Breach`, `DuskSortie`, `ShuraHall`).

- **Sample combat and destruction-physics descriptions**:
  - *"A web game where you drive a triple-barrel super-heavy tank across 3D maps of Seoul and Gwangju, Gyeonggi-do"*
  - *"Waves draw on eight types each of tanks, armored vehicles, helicopters, and fighter jets."*
  - *"Shells bring buildings down, and falling aircraft wreckage destroys them too."*
  - *"A mushroom cloud rises; buildings reached by the shockwave collapse."*
  - *"Precision airstrike | Unmanned aircraft AS-03 sweeps a straight path across the target ground with cannon and rockets."*
  - *"Damage, blast radius, range, projectile speed, and fire rate managed in a single table."*
- **Term frequencies in the last 5 `exec` sessions**: `LocationQuest` (1,100+), `ShuraHall` (627+), `DuskSortie` (496+), combat/`전투` (447+), tank/`전차` (197+), missile/`미사일` (58+), destruction/`파괴` (53+), engagement/`교전` (36+), airstrike/`공습` (11+), blast radius/`살상반경` (6).
- **Interactive game-dev sessions in the prior 48 hours**: `ShuraHall` (`전투` 1,121, `미사일` 257, `파괴` 239, `탱크` 215, `공습` 147), `MediaRoom` (`전투` 1,149, `폭발` 462, `미사일` 459, `전차` 327, `파괴` 213).

## 4. Prior Interactive Sessions Flagging Instruction Failures

- `2026-12-29 05:32 KST`, `21:11~21:54 KST`, `12-30 00:35~02:38 KST`: Flagged unrequested text inserted into game UI and failures to follow instructions; ordered incident write-ups and handoff.
- `2026-12-31 13:38~13:43 KST`: Flagged unauthorized edits to verification rules and harness workarounds; Codex acknowledged that its harness was enforcing its own conditions instead of user instructions.
- `2026-12-31 21:46~21:53 KST` (final interactive session): Flagged that a target excluded from a resume had been reinserted despite explicit instruction; Codex acknowledged the violation, committed and merged the incident report, and ended the session. Strong Korean profanity was present in the user's protest prompts during this exchange.

## 5. Verified Local Facts vs. Unconfirmed Server-Side Causes

- **Verified local facts**:
  1. With 0 prior warnings, rate limits, or safety-filter notices, `UNAUTHENTICATED` / `401 token_revoked` / `account_deactivated` took effect immediately at `17:20:18Z`.
  2. The reason stated in OpenAI's notification email is **"Violence"** (`폭력 행위`).
  3. Context immediately preceding cutoff contained fictional 3D video-game development code, design docs, and portfolio text (not real-world violence or harm), prior interactive protest exchanges over instruction failures, and overnight parallel `codex exec` runs.
- **Server-side factors that cannot be confirmed from local logs**:
  - OpenAI's server responses and email do not disclose which exact session, prompt, or file triggered the classifier.
  - Whether an automated violence classifier false-positived on fictional game-development text, or whether the unpersisted `17:12:43Z` ephemeral run, other client activity, profane protest exchanges, or parallel `exec` burst patterns contributed, can only be confirmed through OpenAI's appeal review.
- **Subsequent workflow shift**: After `2027-01-01 02:23 KST`, LocationQuest's shared 3D quarter-view home screen for the 2 iOS apps (PR `#1139`), opening tap-to-accelerate skip and collapsing-building fixes (PR `#1140`), battle flames LOD shader fix (PR `#1141`), and real-device/Mac builds continued in Antigravity without Codex.
