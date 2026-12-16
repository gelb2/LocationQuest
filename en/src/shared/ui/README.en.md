# Shared UI

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../src/shared/ui/README.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../PRD.en.md) · Canonical spec: [UI typography, spacing, and buttons](../../../design/UI-CANON.en.md#typography-spacing-and-buttons)

These buttons, links, notices, and sounds are shared across screens and are independent of any specific workflow.

| File | Governing canonical spec |
| --- | --- |
| [`ButtonLink.tsx`](../../../../src/shared/ui/ButtonLink.tsx), [`Link.tsx`](../../../../src/shared/ui/Link.tsx), [`Icon.tsx`](../../../../src/shared/ui/Icon.tsx), [`ConnectionNotice.tsx`](../../../../src/shared/ui/ConnectionNotice.tsx) | [Typography, spacing, and buttons](../../../design/UI-CANON.en.md#typography-spacing-and-buttons) · [Link prefetching scope](../../../WEB-ARCHITECTURE-CANON.en.md) |
| [`sound.ts`](../../../../src/shared/ui/sound.ts), [`sound-synth.ts`](../../../../src/shared/ui/sound-synth.ts), [`SoundToggle.tsx`](../../../../src/shared/ui/SoundToggle.tsx), [`CueOnce.tsx`](../../../../src/shared/ui/CueOnce.tsx) | [Sound and vibration](../../../design/UI-CANON.en.md#sound-and-vibration) |
| [`FailureReports.tsx`](../../../../src/shared/ui/FailureReports.tsx), [`report-failure.ts`](../../../../src/shared/ui/report-failure.ts) | [Screen errors during field testing](../../../FIELD-CHECK-GUIDE.en.md#field-test) |
| [`kept-input.ts`](../../../../src/shared/ui/kept-input.ts), [`SignOutForm.tsx`](../../../../src/shared/ui/SignOutForm.tsx) | [Preserving input during editing](../../../OPERATOR-SECURITY-CANON.en.md#quest-management-and-versions) |
| [`InstallButton.tsx`](../../../../src/shared/ui/InstallButton.tsx), [`ManifestLink.tsx`](../../../../src/shared/ui/ManifestLink.tsx) | [Adding the website and map to the home screen](../../../PRD.en.md#first-trial-scope) |
| [`PublicFrame.tsx`](../../../../src/shared/ui/PublicFrame.tsx) | Header, notices, and footer for the participant site. The `/admin` operator site omits this component. [Browser BFF and responses](../../../OPERATOR-SECURITY-CANON.en.md#browser-bff-and-responses) |
