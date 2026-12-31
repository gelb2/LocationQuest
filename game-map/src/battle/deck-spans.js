// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 다리를 교각 자리에서 칸으로 나눈다. 칸마다 자리·크기·체력을 갖는다.
import { boxOf } from '../mapped/area-index.js';
import { bridgeRails, deckThickness } from '../mapped/bridge-details.js';
import { footSpanCount, walksOver } from '../mapped/footbridges.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { rubbleMat } from '../../../game-mode/src/world/buildings.js';
import { addBox, emptyBox } from './shadow-patch.js';
import { isLasting } from './strip-shape.js';
import { upright } from './wall-damage.js';

/** 다각형에서 축(dir) 방향 거리가 low..high 인 부분. */
export function slice(ring, dir, low, high) {
  let points = ring.slice(0, -1);
  for (const [limit, sign] of [[low, 1], [high, -1]]) {
    const next = [], side = p => sign * (p[0] * dir[0] + p[1] * dir[1] - limit);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length], sa = side(a), sb = side(b);
      if (sa >= 0) next.push(a);
      if (sa * sb < 0) { const t = sa / (sa - sb); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    });
    points = next;
    if (points.length < 3) return undefined;
  }
  return [...points, points[0]];
}
/** 상판 위에 선 난간, 전선, 승강장 지붕까지의 높이와 옆으로 나온 폭(m). */
const above = 10, beside = 3, shaded = new Float64Array(6);
/** 칸 하나가 그림자를 드리우는 상자. 밑의 땅에서 상판 위에 선 것까지이고, 육교는 내려오는 계단도 담는다. 끊긴 조각은 이 안에서 떨어져 멈춘다. 돌려준 상자는 다음에 부를 때까지만 쓴다. */
export function spanShade({ bridge: { tile: { offset: [ox, oz] } }, box: [w, n, e, s], baseY, h, x, z, halves }) {
  const low = Math.min(baseY, field.land(x, z)) - 2, high = baseY + h + above;
  addBox(emptyBox(shaded), w - beside, low, n - beside, e + beside, high, s + beside);
  for (const { stairs } of halves) if (stairs) {
    const [far, , out] = stairs.at(stairs.run, 0, 0);
    addBox(shaded, far + ox - beside, low, out + oz - beside, far + ox + beside, high, out + oz + beside);
  }
  return shaded;
}
const lengthOf = ({ start, end }) => Math.hypot(end[0] - start[0], end[1] - start[1]);
/** 칸 하나가 갖는 값. 한강을 건너는 다리는 체력이 줄지 않는다(사용자 지시). */
export function spanOf(bridge, item, part, own, fall) {
  const b = {
    isDeck: true, bridge, lasting: isLasting(item), part, isTall: true, isLandmark: false, facadeMat: rubbleMat, group: null, coreMesh: null, tiers: [], craters: [], rubbleMesh: null, hitMeshes: [], ruinH: 0, under: 0,
    damageStage: 0, state: 'intact', shake: 0, hitCooldown: 0, smokeAcc: 0, leanAxis: upright, leanAngle: 0, targetLean: 0, halves: [],
    fall: () => fall(b), ...own,
  };
  // 교량 체력은 시안에 없어 높은 건물의 식(280 + 높이×3.5)에 상판 높이를 넣었다. 땅의 높이는 처음 물을 때 잰다.
  b.hp = b.maxHp = b.lasting ? Infinity : 280;
  return b;
}
/** 다리 하나의 칸 목록. 그림은 처음 맞을 때 나눈다. */
export function spansOf(tile, deck, sites, fall) {
  const [ox, oz] = tile.offset, ring = deck.ring.map(([x, z]) => [x + ox, z + oz]), rails = bridgeRails(deck, tile.data.surface.water), way = [...rails].sort((a, b) => lengthOf(b) - lengthOf(a))[0];
  let dir = [1, 0];
  if (way) { const length = lengthOf(way); dir = [(way.end[0] - way.start[0]) / length, (way.end[1] - way.start[1]) / length]; }
  const walk = !isLasting(deck) && walksOver(deck, tile.id);
  const holes = walk ? (deck.holes ?? []).map(hole => hole.map(([x, z]) => [x + ox, z + oz])) : [];
  // 교각 자리는 지도의 pierRows 와 같다: 사진으로 확인한 다리는 기록한 칸 수, 나머지는 난간 길이의 30%와 70%.
  const site = sites.find(item => item.deck === deck), cuts = [];
  if (way && deck.crossesWater && deck.role === 'official_deck_outline' && lengthOf(way) > 18) {
    const from = (way.start[0] + ox) * dir[0] + (way.start[1] + oz) * dir[1], parts = site ? Array.from({ length: site.spans - 1 }, (_, i) => (i + 1) / site.spans) : [.3, .7];
    cuts.push(...parts.map(part => from + lengthOf(way) * part));
  }
  const along = ring.map(([x, z]) => x * dir[0] + z * dir[1]), ends = [Math.min(...along), ...cuts, Math.max(...along)], out = [], bridge = { deck, tile, spans: out, split: false };
  if (!cuts.length && walk) {
    const [from, to] = ends, count = footSpanCount(to - from);
    for (let i = 1; i < count; i++) ends.splice(i, 0, from + (to - from) * i / count);
  }
  for (let i = 0; i + 1 < ends.length; i++) {
    const [low, high] = [ends[i], ends[i + 1]], part = slice(ring, dir, low, high);
    if (!part || high - low < .5) continue;
    const points = part.slice(0, -1), x = points.reduce((s, p) => s + p[0], 0) / points.length, z = points.reduce((s, p) => s + p[1], 0) / points.length;
    out.push(spanOf(bridge, deck, out.length + 1, {
      name: deck.name ?? '이름 없는 다리', deck, deckY: deck.deckY, ring: part, holes: holes.map(hole => slice(hole, dir, low, high)).filter(Boolean), box: boxOf({ ring: part }), x, z, yaw: -Math.atan2(dir[1], dir[0]), w: high - low, d: deck.widthM, low, high, dir, baseY: deck.deckY - deckThickness, h: deckThickness,
    }, fall));
  }
  return bridge;
}
