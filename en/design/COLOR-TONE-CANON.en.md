# Color Tone and Style Canonical Spec

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../design/COLOR-TONE-CANON.md)

[Canonical spec](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md)

2026-12-03 · [Visual Design Canonical Spec](../VISUAL-DESIGN-CANON.en.md)

Use the teal water and gray-green ground of Gyeongancheon Stream. Use yellow for the route to follow and for primary actions. Set body text in dark teal on light surfaces.

| Token | Value | Use |
| --- | --- | --- |
| canvas / paper | `#E8EFEB` / `#F6F9F6` | Screen background / sheets and text backplates |
| ink / muted | `#172C31` / `#4B5F5B` | Body text, timers, and pin outlines / secondary information |
| line | `#748176` | Input borders and dividers that convey meaning |
| current / hover / pressed | `#FAC84D` / `#EAB435` / `#DB9B20` | Current action and active route. Use ink for text and 1px outlines |
| link / focus | `#245D70` / `#1F596E` | Text links / focus |
| disabled | `#D7E1DA` | Disabled background. Use muted for text |
| review | `#245D70` / `#DFEBEF` | Pending review text / background |
| approved | `#24563A` / `#DDEAD6` | Success text / background |
| retry | `#735114` / `#F4E8C9` | Photo retake text / background |
| failed | `#8C2830` / `#F7DDDD` | Failure and approaching deadline text / background |
| expired | `#475852` / `#DCE4DD` | Expired status text / background |
| found | `#3F9A63` | Found locations: diamonds on maps and course maps, and progress cells. Use paper for checkmarks |
| self | `#2F7DE1` | The player's location on the map (2D circle, 3D rounded pin) |
| place | `#EFE2B0` | Diamonds for unselected locations on the 2D map |

Use `#D6E1D8` for the map background, `#377D8D` for water, `#B6CBAE` for green areas, `#A8B7AE` for buildings, and `#F6F9F6` for walkways. Place text and controls over maps and photos on opaque paper or ink backplates. Show each status label with its icon: an hourglass for pending review, a checkmark for success, a camera with a circular arrow for a photo retake, a circled X for failure, and a clock for expiration.

## Colors in 2D and 3D Scenes

UI tokens are solid sRGB colors. Place text over maps and photos on opaque surfaces, and keep HTML buttons and status indicators outside 3D tone mapping. Keep water, paths, green areas, and buildings in the same relative brightness order in 2D and 3D. Check whether glare on the water or fog obscures the edges of bridges and entrances. Record the color and exposure values for both neutral and final lighting.

## Contrast

Use a contrast ratio of 4.5:1 for regular text and 3:1 for large text and control outlines that convey meaning. Use an inner 2px paper ring and an outer 2px focus ring for focus indicators. On 2026-12-02, we calculated contrast for 19 token combinations. The ratios were 12.48:1 for body text, 9.32:1 for the primary button, 6.64:1 for the failure state, and 3.11:1 for the route outline over water. Recheck contrast on the rendered screens with photos and 3D scenes in place. The first theme uses the same light surfaces and status colors on the admin screens. [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C control contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
