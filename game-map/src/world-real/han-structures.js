// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 한강 다리의 아치, 트러스, 사장교 주탑과 케이블, 아래층, 거더. 자료는 han-structures.json 이고 길이는 m 다.
// `from`과 거더의 `lines`는 조각 0_0 가운데를 원점으로 한 도시 좌표다. 나머지는 `from`에서 길이 방향(`s`)과 오른쪽(`q`)으로 잰다.
// 가까운 조각, 먼 한강, 2D 지도가 `structurePieces` 의 같은 막대 목록을 그린다.
import records from './han-structures.json' with { type: 'json' };
import { along, lineValue } from '../mapped/bridge-axis.js';
import { PaintedBatch, addBatch } from './geometry.js';

/** 조각의 한 변(m). tiles/index.json 의 grid.size 와 같다. */
const tileSize = 960;
/** 막대 하나의 가장 긴 길이(m). `draw-reach.js` 의 그리는 끝을 넘은 꼭짓점이 있으면 삼각형이 통째로 사라진다. */
const longest = 60;
/** 먼 막대의 상한(m). 철교의 61m 경간을 한 조각으로 둔다. */
const farLongest = 64;
/** 먼 한강의 상부구조를 나누는 칸(m). 칸마다 메시 하나라 화면 밖의 칸은 보내지 않는다. */
const sector = 4000;
/** 고가의 옆 끝에서 차로 끝까지(m). */
export const laneMargin = .95;
const cable = '#d3d6d4', concrete = '#a8a79f';
/** 상판 두께(m). 거더와 아래층의 기둥은 이 밑에서 시작한다. */
const slab = .82;

export const hanStructures = records;
const ready = () => Object.values(records).filter(record => record.ready);

/** 다리의 길이 방향 `s` 에서 상판 윗면의 높이. */
export const deckHeight = (record, s) => Array.isArray(record.y) ? lineValue(record.y, s) : record.y;

/** 길이 `s`, 오른쪽 `q`, 높이 `y` 의 도시 좌표. `offsets` 가 있는 다리는 가운데 선이 휜다. */
function placer(record) {
  const at = along(record);
  return (s, q, y) => { const [x, z] = at(s, q + (record.offsets ? lineValue(record.offsets, s) : 0)); return [x, y, z]; };
}

const builders = {
  arch(record, part, add, far) {
    const spot = placer(record), color = record.color, [wide, high] = part.rib;
    for (let span = 1; span < part.spans.length; span++) {
      const [from, to] = [part.spans[span - 1], part.spans[span]], rise = Array.isArray(part.rise) ? part.rise[span - 1] : part.rise, count = far ? 2 * Math.ceil(part.count / 4) : part.count;
      const s = i => from + (to - from) * i / count, up = i => rise * 4 * (i / count) * (1 - i / count);
      const node = (i, q, drop = 0) => spot(s(i), q, deckHeight(record, s(i)) + Math.max(0, up(i) - drop));
      const floor = (i, q) => spot(s(i), q, deckHeight(record, s(i)) - .3);
      for (const q of part.planes) {
        for (let i = 0; i < count; i++) {
          add(node(i, q), node(i + 1, q), wide, high, color);
          if (part.tie) add(floor(i, q), floor(i + 1, q), wide * .7, .6, color, true);
          // 아치 트러스는 리브 아래의 두 번째 현과 빗재를 더한다.
          if (part.truss && up(i) + up(i + 1) > part.truss * 2) {
            add(node(i, q, part.truss), node(i + 1, q, part.truss), wide * .6, high * .6, color);
            add(node(i, q, i % 2 ? 0 : part.truss), node(i + 1, q, i % 2 ? part.truss : 0), .4, .4, color, true);
          }
        }
        for (let i = 1; i < count; i++) {
          if (part.hangers === 'net') {
            for (const j of [i - 2, i + 2]) if (j >= 0 && j <= count) add(node(i, q), floor(j, q), .18, .18, cable, true);
          } else add(node(i, q), floor(i, q), .28, .28, cable, true);
        }
      }
      // 상판 위 `braceFrom` 아래에는 가로재를 두지 않는다. 전차 높이가 8.9m다.
      for (let i = 1; i < count; i++) if (up(i) >= part.braceFrom + high / 2) add(node(i, part.planes[0]), node(i, part.planes[1]), wide * .7, high * .5, color, true);
    }
  },

  truss(record, part, add) {
    const spot = placer(record), color = record.color, { panels, height } = part;
    for (let span = 1; span < part.spans.length; span++) {
      const [from, to] = [part.spans[span - 1], part.spans[span]];
      const node = (i, q, level) => { const s = from + (to - from) * i / panels; return spot(s, q, deckHeight(record, s) + part.base + level * height); };
      for (const pair of part.planes) {
        for (const q of pair) {
          // 트러스 다리의 상판은 높이가 같아 두 현이 곧은 막대 하나씩이다.
          add(node(0, q, 0), node(panels, q, 0), .5, .7, color);
          add(node(1, q, 1), node(panels - 1, q, 1), .5, .6, color);
          for (let i = 0; i < panels; i++) {
            if (i === 0) add(node(0, q, 0), node(1, q, 1), .5, .5, color);
            else if (i === panels - 1) add(node(i, q, 1), node(panels, q, 0), .5, .5, color);
            else if (part.web === 'double') { add(node(i, q, 0), node(i + 1, q, 1), .3, .3, color); add(node(i, q, 1), node(i + 1, q, 0), .3, .3, color, true); }
            else add(node(i, q, i % 2), node(i + 1, q, 1 - i % 2), .35, .35, color);
          }
          for (let i = 1; i < panels; i++) add(node(i, q, 0), node(i, q, 1), .3, .3, color, true);
        }
        if (part.top) for (let i = 1; i < panels; i += 2) add(node(i, pair[0], 1), node(i, pair[1], 1), .35, .35, color, true);
        if (part.floor) for (let i = 0; i <= panels; i++) add(node(i, pair[0], 0), node(i, pair[1], 0), .4, .5, color, true);
      }
    }
  },

  /** 상판 밑 트러스. 교각에서 깊고 경간 가운데에서 얕다. */
  spandrel(record, part, add) {
    const spot = placer(record), color = record.color, [deep, shallow] = part.depth, { panels } = part;
    for (let span = 1; span < part.spans.length; span++) {
      const [from, to] = [part.spans[span - 1], part.spans[span]];
      const s = i => from + (to - from) * i / panels, top = i => deckHeight(record, s(i)) - slab - .2;
      const low = i => top(i) - (shallow + (deep - shallow) * (2 * i / panels - 1) ** 2);
      for (const q of part.planes) {
        for (let i = 0; i < panels; i++) {
          add(spot(s(i), q, top(i)), spot(s(i + 1), q, top(i + 1)), .5, .5, color);
          add(spot(s(i), q, low(i)), spot(s(i + 1), q, low(i + 1)), .6, .7, color);
          const down = i < panels / 2;
          add(spot(s(i), q, down ? top(i) : low(i)), spot(s(i + 1), q, down ? low(i + 1) : top(i + 1)), .35, .35, color);
        }
        for (let i = 0; i <= panels; i++) add(spot(s(i), q, low(i)), spot(s(i), q, top(i)), .35, .35, color, true);
      }
      for (let i = 0; i <= panels; i += 2) add(spot(s(i), part.planes[0], low(i)), spot(s(i), part.planes[1], low(i)), .3, .3, color, true);
    }
  },

  stays(record, part, add) {
    const spot = placer(record), color = record.color, { cables, height, foot } = part;
    for (const pylon of part.pylons) {
      const deck = deckHeight(record, pylon);
      if (part.single) {
        // 두 상판이 맞닿은 선에 선 하나의 주탑과 한 줄의 케이블.
        add(spot(pylon, 0, foot), spot(pylon, 0, deck + height), part.width, part.width, color);
      } else {
        // Y자 주탑: 물에서 올라온 줄기가 상판 밑에서 갈라져, 두 팔이 차도 밖에 곧게 선다.
        add(spot(pylon, 0, foot), spot(pylon, 0, deck - 3), 3.4, 3.4, color);
        for (const q of part.planes) {
          add(spot(pylon, 0, deck - 3), spot(pylon, q, deck - 1), 1.4, 1.4, color);
          add(spot(pylon, q, deck - 1), spot(pylon, q, deck + height), 1.2, 1.2, color);
        }
        add(spot(pylon, part.planes[0], deck + height - 1), spot(pylon, part.planes[1], deck + height - 1), 1, 1.2, color);
      }
      for (const q of part.single ? [0] : part.planes) for (const side of [-1, 1]) for (let k = 1; k <= cables.count; k++) {
        // `back` 은 주탑 바깥쪽(측경간)의 케이블 간격이다. 없으면 두 쪽이 같다.
        const s = pylon + side * (side === Math.sign(pylon) ? cables.back ?? cables.step : cables.step) * k, level = cables.low + (cables.high - cables.low) * (k - 1) / (cables.count - 1);
        // 먼 단계에서는 가장 바깥 케이블부터 하나 걸러 남긴다.
        add(spot(pylon, q, deck + level), spot(s, q, deckHeight(record, s) - (part.single ? 0 : .3)), .3, .3, cable, (cables.count - k) % 2 === 1);
      }
    }
  },

  /** 상판 아래층. 모양만 있고 길이 아니다. */
  lower(record, part, add) {
    const spot = placer(record), color = record.color, [left, right] = part.planes, [from, to] = part.range, count = Math.ceil((to - from) / part.every), middle = (left + right) / 2;
    for (let i = 0; i <= count; i++) {
      const s = from + (to - from) * i / count, under = deckHeight(record, s) - slab;
      for (const q of [left + .6, right - .6]) {
        add(spot(s, q, part.level), spot(s, q, under), .6, .6, concrete, true);
        if (part.foot !== undefined) add(spot(s, q, part.foot), spot(s, q, part.level), 1, 1, concrete, true);
      }
      if (i === count) continue;
      const t = from + (to - from) * (i + 1) / count;
      add(spot(s, middle, part.level - .4), spot(t, middle, part.level - .4), right - left, .8, color);
    }
  },

  /** 상판 밑 두 줄의 옆판. 자리는 상판 외곽에서 잰 물 위의 선이다. */
  girder(record, part, add) {
    const y = part.y - slab + .02 - part.depth / 2;
    for (const line of part.lines) for (let i = 1; i < line.length; i++) add([line[i - 1][0], y, line[i - 1][1]], [line[i][0], y, line[i][1]], .3, part.depth, record.color);
  },
};

const made = new WeakMap(), farMade = new WeakMap();
/** 기록 하나의 막대 목록 `[a, b, width, height, color]`. `ready` 가 아닌 기록은 비어 있다.
 * `far` 는 먼 윤곽이다. 주탑, 아치 리브, 트러스의 현과 주 빗재, 사장 케이블의 절반만 남고 행어, 가로재, 세로재는 빠진다. */
export function structurePieces(record, far = false) {
  if (!record.ready) return [];
  const cache = far ? farMade : made, most = far ? farLongest : longest;
  if (cache.has(record)) return cache.get(record);
  const pieces = [];
  const add = (a, b, width, height, color, fine = false) => {
    if (far && fine) return;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (long < .05) return;
    const count = Math.ceil(long / most), at = i => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * i / count);
    for (let i = 0; i < count; i++) pieces.push([at(i), at(i + 1), width, height, color]);
  };
  for (const part of record.parts) builders[part.kind](record, part, add, far);
  cache.set(record, pieces);
  return pieces;
}

/** 먼 한강의 막대를 칸으로 묶는다. 다리 하나는 가운데가 든 칸 하나에만 든다. */
export function farSectors() {
  const sectors = new Map();
  for (const record of ready()) {
    const pieces = structurePieces(record, true);
    const middle = axis => pieces.reduce((sum, [a, b]) => sum + a[axis] + b[axis], 0) / (2 * pieces.length);
    const key = Math.floor(middle(0) / sector) + '_' + Math.floor(middle(2) / sector);
    if (!sectors.has(key)) sectors.set(key, []);
    sectors.get(key).push(...pieces);
  }
  return [...sectors.values()];
}

/** 먼 막대는 가운데 선에서 엇갈린 면 둘이다. 위에서는 폭이, 옆에서는 높이가 보인다. .5m 보다 가는 막대는 세로 면 하나다. */
export function farMember(batch, [a, b, width, height], [ox, oz] = [0, 0]) {
  const { side, up } = frame(a, b);
  const at = (p, s, u) => [p[0] + ox + side[0] * s * width / 2 + up[0] * u * height / 2, p[1] + side[1] * s * width / 2 + up[1] * u * height / 2, p[2] + oz + side[2] * s * width / 2 + up[2] * u * height / 2];
  const face = (s, u) => { const first = at(a, -s, -u), last = at(b, s, u); batch.triangle(first, at(a, s, u), last); batch.triangle(first, last, at(b, -s, -u)); };
  face(0, 1);
  if (width >= .5) face(1, 0);
}

let tiled;
/** 조각 `[col, row]` 의 막대. 막대는 가운데 점이 든 조각 하나에만 있다. 좌표는 도시 좌표다. */
export function tilePieces([col, row]) {
  if (!tiled) {
    tiled = new Map();
    for (const record of ready()) for (const piece of structurePieces(record)) {
      const [a, b] = piece, key = Math.round((a[0] + b[0]) / 2 / tileSize) + '_' + Math.round((a[2] + b[2]) / 2 / tileSize);
      if (!tiled.has(key)) tiled.set(key, []);
      tiled.get(key).push(piece);
    }
  }
  return tiled.get(col + '_' + row) ?? [];
}
export const allPieces = () => ready().flatMap(record => structurePieces(record));

/** 막대의 옆 방향과 위 방향. 세로 막대는 `(1, 0, 0)` 을 옆으로 삼는다. */
function frame(a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = Math.hypot(...d), flat = Math.hypot(d[0], d[2]);
  const side = flat > 1e-6 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0];
  const up = [(side[1] * d[2] - side[2] * d[1]) / long, (side[2] * d[0] - side[0] * d[2]) / long, (side[0] * d[1] - side[1] * d[0]) / long];
  return { side, up };
}

/** 막대의 긴 면 넷. `origin` 은 막대 좌표에 더하는 x, z 다. */
export function member(batch, [a, b, width, height], [ox, oz] = [0, 0]) {
  const { side, up } = frame(a, b);
  const at = (p, s, u) => [p[0] + ox + side[0] * s * width / 2 + up[0] * u * height / 2, p[1] + side[1] * s * width / 2 + up[1] * u * height / 2, p[2] + oz + side[2] * s * width / 2 + up[2] * u * height / 2];
  const turns = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < 4; i++) {
    const [s, u] = turns[i], [t, v] = turns[(i + 1) % 4], first = at(a, s, u), last = at(b, t, v);
    batch.triangle(first, at(a, t, v), last);
    batch.triangle(first, last, at(b, s, u));
  }
}

/** 막대 목록을 색을 꼭짓점에 담은 한 묶음으로 만든다. */
export function structureBatch(pieces, origin, shape = member, batch = new PaintedBatch({ textured: false })) {
  const tones = new Map();
  for (const piece of pieces) {
    const color = piece[4];
    if (!tones.has(color)) tones.set(color, batch.in(color));
    shape(tones.get(color), piece, origin);
  }
  return batch;
}

/** 조각 하나의 상부구조를 메시 하나로 세운다. 여는 동안 한 번만 돈다. */
export function* hanStructureSteps(group, tile, mats) {
  if (!tile) return;
  const pieces = tilePieces(tile);
  if (!pieces.length) return;
  const batch = structureBatch(pieces, [-tile[0] * tileSize, -tile[1] * tileSize]);
  yield;
  const mesh = addBatch(group, batch, mats.spanPaint, { cast: true });
  if (mesh) mesh.name = 'Bridge superstructures';
}

/** 조각 안 좌표의 교각 자리. `bridge-supports.js` 의 `moreRows` 가 읽는다. 교각 자리를 적지 않은 상판은 undefined 다. */
export function structurePiers(id, tile) {
  const record = tile && ready().find(({ decks, piers }) => piers && decks.includes(id));
  if (!record) return undefined;
  const { from: [x, z], way, piers } = record;
  return { from: [x - tile[0] * tileSize, z - tile[1] * tileSize], way, piers };
}

/** 고가의 교각 줄(`data.viaducts.piers`, 조각 안 cm)이 주경간 안에 서는지. */
export function inMainSpan([px, pz], tile) {
  if (!tile) return false;
  const x = px / 100 + tile[0] * tileSize, z = pz / 100 + tile[1] * tileSize;
  return ready().filter(({ piers }) => piers?.clear).some(({ from, way: [ux, uz], piers }) => {
    const dx = x - from[0], dz = z - from[1], s = dx * ux + dz * uz;
    return s > piers.clear[0] && s < piers.clear[1] && Math.abs(dz * ux - dx * uz) < (piers.side ?? 30);
  });
}

/** 가운데 선에 케이블이 서는 고가의 중앙분리 쪽 차로 여백(m). 왼쪽 끝에서 잰다. 기록이 없으면 `laneMargin` 이다. */
export function medianMargin(id) {
  return ready().find(({ medians }) => medians?.[id])?.medians[id] ?? laneMargin;
}

/** 먼 상판의 기록이 없는 다리의 상판. `[[외곽, 높이], …]`, 좌표는 도시 좌표다. */
export function farDecks() {
  return ready().filter(record => record.farDeck).flatMap(record => {
    const spot = placer(record), { wide, range: [from, to] } = record.farDeck, count = Math.ceil((to - from) / longest);
    return Array.from({ length: count }, (_, i) => {
      const [s, t] = [from + (to - from) * i / count, from + (to - from) * (i + 1) / count];
      const ring = [[s, -wide / 2], [t, -wide / 2], [t, wide / 2], [s, wide / 2], [s, -wide / 2]].map(([at, q]) => { const [x, , z] = spot(at, q, 0); return [x, z]; });
      return [ring, deckHeight(record, (s + t) / 2)];
    });
  });
}
