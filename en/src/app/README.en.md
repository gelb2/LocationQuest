# Next.js Entry Points

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../src/app/README.md)

[Guide](../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../PRD.en.md) · Canonical spec: [Simplified FSD and Dependencies](../../WEB-ARCHITECTURE-CANON.en.md#lightweight-fsd-and-dependencies)

Pages and Route Handlers receive a request and then call the feature’s `web.server.ts` to render a page or return an HTTP response. When editing a file, check the processing conditions in the canonical spec linked to its path.

| Path | Governing Canonical Spec |
| --- | --- |
| Home [`page.tsx`](../../../src/app/page.tsx) and prebuilt visitor home [`visitor/`](../../../src/app/visitor/), courses [`runs/`](../../../src/app/runs/), and missions [`quests/`](../../../src/app/quests/) | [Quest Issuance](../../QUEST-SYSTEM-CANON.en.md) · [Time Limits and Photo Submissions](../../TIMED-QUEST-EVIDENCE-CANON.en.md) |
| Rankings [`ranking/`](../../../src/app/ranking/) | [Rankings and Completion Records](../../QUEST-SYSTEM-CANON.en.md#rankings-and-completion-records) |
| Account details [`account/`](../../../src/app/account/), privacy policy [`privacy/`](../../../src/app/privacy/), location terms [`location-terms/`](../../../src/app/location-terms/) | [Personal and Location Data](../../PRIVACY-CANON.en.md) |
| Sign-up [`signup/`](../../../src/app/signup/), login [`login/`](../../../src/app/login/) | [Anonymous Accounts](../../WEB-ARCHITECTURE-CANON.en.md#anonymous-accounts) |
| AI chat [`chat/`](../../../src/app/chat/), AI app connection guide [`account/ai/`](../../../src/app/account/ai/) | [In-Web Chat](../../USER-LLM-CANON.en.md#in-game-web-chat) · [Connection Guide](../../USER-LLM-CANON.en.md#connection-guide) |
| Licenses [`licenses/`](../../../src/app/licenses/) | [Screen Layout](../../design/UI-CANON.en.md#screen-layout) |
| Place submissions [`places/`](../../../src/app/places/) | [Place Data](../../PLACE-DATA-CANON.en.md#registration-and-correction-policy) |
| Phone check [`check/`](../../../src/app/check/) | [Phone Check](../../FIELD-CHECK-GUIDE.en.md#phone-checks) |
| Admin interface [`admin/`](../../../src/app/admin/), admin API [`api/admin/`](../../../src/app/api/admin/) | [Operator CMS and Access Control](../../OPERATOR-SECURITY-CANON.en.md) |
| Participant API [`api/`](../../../src/app/api/) | [API Contract](../../TIMED-QUEST-EVIDENCE-CANON.en.md#2-api-contract) · [Sessions](../../WEB-ARCHITECTURE-CANON.en.md#anonymous-accounts) · [Health Checks](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#health-check) |
| Participant and operator MCP [`mcp/`](../../../src/app/mcp/), [`.well-known/`](../../../src/app/.well-known/) | [Participant AI](../../USER-LLM-CANON.en.md#scopes-and-tools) |
| Layout, typography, and colors [`layout.tsx`](../../../src/app/layout.tsx), [`styles.css`](../../../src/app/styles.css) | [UI](../../design/UI-CANON.en.md) · [Visual Design](../../VISUAL-DESIGN-CANON.en.md) |
