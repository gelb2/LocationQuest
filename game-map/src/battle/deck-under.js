// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 다리 밑을 가로지르는 길을 고른다. 땅의 다리는 길에 높이가 없어 다리 위의 차에게도 밑의 길이 가장 가까운 길로 잡힌다.
// 그러면 그 길에서만 갈 수 있는 것으로 계산해 나머지 적이 길을 잃고, 새 적은 밑의 길에만 나온다.
import { containsPoint } from '../mapped/polygon-coverage.js';

const step = 1.5;
const side = ([ax, az], [bx, bz], [x, z]) => (bx - ax) * (z - az) - (bz - az) * (x - ax);

/** 끝점을 나누지 않고 가운데서 엇갈리는 두 구간인지. */
function crosses(a, b, c, d) {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/**
 * 구간마다 다리 밑으로 지나가면 1을 적는다. 상판 안에서 물을 건너는 길이 다리 위의 길이고,
 * 그 길과 이어지지 않은 채 엇갈리며 상판 안에서 물을 지나지 않는 길이 밑의 길이다. `above` 를 주면 다리 위의 구간에 그 상판의 높이를 적는다.
 */
export function linksUnder(nodes, links, decks, wet, above) {
  const under = new Uint8Array(links.length / 3);
  for (const deck of decks) {
    let w = Infinity, n = Infinity, e = -Infinity, s = -Infinity;
    for (const [x, z] of deck.ring) { w = Math.min(w, x); e = Math.max(e, x); n = Math.min(n, z); s = Math.max(s, z); }
    const on = [];
    for (let i = 0; i < under.length; i++) {
      const a = nodes[links[i * 3]], b = nodes[links[i * 3 + 1]];
      if (Math.min(a[0], b[0]) > e || Math.max(a[0], b[0]) < w || Math.min(a[1], b[1]) > s || Math.max(a[1], b[1]) < n) continue;
      const count = Math.max(1, Math.ceil(links[i * 3 + 2] / step));
      let inside = false, water = false;
      for (let k = 0; k <= count && !water; k++) {
        const x = a[0] + (b[0] - a[0]) * k / count, z = a[1] + (b[1] - a[1]) * k / count;
        if (x < w || x > e || z < n || z > s || !containsPoint(deck, [x, z])) continue;
        inside = true;
        water = Boolean(wet(x, z));
      }
      if (inside) on.push({ i, a, b, water, group: on.length });
    }
    // 상판 둘레 안에서 길목을 나눠 쓰는 구간은 같은 높이다.
    const near = ([x, z]) => x > w - 2 && x < e + 2 && z > n - 2 && z < s + 2;
    for (const p of on) for (const q of on) if (p.group !== q.group && [p.a, p.b].some(node => (node === q.a || node === q.b) && near(node))) {
      const from = q.group;
      for (const each of on) if (each.group === from) each.group = p.group;
    }
    const over = new Set(on.filter(link => link.water).map(link => link.group));
    const low = new Set(on.filter(p => !over.has(p.group) && on.some(q => over.has(q.group) && crosses(p.a, p.b, q.a, q.b))).map(link => link.group));
    for (const { i, group } of on) { if (low.has(group)) under[i] = 1; if (above && over.has(group)) above[i] = deck.deckY; }
  }
  return under;
}
