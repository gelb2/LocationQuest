# Dated record moved from the operator CMS canonical spec

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/OPERATOR-SECURITY-HISTORY-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [PRD LQ-07](../PRD.en.md#first-trial-scope) · [Operator CMS, account, and web security canonical spec](../OPERATOR-SECURITY-CANON.en.md)

During the second cleanup pass (2026-12-07), we kept only the current rules in the canonical spec and moved its dated history to this record. Follow the [canonical spec](../OPERATOR-SECURITY-CANON.en.md) for the current rules.

- During the 2026-12-07 cleanup, we removed the unused authenticator app form components `OperatorCodeForm` and `EnrollmentForm` (PR #450·#451). If we re-enable the authenticator app, restore them from `src/features/operator-accounts/ui/` in the previous commit.
- Since 2026-12-06, operator sign-in has stopped using OpenID Connect (`LOCATIONQUEST_OPERATOR_OIDC_ACR`).
- Since 2026-12-06, operators have signed in with only a username and password, as Candidates do (the authenticator app step was removed).
- On 2026-12-06, `op-e0ec472a` (place manager and quest publisher) in the production DB was a passwordless account migrated by 055. The course registration command selected it as the account to use for registration.
- We applied 055 to the production DB on 2026-12-06.
- On 2026-12-06, graphics moved the game map’s `<style>` element to `style.css` and removed `style-src 'unsafe-inline'` from the map policy.
- On 2026-12-06, we opened the local app in Chrome with camera and location access enabled and counted camera and location calls on each participant screen (see the `참가자 화면의 카메라·위치` (Camera and location on participant screens) table in the canonical spec). At the time, each participant screen’s document policy allowed camera and location access.
- On 2026-12-06, product updated and deployed the links and navigation to the mission and phone check screens so that they load a new document. Then server updated the response headers to retain `camera=(self)` on those two routes and set `camera=()` on all other participant screens.
- Since 2026-12-06, the Vercel-managed Neon integration has stored the DB owner credentials in the Vercel production variables `LQ_NEON_*` (user decision).
