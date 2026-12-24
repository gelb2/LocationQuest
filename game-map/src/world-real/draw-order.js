// 정본: [가려진 면을 칠하지 않는다](../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 화소를 버리는 명령(discard)이 든 재질은 불투명한 면을 모두 그린 뒤에 그린다. 앞을 막은 면이 이미 있으면 뒤의 화소는 계산하지 않는다.
/** 그리는 차례. 0 버리지 않는 면, 1 버리는 물건, 2 땅, 3 먼 땅과 먼 강. 넓은 땅일수록 나중에 그려 물건에 가린 곳을 칠하지 않는다. */
export const groundRank = 2, farRank = 3;
const cutting = /\|(battle-cover|instance-dither|lod-in|lod-out)/;

/** 재질마다 한 번만 정하고, 셰이더를 고쳐 판이 바뀌었을 때만 다시 정한다. */
export function drawRank(material) {
  if (material.rankedAt !== material.version) {
    material.rankedAt = material.version;
    material.rank = material.userData.drawRank ?? (material.alphaTest > 0 || material.alphaHash || cutting.test(material.customProgramCacheKey()) ? 1 : 0);
  }
  return material.rank;
}

/** three.js 의 불투명한 면 차례에 위의 차례만 끼운다. */
export function opaqueOrder(a, b) {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || drawRank(a.material) - drawRank(b.material) ||
    a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
}
