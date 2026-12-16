# Rigging Procedure Canonical Spec

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../design/RIGGING-CANON.md)

[Canonical spec](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md)

2026-12-03 · [Visual Design Canonical Spec](../VISUAL-DESIGN-CANON.en.md)

Choose pivots, shaders, or skinning based on the movement. OPEN CRAB used part rotation for crew members, shaders for flags, and skinning for regular seagulls. [Analysis of the original graphics](../../references/GameDevResearch/research/analysis/open-crab-graphics-20261109.md)

## Rigging and Animation

| Desired effect | Implementation | What to check |
| --- | --- | --- |
| Doors, signs, and moving parts | Separate the fixed body from the moving mesh and place the pivot at the hinge or on the axis of rotation. Animate the local transform with code or a glTF clip. | At rest, midway through the motion, and at the end, the part stays attached to the body and does not clip through walls or floors. |
| Water surfaces, flags, and foliage tips | Vary the amplitude by position in the shader and keep attachment points fixed. | Motion does not jump at loop boundaries, when an object comes back into view, when the viewport shrinks, or in battery saver mode. |
| Deforming people and animals | Set up topology for joint bends in the neutral pose. Bake animation from the Blender control rig into keyframes on the deform bones. Correct areas that bend sharply, such as hands, elbows, and knees, in extreme poses and limit each vertex to 4 influences for the web. | Inspect glTF `skin.joints`, `inverseBindMatrices`, `JOINTS_0`, `WEIGHTS_0`, and the clips. Joint indices must be within the skin’s joint range. Weights must be finite and nonnegative and sum to 1 within quantization error. |
| Multiple characters | Instances can share geometry and materials. Give each clone its own skeleton and animation state, and control its default pose and playback speed independently. | Changes to one instance’s playback time or state do not affect the other. Release an instance’s animation and skin resources when it leaves the scene. |

For the first technical check, use one rigid door or sign, one small test mesh that deforms, and one clip to verify the export boundary. If you use animated characters in a representative scene, review walking, idling, transitions, ground contact at the start and end, pose loops, and rig interference from both close-up and wide camera views. At runtime, compare the original Blender poses with the Three.js results at fixed playback times. Pause the animation clock as required by the scene state. When resuming after a long delay, do not replay every missed frame. [Khronos glTF skinning and animation specification](https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc) · [Three.js AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html) · [Three.js SkeletonUtils](https://threejs.org/docs/pages/module-SkeletonUtils.html)

## From Blender to the Browser

1. Set the axes, units, pivots, and neutral pose. Arrange the mesh faces around bends such as elbows and knees.
2. Set up the deform bones and their parent relationships, and normalize the weights. Check joints and ground contact in extreme poses, then bake the control rig constraints into keyframes on the deform bones for the web.
3. Name the required clips and check their start and end poses, ground contact, joint interference, and loop boundaries.
4. Check the GLB skin, bones, inverse bind matrices, JOINTS_0, WEIGHTS_0, and clips. Compare Blender and Three.js using the same camera and playback time, and check the state of multiple instances.
5. Save the original .blend file, the moving part and bone names, the GLB, the clip names, durations, and loop settings, and comparison screenshots taken at the same playback time. Clean up playback, skin, and shared resources when the view closes.

## Verification Scope

In synthetic output from Blender 5.2.0 LTS, we verified 2 joints, normalized weights for 6 vertices, and 2 animation clips covering part animation and skinning. Browser playback of production assets and testing on phones are still pending.
