// 정본: [유닛의 그림자](../../../design/BATTLE-CANON.md#유닛의-그림자)
// 내 전차와 부포에서 따로 움직이는 무리의 이름. 그림자 도형을 짓는 도구(game-mode/tools/unit-factory/shades/own.mjs)와 그리는 코드(shadow-own.js)가 함께 읽는다.
/** `hull` 은 game-mode/src/tank/hull.js 다. */
export const tankBones = ({ tankRoot, chassisPivot, turretYaw, ejectionHatchPivot, rightMissilePod, radarRig, gunPitch, barrels }) => ({
  root: tankRoot, chassis: chassisPivot, turret: turretYaw, hatch: ejectionHatchPivot, pod: rightMissilePod, radar: radarRig, gun: gunPitch,
  ...Object.fromEntries(barrels.map(({ grp }, i) => ['barrel' + i, grp])),
});
export function moduleBones(module) {
  const { head, spinPart, barrelGrp, barrelGrps = [] } = module.userData, all = { root: module, head, spin: spinPart, barrel: barrelGrp, ...Object.fromEntries(barrelGrps.map((each, i) => ['barrel' + i, each])) };
  return Object.fromEntries(Object.entries(all).filter(([, each]) => each));
}
