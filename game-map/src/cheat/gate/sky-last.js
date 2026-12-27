// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [가려진 면을 칠하지 않는다](../../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 게임은 하늘을 맨 먼저 그린다(world-real/sky.js 의 renderOrder -20). 켜면 불투명한 것을 모두 그린 뒤에 그려, 건물과 땅에 가린 화소의 구름 셈을 뺀다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:sky-last');
/** 불투명한 것(0)의 뒤, 뒤의 색에 섞어 그리는 가는 것(world-real/thin-parts.js 의 1)의 앞. 가는 것이 하늘 위에 놓이려면 하늘이 먼저 있어야 한다. */
export const skyTurn = .5;
/** 하늘의 메시. 이름이 없어 재질이 읽는 값으로 찾는다. */
export const isSky = object => Boolean(object.material?.uniforms?.cloudLight && object.material.uniforms.zenith);

export function openSkyLast({ renderer, count, root }) {
  const find = () => root()?.children.find(isSky);
  return {
    has: () => Boolean(find()),
    start() {
      const sky = find();
      if (!sky) return;
      const gl = renderer.getContext(), { renderOrder } = sky, own = ['onBeforeRender', 'onAfterRender'].map(key => [key, Object.hasOwn(sky, key), sky[key]]), [[, , before], [, , after]] = own;
      sky.renderOrder = skyTurn;
      // 공 모양 하늘의 반지름은 1,420m 라 능선보다 가깝다. 깊이의 범위를 가장 먼 값 하나로 눌러, 아무것도 그리지 않은 화소에만 칠해지게 한다.
      // 도형과 셰이더, 잘라 내는 면은 그대로라 거울에서도 같은 자리에 칠한다. 하늘은 깊이를 적지 않으므로 뒤의 단계가 읽는 깊이도 같다.
      sky.onBeforeRender = function (...all) { before.apply(this, all); gl.depthRange(1, 1); count(); };
      sky.onAfterRender = function (...all) { gl.depthRange(0, 1); after.apply(this, all); };
      return () => {
        sky.renderOrder = renderOrder;
        for (const [key, had, value] of own) if (had) sky[key] = value; else delete sky[key];
      };
    },
  };
}
