# Numbers and terminology

[안내](../../../../../CANONICAL.md#문서-등급) · [PRD](../../../../../PRD.md) · English translation · [한국어 원문](../../../../../.agents/skills/write-locationquest-techdoc/references/numbers-terms.md)

[Guide](../../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../../PRD.en.md) · [Technical documentation skill](../SKILL.en.md) · [Glossary](../../../../GLOSSARY.en.md)

A value alone is insufficient for comparison. Include its unit, what it describes, the conditions, the date and time, and the source so readers can match it to the same figure in another document. Use one term per concept so the same term always refers to the same thing. The examples below came up during the 2026-12-09 technical briefing review.

## Numbers

1. For each figure, include the value, unit, what it describes, the conditions (device, browser, version, and data volume), when it was measured, and a link to the source.
   - Before: `열림 1.9~3.1초`
   - After: `<구역>, <기기·브라우저>, <화면 조건>에서 지도 주소를 연 때부터 첫 3D 장면이 보일 때까지 1.9~3.1초(<YYYY-MM-DD>, <측정 기록 링크>)`
2. Identify each figure using a category from the [Types of figures](#types-of-figures) table. Report values only for devices you measured. Use measurements to determine whether a device is slow.
3. Record each figure in one place in the canonical spec that owns it. Link to that section from other documents. For figures also defined as code constants, such as the 15m photo spot radius and the request limit, link to the code that defines them.
4. Give the before and after values along with the measurement conditions used for both. Include the actual values alongside any ratio (`드로우콜 441 → 332회, 광주 지상 시점, 평면 반사(planar reflection)를 보일 때만 그리게 고친 뒤`).
5. Use `YYYY-MM-DD` for dates and specify KST for times. Use one notation per unit throughout the document (avoid mixing `ms` and `밀리초`).
6. Use the same name for measurements of the same thing. Use different names when the measurements differ. On first use, define each measurement by what the user selects and what must appear to end the measurement.
7. State the denominator for each ratio (`대장 값 없음 19%(광주시 지번 58,364채 기준)`).
8. For monetary amounts, follow the [report skill](../../write-locationquest-report/SKILL.en.md#customer-reports) and the [quote skill](../../write-locationquest-quote/SKILL.en.md).

| Issue observed | Rule violated | How to fix it |
| --- | --- | --- |
| The commit count varied by chapter: 911 (including merges), 909 (sum of daily counts), 428 (excluding merges), and 445 (368 with trailers + 77 from Codex) | 1, 3 | Set the branch, date range, and whether to include merges. Recount and put the figures in one table in the numbers ledger. Label PR counts and commit counts with their respective units |
| The count of stops passed within 8m mixed two populations: 621/1,184 (based on course generation) and 603/1,145 (based on the operations screen) | 1, 7 | Choose one default figure for the main text and label the other figure with the population it represents |
| Three sections reported different worker memory figures for the build memory incident: 15~24GB, 21~24GB, and 17~18GB | 3 | Use the original records to resolve the discrepancy. Give the details in one section and link to it from the other sections |
| The frame-time thresholds p95 16.7ms and 25ms appeared without an explanation of how they related | 2 | Label each figure by type and put them on one line, as in `목표 16.7ms(회귀 검사)` and `실기기 점검 통과선 25ms` |
| Readers could not tell whether opening, first open, first screen, and 3D scene display referred to the same measurement | 6 | Define one name for the measurement and use other names for distinct measurements |
| The 441 in the 332~441 draw call range came from before the change | 4 | Report the current value in the main text and give the before and after values in the change record |

### Types of figures

| Type | Meaning | Evidence to include | Example |
| --- | --- | --- | --- |
| Measured value | A value obtained by measuring | Link to the run record or test output, plus the device, version, and measurement time | `탭 메모리 <값>MB(<YYYY-MM-DD>, <구역>, <기기·브라우저>, <측정 기록 링크>)` |
| Target | A pass criterion set by the canonical spec | The relevant section of the canonical spec | `프레임 16.7ms([프레임 목표](../../../../design/RENDERING-STRATEGY-CANON.en.md#frame-rate-target))` |
| Upper limit | A value enforced by code or configuration | Link to the code that defines the constant | `구역 파일 압축 합 1.9MB 이하([크기 검사](../../../../../game-map/src/regions.test.js))` |
| Estimate | A value obtained by calculation | Formula and inputs | `1만 명 행은 1,000명 측정을 비례로 늘린 값` |

### Numbers ledger

When multiple documents or chapters use the same count (commits, buildings, stops, photo spots, or terrain tiles), keep one ledger table and cite it from the main text. Append a row for each point in time and preserve earlier rows as written.

| Item | Value | Unit | Scope of count | Reference commit | Count time (KST) | Counting method |
| --- | --- | --- | --- | --- | --- | --- |
| Terrain tiles | 556 | tiles | Gwangju 960m grid | `<커밋>` | `<YYYY-MM-DD HH:MM>` | `<명령>` |

- If a count changes over time (93·96·132·232 photo spots), record each value at its point in time in the ledger and identify which point in time the main text refers to.
- Put counts from successive stages (Gyeonggi-do buildings → expanded extraction → Gwangju land parcels → buildings in terrain tiles) in one table, ordered from top to bottom. At each stage, state the denominator and explain any exclusions.
- Use ledger values in diagram nodes and edge labels as well. Regenerate the diagram when you update the main text.

## Terminology

1. The [glossary](../../../../GLOSSARY.en.md) is the sole canonical spec for terminology. Its columns are `쓰는 표기 | 쓰지 않는 표기 | 한 줄 정의 | 담당 정본 | iOS 독자 풀이 필요`. Link to the glossary from each chapter and keep terminology tables there.
2. Use one term per concept. If the code name (table or function) differs from the UI name, record both in the glossary. In canonical specs and work records, put the code name after the UI name (`촬영 세션(capture_sessions)`). In UI copy, use only the UI name.
3. Explain each acronym and product name in one line on first use in each document. Always explain terms whose `iOS 독자 풀이 필요` column is set to `예` (`MCP(AI 앱이 게임 기록을 읽고 미션을 받는 연결)`).
4. If one term has two meanings, assign a different term to each meaning. Include the size when naming spatial units of different sizes (`12m 하이트맵 셀`, `120m 그리드 셀`).
5. Use [standard industry terms](#standard-industry-terminology) for graphics and engine concepts. When you use a project-specific term for a concept with no industry term, such as a game rule or an operations concept, put the closest industry concept in parentheses on first use.
6. When you create a term, add a row to the glossary in the same change. Use glossary terms when defining rules.
7. When editing a canonical spec or guide, replace disallowed terms with the preferred terms in the section you are editing. Preserve the original wording in user quotes.

| Issue observed | Rule violated | How to fix it |
| --- | --- | --- |
| `칸` had more than ten meanings, including reusable slots (16 chunk slots), spatial units (120m cells and 80 cells in a 12m elevation grid), five window bays, and 0.45m shader cells | 4 | Use `타일 슬롯` for reusable slots and `○○m 그리드 셀` for spatial units |
| `층` referred to both building stories and layers in chunk files (building stories and 7 layers) | 4 | Use `레이어 파일` for files and reserve `층` for building stories |
| `촬영 지점` referred to both the coordinates used to validate a photo (15m radius) and the position of a 3D camera | 4 | Use `촬영 지점` for the validation coordinates and `시점 자리` for the camera position |
| Building counts mixed `동` and `채`, and `동` also appeared in the term for an administrative neighborhood | 2 | Use `채` as the unit for buildings |
| Chapter 0 used `메쉬` and the main text of Chapter 2 used `메시` | 2 | Use `메쉬`, the user's spelling and a standard industry spelling, and give the original English term (mesh) on first use |
| `기준` referred to a minimum threshold, criteria for adopting the original screen, a frame-time regression baseline, and a reference folder | 4 | Qualify `기준` to show what it refers to (`최소 기준선`, `채택 기준`, `회귀 기준값`, `기준 폴더`) |
| OPEN CRAB and Heavy Mech appeared without explanation, so readers missed that they served as quality benchmarks | 3 | Add a one-line definition to the glossary and explain each term on first use |
| Graphics terms such as vertex, normal map, shadow map, frustum culling, HLOD, and ETC2 appeared without definitions | 3 | Give each term a plain-language definition and its iOS equivalent in the glossary. On first use in the main text, add the original English term and a brief explanation in parentheses |
| Owner names (server·graphics·cms·product), PRD LQ-05, FSD, HELD, and worktree appeared before their definitions | 3 | Explain them or link to the glossary on first use. Refer to chapters by their document-wide numbers | 
| The project coined names such as “main character model,” “distant land,” and “floor plan” for established industry concepts | 5 | Use `히어로 에셋`, `원거리 LOD 지형`, and `스플랫 맵` |

### Standard industry terminology

2026-12-09 user feedback: “These look like literal translations of graphics terms,” “So do Americans actually say ‘triangle’ when they’re doing graphics work?”, and “Then I think we should also explain what polygons, triangles, tris, and vertices are.”

1. For graphics and engine terms, use the Korean loanword spellings found in the Korean Unity and Unreal docs and used in the industry. Readers should be able to search for those exact terms in industry resources, engine stats screens, and job postings.
2. Avoid translating English terms literally into Korean or coining new names based on their meanings. Put explanations in the definition column or in parentheses.
3. Give the original English term in parentheses on first use only (`드로우콜(draw call)`, `트리스(tris)`). Use only the standard industry term after that.
4. Replace project-specific names for industry concepts with the standard industry terms. Keep project-specific terms that have no industry equivalent (course, photo location, stop). In graphics explanations, add the closest industry concept in parentheses.
5. Keep code names (`GeometryBatch`, `toCreasedNormals`) and quoted user wording unchanged.
6. Define these four basic terms first: vertex, triangle, tris (triangle count), and polygon. In game development, poly count and triangle count are used interchangeably.

| Incorrect wording (literal translations or coined terms) | Recommended Korean spelling | Original English term |
| --- | --- | --- |
| vertex, corner point | 버텍스 | vertex |
| triangle | 트라이앵글 | triangle |
| triangle count | 트리스, 폴리곤 수 | tris, poly count |
| mesh (spelled 메시) | 메쉬 | mesh |
| group of shapes | 지오메트리 | geometry |
| material | 머티리얼 | material |
| normal | 노멀 | normal |
| shadow chart, shadow map | 섀도우맵 | shadow map |
| drawing command | 드로우콜 | draw call |
| combining | 메쉬 병합, 배칭 | mesh merge, batching |
| simplification by distance | LOD | level of detail |
| excluding objects outside the view, truncated-pyramid culling | 프러스텀 컬링 | frustum culling |
| rendering cutoff | 드로우 디스턴스 | draw distance |
| multiple sampling | MSAA | multisample anti-aliasing |
| pixel scaling factor | DPR | device pixel ratio |
| lowering image quality | 동적 해상도 | dynamic resolution |
| piece of land | 지형 타일 | terrain tile |
| height grid, elevation grid | 하이트맵 | heightmap |
| floor plan | 스플랫 맵 | splat map |
| distant land | 원거리 LOD 지형 | far-field terrain proxy |
| main character model | 히어로 에셋 | hero asset |
| protrusion | 익스트루드 | extrude |
| worker thread | 웹 워커 | Web Worker |
| river mirror | 평면 반사 | planar reflection |
| light bleed | 블룸 | bloom |

The [glossary](../../../../GLOSSARY.en.md) lists all the term mappings and the sources for the recommended spellings (the Korean Unity Manual, the Korean Unreal documentation, and the three.js documentation).

### Glossary checks

There are no automated checks yet for whether entries in `쓰지 않는 표기` (Terms to avoid) appear in the body text or whether terms marked `iOS 독자 풀이 필요: 예` (Explanation needed for iOS readers: Yes) have a parenthetical explanation on first use. When editing a document, search for each entry in the glossary’s `쓰지 않는 표기` (Terms to avoid) column.

```sh
grep -n -e '촬영점' -e '그리기 명령' -e '그림자 지도' -e '삼각형' -e '정점' 고친-문서.md
```
