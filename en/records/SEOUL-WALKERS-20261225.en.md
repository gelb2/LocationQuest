# Frame time before and after adding pedestrians in Seoul

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/SEOUL-WALKERS-20261225.md) · [Walking people](../design/GRAPHICS-RENDERING-CANON.en.md#walking-people)

On 2026-12-25, adding pedestrians in Seoul raised the average frame time by 0.03~0.14ms in all six views. The variation between single runs is larger than this difference. The phone-size values were measured on a Mac with only the screen size changed.

"Before" is `ad73d8876`, without pedestrians. "After" is `01b54fccb`, with pedestrians. The runs used headless Chrome with vertical sync off and alternated between the two builds, four runs of 1.3 seconds each. Times are in ms, and load is the Mac's one-minute average. Each cell shows before → after.

| View | People drawn | Average | Difference | 95th percentile | Longest frame | Draw calls | Triangles | Load |
| --- | ---: | --- | ---: | --- | --- | --- | --- | ---: |
| Desktop, Hongdae | 43 | 4.520 → 4.663 | +0.143 | 7.2 → 7.7 | 159.0 → 31.9 | 352 → 356 | 1,795,512 → 1,828,096 | 56.0 |
| Desktop, Gangnam | 52 | 3.204 → 3.267 | +0.063 | 5.1 → 5.1 | 99.7 → 9.8 | 228 → 229 | 816,895 → 836,003 | 52.0 |
| Desktop, Euljiro | 28 | 4.617 → 4.670 | +0.053 | 6.5 → 6.6 | 33.3 → 20.3 | 301 → 302 | 2,221,560 → 2,230,755 | 52.2 |
| Phone size, Hongdae | 23 | 2.285 → 2.311 | +0.026 | 3.8 → 3.7 | 11.5 → 5.9 | 159 → 160 | 881,633 → 892,953 | 48.0 |
| Phone size, Gangnam | 26 | 2.165 → 2.238 | +0.073 | 3.6 → 3.8 | 11.1 → 5.7 | 153 → 154 | 548,925 → 560,405 | 47.4 |
| Phone size, Euljiro | 16 | 2.165 → 2.240 | +0.075 | 3.5 → 3.5 | 149.4 → 8.9 | 141 → 142 | 599,354 → 604,505 | 46.4 |

- The longest frame did not get shorter because of the pedestrians. Those spikes came from other work on the Mac while the load was 46~56.
- One of the four "after" runs (5.469ms) raised the desktop Hongdae average. The median of the four runs is 4.50ms both before and after.
- Pedestrians take one draw call. In the desktop Hongdae view, the build without pedestrians also varied between 349 and 355 draw calls. The other five views each rose by exactly one.
- Pedestrians cast no sun shadows. They have only a contact shadow under their feet.
