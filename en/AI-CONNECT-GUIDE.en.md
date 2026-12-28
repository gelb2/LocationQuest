# Participant AI Connection Guide

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../AI-CONNECT-GUIDE.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD LQ-02](PRD.en.md#first-trial-scope) · [Participant AI Canonical Spec](USER-LLM-CANON.en.md#connection-guide) · [In-Game Guide](../src/app/account/ai/page.tsx)

Open `AI 연결` (AI Connection) from the LocationQuest home screen. Copy the URL and add it to Claude or ChatGPT. Ask the app to find public places or create a private course. The first connection also opens your records in the browser. [Connection screen](https://locationquest.rainmaker8492.workers.dev/connect)

## Connection URL

```text
https://locationquest.rainmaker8492.workers.dev/mcp
```

Copy the URL without a trailing slash. If the server sets `LOCATIONQUEST_MCP_ORIGIN`, the connection screen displays that URL.

## Before You Connect

- Start in the AI app and select `연결하기` (Connect) on the LocationQuest screen. The connection uses existing records if this browser already has them. No web sign-up or sign-in is required. [Connection Screen](USER-LLM-CANON.en.md#connection-screen-and-my-records)
- Conversations use your Claude or ChatGPT plan. LocationQuest returns place and course data without requesting model keys. If the game shows `AI 연결은 준비 중입니다.` (AI connections are coming soon), participant connections are disabled at that address.

## Claude

1. On claude.ai, open `Customize` → `Connectors` (claude.ai/customize/connectors).
2. Select `Add custom connector`, enter the connection URL, and select `Add`.
3. Choose what to allow and select `연결하기` (Connect). If the screen does not open, select `Connect` for LocationQuest in the connector list.
4. At the bottom left of the chat, select `+` → `Connectors` and turn on LocationQuest.

The December 7, 2026 test looked up courses from a Claude account on an iPhone using the nickname sign-in flow available at the time.

- The free plan lets you add up to 1 custom connector.
- On Team and Enterprise, an organization owner (Owner or Primary Owner) first adds the connector under `Organization settings` → `Connectors`. Members then select `Connect` under `Customize` → `Connectors`.
- Connectors you add to your account are available on claude.ai, in Claude Desktop, and in the mobile app.

[Claude Help Center: Getting started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) (read on 2026-12-06)

## ChatGPT

1. In a desktop browser, open `Plugins` on chatgpt.com. The mobile app does not support adding custom MCP servers.
2. Select `+` → `Add custom MCP server`.
3. Enter LocationQuest as the name and the connection URL in `Connection`, then choose OAuth for authentication.
4. Select `I understand and want to continue`, then `Create as a plugin`, and install the plugin.
5. When the LocationQuest connection screen opens, choose what to allow and select `연결하기` (Connect).
6. Type `@` in the chat and select LocationQuest.

- In Business workspaces, only admins and owners can create and publish custom MCP server plugins. In Enterprise and Edu, admins use role-based access control (RBAC) to decide who can create connections.
- The Pro plan supports reading place and course data. To create a personal course, use a Business, Enterprise, or Edu workspace that allows write tools.
- The Plugins steps in the December 6, 2026 OpenAI guide do not require developer mode.

[OpenAI Help Center: Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-and-full-mcp-connectors-in-chatgpt) · [OpenAI Developer Docs: Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server) (read on 2026-12-06. The old developer mode documentation URL `developers.openai.com/api/docs/guides/developer-mode` also displays this document.)

## What AI Can Do and What You Can Only Do in the Game

Try asking “Show my personal courses,” “Find places near Gonjiam Station,” or “Make a one-hour course near Gyeongancheon Stream.” Each account can create up to three private courses per day. LocationQuest calculates locations, distances, and times from public data. The tools do not accept coordinates or return your location or photos.

### Connection Permissions in Full Game Tests

The following permissions apply when `LOCATIONQUEST_FULL_GAME=on`. In this test environment, sign in through an existing nickname or social account. [First Trial Scope](PRD.en.md#first-trial-scope) · [Permissions and Tools](USER-LLM-CANON.en.md#scopes-and-tools)

| Permission (text on the connection screen) | Tools | Notes |
| --- | --- | --- |
| Read active missions, public courses, and my progress | `get_current_quest_brief`, `find_courses`, `get_course`, `check_plan`, `find_places` | Always included. Calculates whether a course fits within the time you specify. |
| Join a course | `join_course` | You can turn this off on the connection screen. Joining a course does not issue any missions. |
| Create a course only I can see | `create_personal_course` | You can turn this off on the connection screen. Up to 3 per account per day. Personal courses appear separately under `내 코스` (My Courses) in My Record and do not count toward rankings, neighborhood stamps, or competitions. |
| Accept missions and submit photos | `accept_mission`, `submit_photo` | You can turn this off on the connection screen (at the user's direction on 2026-12-07). AI apps do not send location data, so accepted missions show `위치 미확인 수락` (Accepted Without Location Verification). Game operators review photos submitted through an AI app, with no automatic approval within 15m. [Accepting Missions and Submitting Photos in AI Apps](USER-LLM-CANON.en.md#ai-app-mission-acceptance-and-photo-submission) |

You can skip a place only in the game. The tools do not return the participant's location or photos, and they do not accept coordinates as arguments. The server recalculates place names, distances, and times from public data and ignores the values sent by the AI. [Permissions and Tools](USER-LLM-CANON.en.md#scopes-and-tools)

## Disconnect

- In `내 코스` (My Courses), open `AI 연결` (AI Connection) and select `끊기` (Disconnect). The app can no longer read your record on its next request.
- After 30 days of inactivity, the connection's refresh token expires and the connection drops off the list.
- To remove the Claude connector as well, open `Customize` → `Connectors`, select `⋯` next to LocationQuest, and choose `Remove`.
- If the AI app requests a new connection after you disconnect, the LocationQuest connection screen opens. The app cannot read your record until you select `연결하기` (Connect).

## What We Verified

- The menu names and plan details above come from the help pages consulted on December 6, 2026.
- We checked the in-game guide in a disposable app instance with MCP enabled and disabled, using Playwright's bundled Chromium at 390px and 1280px. The results are in the [Follow-up Record](AUDIT-FOLLOWUP.en.md#ai-app-connection-guide-and-search-and-share-previews-for-the-public-url).
- On 2026-12-07, we followed the Claude steps above on an iPhone with a real Claude account and ran 11 tests. Of those, 10 passed. The remaining test hit the minimum of 3 places per personal course. We did not connect with a real ChatGPT account. [PRD LQ-02](PRD.en.md#first-trial-scope)
