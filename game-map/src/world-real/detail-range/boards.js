// 정본: [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 간판: 19화소까지는 글자가 있는 합친 메시, 그보다 작으면 바탕색 상자, 끝에서는 그리지 않는다. 칸마다 큰 것부터 늘어놓고 글자로 그릴 앞부분의 길이만 바꾼다.
import * as THREE from 'three';
import { coveredByBuildings } from '../../shared/building-cover.js';
import { nearer } from '../../shared/draw-rules.js';
import { awayFrom, coverWatch } from '../cell-sight.js';
import { shareOf } from '../step-of.js';
import { detailReach } from './names.js';

/** `boards.rows` 의 한 줄: 첫 꼭짓점, 꼭짓점 수, 긴 변(m), `boards.looks` 의 번호, 상자의 행렬 16개. */
export const boardStride = 20;

/** 합친 간판을 `side` m 칸으로 가른다. 간판 하나는 한 칸에만 든다. 칸마다 큰 간판부터 색인을 적는다. */
export function* boardLots({ geometry: { userData: { boards: { rows } } } }, side, cellKey) {
  const squares = new Map();
  for (let at = 0; at < rows.length; at += boardStride) {
    const key = cellKey(rows[at + 16], rows[at + 18], side), square = squares.get(key);
    if (square) square.list.push(at); else squares.set(key, { key, list: [at] });
  }
  for (const square of squares.values()) {
    yield;
    const list = Int32Array.from(square.list).sort((a, b) => rows[b + 2] - rows[a + 2]), indices = new Uint32Array(list.reduce((sum, at) => sum + rows[at + 1], 0));
    let to = 0;
    for (const at of list) for (let v = rows[at], end = v + rows[at + 1]; v < end; v += 3) {
      // 둘째 삼각형은 마주 보는 귀퉁이에서 시작한다. 구간을 띄엄띄엄 읽어도 간판의 크기가 나온다.
      const turn = (v - rows[at]) / 3 % 2 * 2;
      for (let k = 0; k < 3; k++) indices[to++] = v + (k + turn) % 3;
    }
    Object.assign(square, { list, indices });
  }
  return [...squares.values()];
}

const facing = new Float32Array(16), world = { x: 0, y: 0, z: 0 }, reached = { m: detailReach };

/** 이 조각의 간판들. `put` 은 상자를 적는 자리(boxes.js), `sight` 는 화면(cell-sight.js), `offset` 은 조각의 자리다. `moved` 는 다음 갱신에서 다시 고르게 한다. */
export function standingBoards({ put: own, sight, offset, moved }) {
  const cells = [], behind = coverWatch((view, { hull }) => coveredByBuildings(view, ...hull));
  let rule, fading = false;

  /** 나눈 메시의 칸을 받는다. `squares[i].length` 를 적으면 그 칸에서 그만큼의 색인만 그린다. */
  function join({ name, geometry }, { lots, squares }) {
    const { rows, looks } = geometry.userData.boards, { position } = geometry.attributes;
    const made = lots.map(({ list }, i) => {
      const ends = new Uint32Array(list.length + 1);
      list.forEach((at, k) => { ends[k + 1] = ends[k] + rows[at + 1]; });
      const { min, max } = squares[i].box, hull = Float64Array.of(min.x + offset[0], min.y, min.z + offset[1], max.x + offset[0], max.y, max.z + offset[1]);
      return { name, square: squares[i], position, rows, looks, list, ends, hull, lost: new Uint8Array(list.length), known: false, letters: 0, before: 0, since: -Infinity, on: false, onSince: -Infinity, hidden: false };
    });
    cells.push(...made);
    // 건물이 무너지면 그 건물의 간판 좌표가 지워지고(gpu-arrays.js 의 blank), 밟힌 표지판은 땅에 눌린다(battle/street-cuts.js). 상자도 함께 빼고, 되돌리면 다시 세운다.
    position.onBlank = (from, count, gone) => {
      for (const { rows, list, lost } of made) list.forEach((at, k) => { if (rows[at] * 3 < from + count && (rows[at] + rows[at + 1]) * 3 > from) lost[k] = gone ? 1 : 0; });
      moved();
    };
  }
  function leave(squaresSet) {
    if (!squaresSet?.size) return;
    let removed = false;
    const dropped = [];
    for (let i = cells.length - 1; i >= 0; i--) {
      const cell = cells[i];
      if (!squaresSet.has(cell.square)) continue;
      cells.splice(i, 1);
      dropped.push(cell.position);
      removed = true;
    }
    for (const position of dropped) {
      if (position && !cells.some(cell => cell.position === position)) position.onBlank = undefined;
    }
    if (removed) moved();
  }

  /** 칸 `cell` 의 간판 가운데 `from` 번째부터 `to` 번째 앞까지에서 화면에 드는 것을 상자로 적는다. 칸이 화면에 다 들면(`whole`) 하나씩 견주지 않는다. */
  function boxes({ name, rows, looks, list, lost }, from, to, dither, whole) {
    for (let k = from; k < to; k++) {
      if (lost[k]) continue;
      const at = list[k];
      if (!whole && !sight.ball(rows[at + 16] + offset[0], rows[at + 17], rows[at + 18] + offset[1], rows[at + 2])) continue;
      for (let i = 0; i < 16; i++) facing[i] = rows[at + 4 + i];
      own.put(looks[rows[at + 3]], facing, 0, offset, undefined, 0, dither, name);
    }
  }

  return {
    join,
    leave,
    rule(next) { rule = next; },
    get fading() { return fading; },
    stale: (view, time) => behind.stale(view, time),
    /** 앞의 단계를 잇지 않고 다음에 고른 단계를 바로 쓴다. */
    restart() { for (const cell of cells) cell.known = false; },
    /** `eye` 는 조각 좌표의 눈, `scale` 은 1m가 1m 앞에서 차지하는 화소다. 위에서 본 지도는 확대했을 때 글자로 모두 그린다. */
    show({ eye, above, enlarged, view, time }, scale) {
      // `time` 을 주지 않는 지도는 점묘 없이 바로 바꾼다.
      const [letterEnd] = rule.edges, { end } = rule, begun = time ?? -Infinity, now = time ?? 0;
      fading = false;
      behind.start(now);
      world.x = eye.x + offset[0]; world.y = eye.y; world.z = eye.z + offset[1];
      for (const cell of cells) {
        const { square, rows, list, ends, hull } = cell, n = list.length;
        if (above) { square.visible = enlarged; square.length = ends[n]; cell.known = false; continue; }
        const away = Math.sqrt(awayFrom(world, hull)), { known } = cell, last = rows[list[0] + 2];
        // 멀리서 사라지는 자리는 큰 칸까지의 거리로 정한다. 작은 칸으로 재면 먼 간판이 가게 앞의 다른 부품보다 먼저 사라진다.
        const wide = square.geometry.boundingBox.distanceToPoint(eye), on = nearer(reached, known ? cell.on : undefined, wide) && nearer(end, known ? cell.on : undefined, away, scale, last);
        if (on !== cell.on || !known) { cell.on = on; cell.onSince = known ? begun : -Infinity; }
        if (!known || shareOf(cell.since, now) >= 1) {
          let letters = 0;
          while (letters < n && nearer(letterEnd, known ? letters < cell.letters : undefined, away, scale, rows[list[letters] + 2])) letters++;
          if (letters !== cell.letters) { cell.before = known ? cell.letters : letters; cell.letters = letters; cell.since = known ? begun : -Infinity; }
        }
        cell.known = true;
        const there = shareOf(cell.onSince, now), turned = shareOf(cell.since, now), low = Math.min(cell.letters, cell.before), high = Math.max(cell.letters, cell.before);
        if (there < 1 || turned < 1) fading = true;
        // 나타나거나 사라지는 동안에는 모두 상자다. 글자는 다 나타난 뒤에 같은 색의 판 위에 선다.
        const shown = cell.on && there >= 1 ? turned < 1 ? high : cell.letters : 0;
        square.length = ends[shown]; square.visible = shown > 0;
        if (!cell.on && there >= 1 || shown === n && turned >= 1) continue;
        const inside = sight.box(hull), whole = inside === 2;
        if (!inside || behind.hides(view, cell)) continue;
        if (there < 1) { boxes(cell, 0, n, cell.on ? 1 + there : -1 - there, whole); continue; }
        if (turned < 1) boxes(cell, low, high, cell.letters < cell.before ? 1 + turned : -1 - turned, whole);
        boxes(cell, turned < 1 ? high : cell.letters, n, 0, whole);
      }
    },
  };
}
