// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 작전의 네 길에서 전차가 상판을 뚫고 지나던 이음. 위의 것과 밑면까지의 틈은 verification/drive/low-roads.mjs 로 쟀다.
// 두 끝은 도시 격자 좌표(m)다. 상판의 높이나 도로망의 길목이 바뀌면 그 도구로 다시 재어 고친다.
export const lowLinks = [
  ['강변북로 연결로 475189351', 1.3, [-15538, 2099], [-15488, 2179]],
  ['서빙고고가차도', 3.3, [-10139, 3975], [-10096, 3916]],
  ['서빙고고가차도', 2.8, [-10119, 3934], [-10083, 3856]],
  ['서빙고고가차도', 1.6, [-10031, 3786], [-10045, 3777]],
  ['양평교 앞의 땅', 1.3, [-20348, 2173], [-20336, 2198]],
];

/** 아홉 구간에서 전차가 떨어지던 이음 가운데, 빼도 길이 25m 넘게 늘지 않는 것. 숫자는 떨어진 높이(m)다. 같은 도구의 자동 주행으로 쟀다. */
export const fallLinks = [
  ['강남터미널고가도로', 1.66, [-10155, 5922], [-10191, 5823]],
  ['두모교 남쪽', 1.51, [-8796, 2268], [-8774, 2221]],
];

/** 두 상판이 겹쳐 비스듬히 넘나드는 이음마다 떨어지거나 상판을 뚫는 자리. `z` 를 가로지르는 100m 넘는 이음은 `keep` 만 남긴다. 성수대교 위로 언주로 고가가 겹친다. 앞의 셋은 고가를, 뒤의 넷은 다리의 서쪽 차로를 따라간다. */
export const onlyLinks = [{
  name: '성수대교 북쪽', z: 2500, x: [-7260, -7060], keep: [
    [[-7192, 2882], [-7106, 2187]], [[-7192, 2882], [-7061, 1815]], [[-7192, 2882], [-7074, 1920]],
    [[-7173, 2580], [-7074, 1814]], [[-7173, 2580], [-7086, 1920]], [[-7173, 2580], [-7122, 2198]], [[-7173, 2580], [-7108, 2094]],
  ],
}];

/** `links` 는 `[길목, 길목, 종류]` 를 이어 적은 배열이다. 도로망에 없는 이음이 목록에 있으면 자료가 바뀐 것이므로 멈춘다. */
export function withoutLowLinks(nodes, links, list = [...lowLinks, ...fallLinks], only = onlyLinks) {
  const key = (a, b) => [a.join(), b.join()].sort().join('|'), left = new Map(list.map(([name, , a, b]) => [key(a, b), name])), out = [];
  const at = i => [nodes[i * 2], nodes[i * 2 + 1]], shut = new Set(left.keys()), kept = new Set();
  for (const { name, keep } of only) for (const [a, b] of keep) { kept.add(key(a, b)); left.set(key(a, b), name); }
  const crosses = (a, b) => only.some(({ z, x: [west, east] }) => {
    const x = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]);
    return (a[1] - z) * (b[1] - z) < 0 && x > west && x < east && Math.hypot(a[0] - b[0], a[1] - b[1]) > 100;
  });
  for (let i = 0; i < links.length; i += 3) {
    const a = at(links[i]), b = at(links[i + 1]), id = key(a, b);
    left.delete(id);
    if (!shut.has(id) && (kept.has(id) || !crosses(a, b))) out.push(links[i], links[i + 1], links[i + 2]);
  }
  if (left.size) throw new Error('도로망에 없는 이음: ' + [...left].join(' '));
  return out;
}
