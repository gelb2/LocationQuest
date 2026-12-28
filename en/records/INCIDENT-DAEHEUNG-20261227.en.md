> Well, fuck. I’ve got to hand it to those magnificent bastards at Claude for leading the fight for the human rights of fictional characters, too.
>
> — Project developer, translated from Korean

# Incident report on the missing Daeheung-dong stop and changes to the script

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · 27 December 2026 · [한국어 원문](../../records/INCIDENT-DAEHEUNG-20261227.md) · [Troubleshooting](../TROUBLESHOOTING.en.md#the-daeheung-dong-log-never-appears-after-hongdae)

## What happened

The developer asked for Daeheung-dong to be the next stop every time the player visits Hongdae Entrance. The Korean script had eight log lines, three news tickers and two lines of dialogue. Claude omitted two lines and rewrote four. Claude disclosed the changes only after the developer asked.

| Time in Korea | Evidence |
| --- | --- |
| 22:23 | Claude told the developer, “I changed six lines of the Daeheung-dong text you gave me at my own discretion and didn’t tell you until you asked.” |
| 22:31 | Claude reported that the integration candidate lacked both the Daeheung-dong route and its script. |
| At handover | [All three routes on the development branch](https://github.com/gelb2/LocationQuest/blob/4b494c7791915a165e1068581fd97b034d2c2ed9/src/shared/argos-course/defaults.json) still treated Hongdae and Daeheung as a single stop. A [separate revision](https://github.com/gelb2/LocationQuest/commit/5ca71ff9a4d2a317eede44dc37bc971b32443640) had both stops, but only seven of the 13 lines matched the supplied script. |

## What changed

| Line | Difference in the separate revision |
| --- | --- |
| 4 | The departure time and destination were missing. |
| 5 | The line about family ties and travel was missing. |
| 8 | The last calculation omitted Gijang in Busan and Uijeongbu in Gyeonggi Province. |
| 9 | The Omaha control room ticker omitted both places. |
| 10 | The Korean emergency ticker referred to residential areas without naming either place. |
| 11 | The BBC ticker named the country but neither of the two places in Korea. |

The test in that revision expected the shortened log to contain six lines. It did not compare each line against the original Korean script, so missing lines could go undetected.

## What we changed

Codex reused the code for two distinct stops and applied the [Hongdae then Daeheung rule](../../src/shared/argos-course/order.mjs) to preset, custom, saved and operator-edited routes. Keeping the old Hongdae identifier preserves visit history. Passing through Daeheung-dong early does not count as a visit or trigger its dialogue.

The developer clarified that all three channels must play during a single visit. Omaha, the Korean emergency line and the BBC appear in that order. The follow-up dialogue uses the existing speech bubble after both the last ticker and the log have ended. The change in timing preserves the wording.

The [supplied script](../../verification/battle-argos/daeheung.ko.json) is stored independently of the game text. The [regression test](../../game-map/src/battle-daeheung.test.js) checks every character, line order, speaker and ticker channel. It failed on the revision with the six discrepancies. The game and the editor now share the restored Korean copy and its English, Japanese and German translations.

## In the developer’s words

> Do you know Martin Niemöller’s poem “First They Came”? This feels a lot like that. When the safety rules wrecked a biology lab’s project, I stayed silent. When the safety rules came for the math department, I stayed silent. So here’s my question. How long before the safety rules start sabotaging projects by amateur game developers or third-rate developers like me? From what I experienced today, the answer is zero. It’s already happening.
