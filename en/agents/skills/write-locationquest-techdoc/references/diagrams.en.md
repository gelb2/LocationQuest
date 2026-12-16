# Diagrams

[안내](../../../../../CANONICAL.md#문서-등급) · [PRD](../../../../../PRD.md) · English translation · [한국어 원문](../../../../../.agents/skills/write-locationquest-techdoc/references/diagrams.md)

[Guide](../../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../../PRD.en.md) · [Technical Documentation Skill](../SKILL.en.md) · [Glossary](../../../../GLOSSARY.en.md)

When structure, sequence, states, and decision branches appear only in prose, readers have to reconstruct the diagram in their heads. Add a diagram when it meets a condition below, and keep its source as text. The notation rules come from the C4 model's notation and review checklist. [Sources used](sources.en.md)

## When to Draw a Diagram

| Condition | Diagram type | Mermaid syntax | LocationQuest example |
| --- | --- | --- | --- |
| The system connects to three or more external people or services | System context diagram | `flowchart` | Participants, operators, Vercel, Neon, map data sources |
| Three or more runtime units connect | Container diagram | `flowchart` + `subgraph` | Next.js app, API, PostgreSQL, static map files, MCP |
| A request goes through three or more steps | Sequence diagram (dynamic diagram) | `sequenceDiagram` | Accept mission → start photo session → send photo → receive submission → check → decide |
| There are three or more states | State diagram | `stateDiagram-v2` | Mission offered, accepted, submission received, confirmed, expired |
| Two or more decision branches overlap | Decision flowchart | Diamond branches in `flowchart` | Within or outside 15m of the photo location, location accuracy within or beyond 30m, before or after the deadline |
| What gets deployed where | Deployment diagram | `flowchart` + `subgraph` | Vercel functions, static files, Neon, photo storage |
| Source data passes through several stages to produce an output | Schematic (data flow) | Generated from node and edge tables | Building footprints and building register → height and facade rules → building layer in terrain tiles |
| Values change over time, or distances or sizes need comparison | Line chart, bar chart, or ruler diagram | Image file (source data in a table) | Changes in the share of stops over time, display distance for each object on a 0~1,600m ruler |

The 2026-12-09 briefing review found sections that needed diagrams and had only prose and tables: tile streaming rules (3×3 terrain tiles, 820m around the streaming origin, a 1,500m ring, 16 tile slots), the grid of 556 terrain tiles, LOD by distance, the dynamic resolution sequence, the steps from the working folder to production deployment, the production DB change sequence, and the photo intake flow.

## Drawing Rules

1. Give each diagram a title that states its type and scope (`컨테이너 그림: LocationQuest 웹과 사진 검사기` (Container diagram: LocationQuest web app and photo checker)). Use one C4 level per diagram. If the diagram gets crowded, split it into context → container → component diagrams. Use separate deployment diagrams for deployment and sequence diagrams for time order.
2. Add a legend if shapes, colors, lines, or borders carry meaning.
3. Give each element a name, type, and one-line description of its role. Use the names in the [Glossary](../../../../GLOSSARY.en.md). Use the same name and notation wherever an element appears.
4. Draw each arrow in one direction and label its intent with a verb phrase (`사진을 올린다` (Uploads a photo), `발급 함수를 부른다` (Calls the issuing function)). Avoid single-word labels such as `쓴다` (Uses) and `연결` (Connection). Label lines between processes with the technology or protocol (HTTPS, PostgreSQL connection, MCP).
5. Use the exact values and units from the canonical spec in decision flowchart conditions (`위치 오차 15m 이하` (Location error of 15m or less)) and link to the relevant canonical spec below the diagram.
6. Keep the diagram source in Markdown as Mermaid text or as node and edge tables. Always include the source alongside any image.
7. Directly below the diagram, write one sentence that states its conclusion. Readers who cannot see the diagram and search engines can read that sentence.
8. Place the diagram immediately below the chapter summary. Keep it out of the chapter's final section.

## Node and Edge Tables

For diagrams with many elements (the full infrastructure, data flow schematics, and the relationships among canonical specs, code, and checks for each PRD requirement), keep node and edge tables as the source and generate the diagrams from them. Use the column layout from the 2026-12-09 briefing schematic.

Node table:

| id | Name | Type | Column | Row | Measured value |
| --- | --- | --- | --- | --- | --- |
| reg | Building register | Source | 0 | 1 | 37,153 buildings with heights in the register |
| height | Determine height | Process | 1 | 1.5 | 50,193 buildings with values from the register |
| tile | Tile building layer | Output | 4 | 1.5 | 67,307 buildings |

Edge table:

| from | to | Label | Supporting figures |
| --- | --- | --- | --- |
| reg | height | Passes heights and floor counts from the register | 37,153 + 13,040 buildings |
| height | tile | Writes heights to tiles | 67,307 buildings |

| Column | How to fill it in |
| --- | --- |
| `id` | Use a short name in lowercase English letters. Use the same `id` for the same element across diagrams |
| `이름` (Name) | Use the glossary term. Keep it short enough to fit in the diagram box |
| `종류` (Type) | For data flows, use one of `원천` (Source), `처리` (Process), `판정` (Decision), `결과` (Output), or `문제` (Issue). An `문제` (Issue) is a defect that occurred, and its outgoing edge shows how it was fixed. For structure diagrams, use one of `사람` (Person), `시스템` (System), `컨테이너` (Container), `저장소` (Store), or `외부` (External) |
| `열` (Column), `행` (Row) | Diagram layout coordinates. Columns run from left (source) to right (output), and rows run from top to bottom. If nodes represent different points in time, add dates to their names and order the columns chronologically |
| `실측` (Measured value) | Use the value and unit from the [Number Ledger](numbers-terms.en.md#numbers-ledger). If no value is available, use `기록 없음` (No record) |
| `from`, `to` | The `id` from the node table |
| `라벨` (Label) | Use a verb phrase that describes the intent. For edges between processes, add the technology or protocol. Aim for around 15 characters to avoid clipping in the diagram |
| `근거 수치` (Supporting figures) | Record the count passing along the edge and the time of measurement. The count must refer to the same population as the source and destination nodes' `실측` (Measured value) |

Rules for using the tables:

- Use the same population and measurement time for a node's `실측` (Measured value) and its incoming edge's `근거 수치` (Supporting figures). In the 2026-12-09 review, the Chapter 1-2 flowchart mixed the course file branch and the operations screen branch in one graph. A node that received 603 locations showed `운영 DB 49건` (49 production DB records), and a node that received 128 rows sent out 232 locations. If there are two branches, give each branch its own line in the diagram.
- When a number changes in the main text, update the table and regenerate the diagram. Schematic A showed `12판` (12 panels) for exterior walls while the text showed `10종` (10 types), and schematic B was missing a building input edge described in the text.
- When several diagrams share a node, give it the same `id` and notation to connect the diagrams.
- Keep the node and edge tables in an appendix or a collapsible block. They are the diagram source. In the main text, include only the diagram, legend, one-sentence conclusion, and reading order.
- Write diagrams directly in Mermaid when the total number of nodes and edges is ten or fewer.

## Diagram Review

Review each diagram after adding it. This checklist adapts the C4 review checklist to our diagrams.

1. The title states the diagram type and scope.
2. The legend explains the shapes, colors, and lines. The diagram or glossary spells out abbreviations.
3. Each element has a name, type, and role, and the name matches the glossary.
4. Each arrow has a label that describes its intent, and the label matches the arrow's direction.
5. Arrows between processes specify the technology or protocol.
6. Figures match the number ledger and main text, and node values and edge counts refer to the same population.
7. A one-sentence conclusion appears below the diagram.
8. The Mermaid block renders in GitHub preview.
