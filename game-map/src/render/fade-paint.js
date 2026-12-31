// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
// 거리 단계를 바꾸는 0.25초 동안만 입는 재질. 나타나는 모형과 사라지는 모형이 화면의 점을 나눠 갖는다.
import { patchMaterial, screenDither } from '../world-real/lod.js';

/** 들어오는 모형과 나가는 모형의 방향. */
const entering = { value: 1 }, leaving = { value: -1 };
/** `blend` 는 바꾼 정도({ value: 0~1 })다. 재질은 로딩에서 `prepare` 로 모두 만들어 두고, 단계를 바꿀 때는 `of` 로 꺼내기만 한다. 재질의 목록도 받는다. */
export function fadePaints(blend) {
  const paints = new Map(), lists = new Map();
  function prepare(source, outgoing) {
    if (Array.isArray(source)) {
      if (!lists.has(source)) lists.set(source, [false, true].map(out => source.map(material => prepare(material, out))));
      return lists.get(source)[Number(outgoing)];
    }
    let pair = paints.get(source);
    if (!pair) {
      pair = [false, true].map(out => {
        const material = source.clone();
        material.onBeforeCompile = source.onBeforeCompile;
        material.customProgramCacheKey = () => source.customProgramCacheKey();
        // 두 방향은 글과 이름이 같아 셰이더 하나를 쓴다. 두 비교가 서로 반대라 경계의 점도 한쪽만 그린다.
        patchMaterial(material, 'lod-fade', shader => {
          shader.uniforms.unitBlend = blend;
          shader.uniforms.unitSide = out ? leaving : entering;
          shader.fragmentShader = 'uniform float unitBlend;\nuniform float unitSide;\n' + screenDither + '\n' + shader.fragmentShader.replace('#include <alphatest_fragment>',
            '#include <alphatest_fragment>\nif (unitSide < 0. ? screenDither() < unitBlend : screenDither() >= unitBlend) discard;');
        });
        return material;
      });
      paints.set(source, pair);
    }
    return pair[Number(outgoing)];
  }
  return {
    prepare,
    of: (source, outgoing) => (Array.isArray(source) ? lists : paints).get(source)[Number(outgoing)],
    dispose() {
      for (const pair of paints.values()) for (const material of pair) material.dispose();
      paints.clear();
      lists.clear();
    },
  };
}
