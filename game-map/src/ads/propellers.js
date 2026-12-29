// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 축은 기체 안의 좌표(m)다. 앞은 -z, 오른쪽은 +x다.
export const adPropellers = {
  // DuskSortie c57c7ab의 herculesEngine. 반대쪽 날개에는 같은 기하를 뒤집어 놓는다.
  transport: { hubs: [[5.05, 1.61, -6.6], [10.2, 1.87, -6.6], [-5.05, 1.61, -6.6], [-10.2, 1.87, -6.6]], blades: 6, radius: 2.104 },
  duster: { hubs: [[0, -.02, -2.46]], blades: 2, radius: 1.065 },
};

/** 화면에 보이는 회전. 같은 날이 매 프레임 같은 자리에 겹치지 않게 초당 날 사이 간격 5.5칸을 돈다. */
export function adPropellerAngle(kind, seconds, x = 0) {
  const pitch = 2 * Math.PI / adPropellers[kind].blades;
  return (x < 0 ? -1 : 1) * (seconds * 5.5 % 1) * pitch + x * .14;
}
