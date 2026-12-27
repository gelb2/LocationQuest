// 정본: [육교와 보행교](../../../design/BATTLE-CANON.md#육교와-보행교)
// 거리 층의 육교를 고가와 같은 칸으로 등록한다. 밑길을 덮는 상판은 전차가 올라설 길에는 넣지 않는다.
import { boxOf } from '../mapped/area-index.js';
import { footDepth, footPlan, landingDepth, pierRadius, stairWidth, tread, walksOver } from '../mapped/footbridges.js';
import { containsAt } from '../mapped/polygon-coverage.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { underDeck } from './deck-gap.js';
import { spanOf } from './deck-spans.js';
import { groundGrid } from './ground-grid.js';
import { touch } from './ground.js';
import { holdOf } from './hold.js';
import { middle } from './strip-shape.js';

// 지형 정본의 전차 높이. 상판과 계단 아래의 빈 높이만 센다.
const tankHeight = 8.9;
// 자료는 cm 단위다. 9.70m에서 0.80m를 직접 빼면 정확히 비어 있는 8.90m도 부족하다고 나온다.
const undersideCm = (y, depth) => Math.round(y * 100) - Math.round(depth * 100);
const outline = rows => [...rows.map(p => p.l), ...rows.map(p => p.r).reverse(), rows[0].l];
const point = ([x, z], [ox, oz]) => [x + ox, z + oz];

function halfOf({ rows, piers, stairs }, offset, inner, length) {
  const path = rows.map(({ l, r }) => ({ l: point(l, offset), r: point(r, offset) })), ring = outline(path);
  const [x, z] = middle(path[0]), [u, v] = middle(path.at(-1));
  return { ring, box: boxOf({ ring }), center: [(x + u) / 2, (z + v) / 2], inner, half: length / 2, path, piers, stairs };
}

export function footDeck(tile, foot, fall) {
  const plan = footPlan(foot, tile.terrainAt ?? tile.roadAt);
  if (!plan) return;
  const { deckY, count, width, length, halves } = plan, w = length / count;
  const bridge = { tile, foot, spans: [], split: false };
  for (let i = 0; i < count; i++) {
    const left = halfOf(halves[i * 2], tile.offset, 1, w / 2), right = halfOf(halves[i * 2 + 1], tile.offset, -1, w / 2);
    const ring = outline([...left.path, ...right.path.slice(1)]);
    const [ax, az] = middle(left.path[0]), [bx, bz] = middle(right.path.at(-1)), [x, z] = middle(right.path[0]);
    const long = Math.hypot(bx - ax, bz - az) || 1, dir = [(bx - ax) / long, (bz - az) / long];
    bridge.spans.push(spanOf(bridge, foot, i + 1, {
      name: foot.name ?? '육교', ring, holes: [], box: boxOf({ ring }), x, z, yaw: -Math.atan2(dir[1], dir[0]),
      w, d: width, dir, deckY, baseY: undersideCm(deckY, footDepth) / 100, h: footDepth, depth: footDepth, topAt: () => deckY, halves: [left, right],
    }, fall));
  }
  return bridge;
}

/** 계단 아래로 차체가 들어갈 수 있는 만큼만 비운다. 첫 단의 두 모서리만 옮기므로 격자를 다시 짜지 않는다. */
function stepsOf(stairs, offset) {
  const { at, count, rise, landing, run, deckY, ux, uz } = stairs;
  const edge = (s, d) => { const [x, , z] = at(s, 0, d); return point([x, z], offset); };
  const a = stairWidth / 2, ring = [edge(0, a), edge(run, a), edge(run, -a), edge(0, -a)];
  const [[x, z], , , [u, v]] = ring;
  ring.push(ring[0]);
  return { ring, trim(roof) {
    const pass = Math.max(0, Math.floor((deckY - (rise + .16) - roof) / rise));
    if (pass >= count) return false;
    const d = pass * tread + (pass >= landing ? landingDepth : 0);
    ring[0][0] = x + d * ux; ring[0][1] = z + d * uz;
    ring[3][0] = u + d * ux; ring[3][1] = v + d * uz;
    return true;
  } };
}

/** 그림과 같은 위치에 서는 기둥. 그림을 생략한 모의 주행도 처음부터 같은 교각을 본다. */
export function walkColumns(tile) {
  const piers = [];
  for (const bridge of tile.decks) {
    if (!bridge.foot) continue;
    const { id } = bridge.foot;
    for (const b of bridge.spans) {
      if (b.state !== 'intact' || b.lasting) continue;
      const key = b.columnKey = 'foot/' + id + '/' + b.part;
      for (const half of b.halves) for (const [x, , z, top] of half.piers) piers.push({ id: key, at: [[x, z]], top, r: pierRadius });
    }
  }
  return piers;
}

/** 기둥을 밀던 함수에 주변 보행교의 실제 단면만 건넨다. 자동 주행의 우회 후보와 적의 길에는 넣지 않는다. */
export function walkingPiers(piers) {
  const grid = groundGrid(), nearby = [];
  function add(b, ring, baseY, h, ceiling = false, trim) {
    const box = boxOf({ ring }), [w, n, e, s] = box;
    const c = { isPier: true, span: b, ring, holes: [], box, x: (w + e) / 2, z: (n + s) / 2, w: e - w, d: s - n,
      baseY, h, ceiling, trim, state: 'intact', shake: 0,
      get pushed() { return b.pushed; }, set pushed(value) { b.pushed = value; },
      fall() { if (b.state === 'intact') { b.state = 'collapsing'; b.fall(); } },
    };
    if (ceiling && b.holes.length) {
      c.holes = b.holes;
      c.inside = b.holes.map(ring => ({ ring, holes: [] }));
    }
    b.contacts.push(c);
    grid.place(c);
  }
  function pier(b, [x, y, z, top], [ox, oz]) {
    const ring = Array.from({ length: 9 }, (_, i) => [ox + x + pierRadius * Math.cos(i * Math.PI / 4), oz + z + pierRadius * Math.sin(i * Math.PI / 4)]);
    add(b, ring, y, top - y);
  }
  function open(bridge) {
    const { foot, tile, deck, strip } = bridge;
    if (!foot && !walksOver(deck ?? strip, tile.id)) return;
    for (const b of bridge.spans) {
      if (b.lasting || b.state !== 'intact') continue;
      b.contacts = [];
      b.pushed ??= 0;
      add(b, b.ring, b.baseY, b.h, true);
      if (!foot) continue;
      for (const half of b.halves) {
        if (!half.stairs) continue;
        const { ring, trim } = stepsOf(half.stairs, tile.offset);
        add(b, ring, b.deckY - half.stairs.count * half.stairs.rise, half.stairs.count * half.stairs.rise, false, trim);
        if (half.stairs.pier) pier(b, half.stairs.pier, tile.offset);
      }
    }
  }
  let step = 0;
  return {
    open,
    leave(b) { if (b.contacts) { b.contacts.forEach(grid.unplace); b.contacts = undefined; } },
    near(x, z, reach, into) {
      const list = piers.near(x, z, reach, into);
      if (grid.size && field.driven()) {
        step++;
        for (const c of grid.near(x, z, reach, nearby)) {
          if (c.span.state !== 'intact' || c.trim && !c.trim(tankRoot.position.y + tankHeight)) continue;
          // 고리 안에서는 안쪽 가장자리가 전차에 가장 가깝다. 빈 곳은 충돌 면에서 그대로 뺀다.
          if (c.inside) {
            c.ring = c.span.ring;
            for (const hole of c.inside) if (containsAt(hole, x, z)) { c.ring = hole.ring; break; }
          }
          list.push(c);
        }
      }
      return list;
    },
    stands(c) {
      const b = c.span;
      if (!b) return piers.stands(c);
      if (b.state !== 'intact' || b.pressed === step) return false;
      const { x, y, z } = tankRoot.position, [cx, cz] = touch(c, x, z);
      const slope = b.bridge.strip, top = slope ? b.topAt(cx, cz) : b.deckY;
      c.roof = top - underDeck;
      if (y >= c.roof) return false;
      if (c.ceiling) {
        // 밑면에서 차체 높이까지 뺀 뒤 m로 돌린다. 경사진 고가의 보간 높이는 그대로 쓴다.
        const cm = slope ? top * 100 - b.depth * 100 : undersideCm(top, b.h);
        if (y <= (cm - tankHeight * 100) / 100) return false;
      }
      b.pressed = step;
      b.hold ??= holdOf(b.w * b.d, Math.max(0, top - field.land(cx, cz)));
      c.hold = b.hold;
      return true;
    },
  };
}
