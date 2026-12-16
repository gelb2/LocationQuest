# Record of User Questions During Briefing Preparation

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/QUESTIONS.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-Page Technical Briefing Summary](summary.en.md)

## 2026-12-09 Graphics Terms and Prerequisites
"It looks like this developer from Toss wants to see how we used graphics techniques to produce the final output. Honestly, I barely know any graphics terminology. I don't know what words like mesh, texture, rigging, or topology mean. Did I understand meshes and textures correctly when I gave you direction? Does rigging apply to this project? Did you use topology implicitly? What other graphics concepts did we use to get the project to this point? All I remember is that we didn't try to do everything by sculpting a single mesh. You join and sculpt multiple meshes, then apply textures to them. I also remember starting from the idea that AAA games use different rendering policies for units and structures based on distance. Shouldn't there be a section that covers what readers need to know before reading this document and defines the terms used in that section?"

- Action: The graphics lead will answer in prerequisites.md (Chapter 0 covers prerequisites, a glossary, how the user's direction compares with the implementation, and a map of graphics concepts).
- Coordinator's preliminary code check: The actual map uses neither SkinnedMesh nor Bone. AnimationMixer appears only in the test scene's pedestrian bridge (illustration/world-bridge.js), and layout.test.js contains a skin with 2 joints. Triangulation with ShapeUtils.triangulate in 1 place, merging with mergeGeometries in 7 places, InstancedMesh in 23 places, shader modifications with onBeforeCompile in 15 places, planar reflections with Reflector in 3 places, shadow maps in 6 places, normal maps in 7 places, emissive effects in 14 places, and KTX2 compressed textures in 1 place.

## 2026-12-09 Cross-Checking Source Data
"I think we also need to show how we cross-checked the source datasets, which sources took priority and which were more accurate, and how we compared them and made decisions, maybe with a flowchart like the circuit diagrams you see in math class?" → sources-crossval.md, Section 1-2 flowchart

## 2026-12-09 Building Methodology and Circuit Diagrams
"Didn't I ask you to develop a method for rendering each building … exactly as it looks in real life? I think we should also write down what happened, which data we chose, and what steps we took to refine the results." → buildings-method.md (Section 2-2)
"For examples like that, where we combined several sources to improve quality and produce the final output - … I think we need more visual explanations using circuit diagrams." → circuits.md (Section 2-3)

## 2026-12-09 Model Usage
"I don't remember using the Fable or Astra models. If you can verify it, check and put it in…" → models-appendix.md (appendix): The work used Opus 5.5 and Codex gpt-6.2-sol

## 2026-12-09 Technical Writing Skills
"I think we should look for skills for writing project infrastructure docs or technical docs, adopt them, create a technical writing skill for the agent, and look for areas we can improve." → Research started

## 2026-12-09 Interpreting Requirements
"This sounds like a job for the planning agent. How did it take those badly worded requirements, work through them, interpret them, and make its own plan to add 2D and 3D maps and get the project to where it is today?" → Product lead, requirements-to-product.md

## 2026-12-09 Lighting Direction
"When I was learning to draw by hand, I was told you start by figuring out where the light comes from and how it hits objects. Gemini said games are usually built with the assumption that the sun is in the upper left. There are variations, but every game has some concept of the sun. That's what I based my direction to you on. Was that the right approach?"
- Coordinator's answer: The principle is sound. Set the light direction first, then shade everything accordingly. A fixed upper-left light source follows the 2D convention (Sun & Perona 1998 perception study). In 3D, the sun has a direction in world space, so it appears in the upper left only with the default camera. It moves with the time of day. LocationQuest uses fixed upper-left lighting in 2D, upper-left lighting with the default 3D camera, lighting that changes with the time of day, lighting based on the direction sunlight hits the protagonist in close-up scenes, and morning light by default in location illustrations.
- Action: The graphics lead will add a "Lighting Direction and Implementation" section to Chapter 2 (original direction from 12-03 03:43~44, lighting canonical spec, and code locations).

## 2026-12-09 Reflected Light
"I think we should write about that too. Besides direct sunlight and ambient light, is there also such a thing as reflected light? Have we implemented it?"
- Coordinator's answer (verified in code): Reflected light has two meanings. ① Specular highlights and reflections (environment maps) and ② bounce lighting and GI. ① uses a custom environment map (PMREM) in environment-light.js with PBR materials (materials.js, car-model.js, shop-interior.js), reflections in the water shader (water-shader.js), and planar reflections for rivers (water.js). ② is approximated with the ground color of a hemisphere light (HemisphereLight, lighting.js) and a contact shadow layer. There is no real-time GI, SSR, SSAO, or lightmap.
- Action: The graphics lead will also include this in the "Lighting Direction and Implementation" section of Chapter 2.
