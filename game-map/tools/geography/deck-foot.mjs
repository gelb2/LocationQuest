// 보행 상판의 끝을 정리한다: 양옆이 높은데 땅에 놓인 짧은 연결 상판은 경사 이음으로 바꾸고, 이을 곳이 없는 뜬 끝은 난간으로 막는다.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
import { edgeDistance } from '../../src/mapped/bridge-grade.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { deckDepth, sections } from '../../src/mapped/viaducts.js';

const walking = new Set(['footway', 'path', 'pedestrian', 'cycleway', 'steps']);
/** 한 끝으로 보는 거리, 같은 바닥으로 보는 높이 차, 짧은 연결 상판의 길이, 양옆을 물리는 길이(m). */
export const joined = 1, apart = 1.5, connector = 30, back = 10;
export const isFoot = deck => walking.has(deck.role) && !deck.stones && deck.endpoints?.length === 2;

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** 이음이 고가와 위아래로 띄워야 하는 틈(m): 이음 위를 지나는 고가 밑으로 사람이 걷는 높이, 이음 밑의 고가로 차가 지나는 높이. */
export const headroom = { walk: 2.5, drive: 4.5 };

/** 상판 한 구간의 사각형들. `out`은 조각 좌표를 도시 좌표로 옮긴다. `line`은 단면 가운데 둘, `y`는 그 높이다. */
export function deckQuads(strip, out) {
  const rows = sections(strip);
  return rows.slice(1).map((b, i) => {
    const a = rows[i], ring = [a.l, b.l, b.r, a.r, a.l].map(out), xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    return { ring, holes: [], box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], ends: [[ring[0], ring[3]], [ring[1], ring[2]]], line: [middle(ring[0], ring[3]), middle(ring[1], ring[2])], y: [a.y, b.y] };
  });
}

/** 이음(`link`, deckQuads)의 바닥이 고가(`roads`, deckQuads)와 평면에서 겹치는데 높이 틈이 모자란 자리가 있는지. */
export function linkClashes(link, roads) {
  return link.some(({ ends: [from, to], line, y }) => {
    const steps = Math.max(1, Math.ceil(distance(...line) / .5));
    return Array.from({ length: steps + 1 }, (_, i) => i / steps).some(t => [0, .5, 1].some(u => {
      const p = between(between(...from, u), between(...to, u), t), level = y[0] + (y[1] - y[0]) * t;
      return roads.some(road => {
        const [west, north, east, south] = road.box;
        if (p[0] < west || p[0] > east || p[1] < north || p[1] > south || !containsPoint(road, p)) return false;
        const [a, b] = road.line, dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        const over = road.y[0] + (road.y[1] - road.y[0]) * k - level;
        return over < deckDepth.viaduct + headroom.walk && over > -(deckDepth.bridge + headroom.drive);
      });
    }));
  });
}

/** 보행 경사 이음(도시 좌표)을 `foot-links.json`에 적는 꼴로 바꾼다. */
export const footLink = ({ id, name, width, y, path }, { west, north }) => ({ way: 'foot/' + id.split('/').at(-1), name: name ?? null, kind: 'bridge', foot: true, width, lanes: 0, oneway: false, y, path: path.map(([x, z]) => [+(west + x).toFixed(2), +(north - z).toFixed(2)]) });

/** 길을 두른 외곽의 끝을 `length`만큼 물린다. 외곽은 왼쪽 줄과 거꾸로 적은 오른쪽 줄이고, `end`는 끝을 가로막는 변의 가운데다.
 * 끝 변이 없는 조각의 외곽(잘린 사본)이면 undefined다. `path`는 새 끝에서 옛 끝까지의 가운데 선이다. */
export function trimRing(ring, end, length = back) {
  const closed = distance(ring[0], ring.at(-1)) < .01, points = closed ? ring.slice(0, -1) : ring, n = points.length, at = i => points[(i % n + n) % n];
  const cap = points.findIndex((p, i) => distance(middle(p, at(i + 1)), end) < .3);
  if (cap < 0) return undefined;
  const pair = k => [at(cap - k), at(cap + 1 + k)], width = distance(...pair(0)), path = [middle(...pair(0))];
  let run = 0;
  for (let k = 1; k < n / 2; k++) {
    const [left, right] = pair(k), next = middle(left, right), step = distance(path[0], next);
    if (distance(left, right) > width * 1.6) return undefined;
    if (run + step < length) { run += step; path.unshift(next); continue; }
    const t = (length - run) / step, cut = [between(pair(k - 1)[0], left, t), between(pair(k - 1)[1], right, t)];
    path.unshift(middle(...cut));
    const rest = [];
    for (let i = cap + 1 + k; i <= cap - k + n; i++) rest.push(at(i));
    const out = [cut[1], ...rest, cut[0]];
    return { ring: [...out, out[0]], path };
  }
  return undefined;
}

/** `decks`: 도시 좌표의 보행 상판 `{ id, y, name, width, ends: [점, 점], copies: [{ tile, ring, ends }] }`. 조각 여럿에 걸친 길은 하나다.
 * `ground(p)`는 땅 높이, `covered(p, y, id)`는 그 끝이 같은 높이의 다른 상판에 닿는지이다.
 * `blocked(link)`가 참이면 이음을 만들지 않는다. 땅의 연결 상판은 빼고 양옆의 끝은 고가가 곁에 있어도 막는다. */
export function footEnds(decks, { ground, covered, blocked = () => false }) {
  const partners = (deck, p) => decks.flatMap(other => other === deck ? [] : other.ends.flatMap((q, end) => distance(p, q) <= joined ? [{ deck: other, end }] : []));
  const drop = [], links = [], trims = [], done = new Set(), shut = new Set();
  for (const deck of decks) {
    if (distance(...deck.ends) >= connector) continue;
    const sides = deck.ends.map(p => partners(deck, p).filter(other => other.deck.y - deck.y > apart).toSorted((a, b) => a.deck.y - b.deck.y)[0]);
    if (!sides[0] || !sides[1]) continue;
    const cuts = sides.map(({ deck: other, end }) => other.copies.map(copy => ({ other, end, copy, cut: trimRing(copy.ring, copy.ends[end]) })).find(item => item.cut));
    if (!cuts[0] || !cuts[1] || done.has(cuts[0].other.id + cuts[0].end) || done.has(cuts[1].other.id + cuts[1].end)) continue;
    const [a, b] = cuts, first = a.cut.path.map(p => a.copy.out(p)), last = b.cut.path.map(p => b.copy.out(p)).toReversed();
    const link = { id: deck.id, name: deck.name, width: deck.width, y: [a.other.y, b.other.y], path: [...first, ...deck.ends, ...last] };
    drop.push(deck);
    if (blocked(link)) { for (const { other, end } of cuts) shut.add(other.id + end); continue; }
    for (const { other, end, copy, cut } of cuts) { done.add(other.id + end); trims.push({ tile: copy.tile, id: other.id, ring: cut.ring }); copy.ring = cut.ring; }
    links.push(link);
  }
  const caps = [];
  for (const deck of decks) {
    if (drop.includes(deck)) continue;
    deck.ends.forEach((p, end) => {
      if (done.has(deck.id + end) || partners(deck, p).some(other => Math.abs(other.deck.y - deck.y) <= apart) || !shut.has(deck.id + end) && covered(p, deck.y, deck.id)) return;
      if (!(deck.y - ground(p) > apart)) return;
      for (const copy of deck.copies) {
        const closed = distance(copy.ring[0], copy.ring.at(-1)) < .01, points = closed ? copy.ring.slice(0, -1) : copy.ring;
        const at = points.findIndex((q, i) => distance(middle(q, points[(i + 1) % points.length]), copy.ends[end]) < .3);
        if (at >= 0) return void caps.push({ tile: copy.tile, id: deck.id, edge: [points[at], points[(at + 1) % points.length]] });
      }
    });
  }
  return { drop, links, trims, caps };
}

/** 상판 밖의 점이 같은 높이(`apart` 안)의 상판에 닿는지. */
export const touches = (shapes, [x, z], y) => shapes.some(shape => Math.abs(shape.y - y) <= apart && x >= shape.box[0] - 2 && x <= shape.box[2] + 2 && z >= shape.box[1] - 2 && z <= shape.box[3] + 2 && (containsPoint(shape, [x, z]) || edgeDistance(shape, x, z) < 2));
