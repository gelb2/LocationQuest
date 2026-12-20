# Participant AI Connection Guide

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../AI-CONNECT-GUIDE.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD LQ-02](PRD.en.md#first-trial-scope) · [Participant AI Canonical Spec](USER-LLM-CANON.en.md#connection-guide) · [In-Game Guide](../src/app/account/ai/page.tsx)

This guide shows participants how to connect LocationQuest to their own Claude or ChatGPT account. In the game, the same instructions appear under `내 기록` (My Record) → `AI 연결` (AI Connection) → `Claude·ChatGPT에 연결하는 방법` (How to Connect to Claude or ChatGPT) (`/account/ai`). The same connection buttons and steps are available under `Claude 앱·ChatGPT 앱에서 쓰기` (Use in the Claude or ChatGPT App) at the bottom of the home screen and at the top of `AI 채팅` (AI Chat) (`/chat`). While participant AI connections (`/mcp`) are disabled, `내 기록` (My Record) has no `AI 연결` (AI Connection) option, and `/account/ai` shows only `AI 연결은 준비 중입니다.` (AI connections are coming soon.) We enabled the feature in production on 2026-12-07 at the user's direction.

## Connection URL

```text
https://locationquest.rainmaker8492.workers.dev/mcp
```

Do not add a trailing `/`. The game displays the URL that the server advertises as its MCP resource (`LOCATIONQUEST_MCP_ORIGIN` or the website URL followed by `/mcp`). In production, this is the URL above.

## Before You Connect

- You need a game account created through sign-up (`/signup`, with a nickname and password). Sign in with that nickname on the connection screen opened by the AI app. Anonymous accounts without a nickname or social sign-in have no `연결하기` (Connect) button on the connection screen because participants cannot reopen those accounts after leaving that browser. [Connection Screen](USER-LLM-CANON.en.md#connection-screen-and-my-records)
- Conversations use the participant's Claude or ChatGPT plan. For AI app connections, the LocationQuest server neither calls an AI model nor receives model keys (the game's web-based `AI 채팅` (AI Chat) is a separate feature that uses Claude on the server to answer). The server returns only course and mission data in response to tool calls. [PRD LQ-02](PRD.en.md#first-trial-scope)

## Claude

1. On claude.ai, open `Customize` → `Connectors` (claude.ai/customize/connectors).
2. Select `Add custom connector`, enter the connection URL, and select `Add`.
3. When the LocationQuest connection screen opens, sign in with your game nickname, choose what to allow, and select `연결하기` (Connect). If the screen does not open, select `Connect` for LocationQuest in the connector list.
4. At the bottom left of the chat, select `+` → `Connectors` and turn on LocationQuest.

On 2026-12-07, we followed these steps with a real Claude account on an iPhone and looked up courses.

- The free plan lets you add up to 1 custom connector.
- On Team and Enterprise, an organization owner (Owner or Primary Owner) first adds the connector under `Organization settings` → `Connectors`. Members then select `Connect` under `Customize` → `Connectors`.
- Connectors you add to your account are available on claude.ai, in Claude Desktop, and in the mobile app.

[Claude Help Center: Getting started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) (read on 2026-12-06)

## ChatGPT

1. In a desktop browser, open `Plugins` on chatgpt.com. The mobile app does not support adding custom MCP servers.
2. Select `+` → `Add custom MCP server`.
3. Enter LocationQuest as the name and the connection URL in `Connection`, then choose OAuth for authentication.
4. Read the risk notice, select `I understand and want to continue`, and select `Create as a plugin`. Install the plugin you created.
5. When the LocationQuest connection screen opens, choose what to allow and select `연결하기` (Connect).
6. Type `@` in the chat and select LocationQuest.

- In Business workspaces, only admins and owners can create and publish custom MCP server plugins. In Enterprise and Edu, admins use role-based access control (RBAC) to decide who can create connections.
- The Pro plan supports only read/fetch tools. LocationQuest's `join_course` and `create_personal_course` are write tools, so Pro users cannot join courses or create personal courses through ChatGPT. Full MCP is available only on Business, Enterprise, and Edu.
- OpenAI's guide says that the current Plugins screen does not require you to enable developer mode first. The guide does not mention Plus or the free plan.
- Write tools may ask for confirmation before they run.

[OpenAI Help Center: Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-and-full-mcp-connectors-in-chatgpt) · [OpenAI Developer Docs: Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server) (read on 2026-12-06. The old developer mode documentation URL `developers.openai.com/api/docs/guides/developer-mode` also displays this document.)

## What AI Can Do and What You Can Only Do in the Game

| Permission (text on the connection screen) | Tools | Notes |
| --- | --- | --- |
| Read active missions, public courses, and my progress | `get_current_quest_brief`, `find_courses`, `get_course`, `check_plan`, `find_places` | Always included. Calculates whether a course fits within the time you specify. |
| Join a course | `join_course` | You can turn this off on the connection screen. Joining a course does not issue any missions. |
| Create a course only I can see | `create_personal_course` | You can turn this off on the connection screen. Up to 3 per account per day. Personal courses appear separately under `내 코스` (My Courses) in My Record and do not count toward rankings, neighborhood stamps, or competitions. |
| Accept missions and submit photos | `accept_mission`, `submit_photo` | You can turn this off on the connection screen (at the user's direction on 2026-12-07). AI apps do not send location data, so accepted missions show `위치 미확인 수락` (Accepted Without Location Verification). Game operators review photos submitted through an AI app, with no automatic approval within 15m. [Accepting Missions and Submitting Photos in AI Apps](USER-LLM-CANON.en.md#ai-app-mission-acceptance-and-photo-submission) |

You can skip a place only in the game. The tools do not return the participant's location or photos, and they do not accept coordinates as arguments. The server recalculates place names, distances, and times from public data and ignores the values sent by the AI. [Permissions and Tools](USER-LLM-CANON.en.md#scopes-and-tools)

## Disconnect

- In the game, go to `내 기록` (My Record) → `AI 연결` (AI Connection) and select `끊기` (Disconnect). This revokes all tokens for that connection. Starting with its next request, the AI app can no longer read your record.
- After 30 days of inactivity, the connection's refresh token expires and the connection drops off the list.
- Remove any remaining connector from the AI app itself. In Claude, go to `Customize` → `Connectors`, open the connector's `⋯` menu, and select `Remove`. OpenAI's guide does not give steps for removing a plugin.
- If the AI app requests a new connection after you disconnect, the LocationQuest connection screen opens. The app cannot read your record until you select `연결하기` (Connect).

## What We Verified

- We checked the step names and plan requirements in the official docs above on 2026-12-06. The coordinator referred to `설정 > 커넥터` (Settings > Connectors). We followed the docs, which list `Customize > Connectors` for Claude and say that ChatGPT no longer requires developer mode.
- We checked the in-game guide in a disposable app instance with MCP enabled and disabled, using Playwright's bundled Chromium at 390px and 1280px. The results are in the [Follow-up Record](AUDIT-FOLLOWUP.en.md#ai-app-connection-guide-and-search-and-share-previews-for-the-public-url).
- On 2026-12-07, we followed the Claude steps above on an iPhone with a real Claude account and ran 11 tests. Of those, 10 passed. The remaining test hit the minimum of 3 places per personal course. We did not connect with a real ChatGPT account. [PRD LQ-02](PRD.en.md#first-trial-scope)
