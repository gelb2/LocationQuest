// 정본: [남대문로 한국전력공사 사옥](../../../../../../design/landmarks/MODERN-CANON.md#남대문로-한국전력공사-사옥)
// 5층 위의 덧지은 두 층은 창 수와 폭이 바뀐다. 기둥 사이 창 두 개를 5층에서 하나로 모은다.
import { holesAt, wall } from './parts-modern.js';
import { entrances, electricSign } from './kepco-signs-modern.js';

const options = { glass: '#9fadb5', frame: '#513c37', depth: .219, rooms: 'quiet' };
const lower = [[5.159, 7.268], [9.066, 11.098], [12.751, 14.845]];
const interval = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

function windows(m, f, a, b, y0, y1, holes, finish, s) {
  wall(m, f, a, b, y0, y1, finish, holes, options);
  if (!m.fine) return;
  for (const h of holes) {
    if (h.door) continue;
    m.slab(f, h.u0 - .066, h.u1 + .066, h.y0 - .072, h.y0 + .004, -.215, .054, s.sill, 'flrt');
    if (h.y0 < 4) {
      for (const u of [h.u0, h.u1]) m.slab(f, u - .032, u + .032, h.y0, h.y1, -.211, -.036, s.frame, 'flr');
    } else if (h.u1 - h.u0 > 2) {
      for (const u of [h.u0 + .173, h.u1 - .173]) m.slab(f, u - .027, u + .027, h.y0, h.y1, -.167, -.126, s.frame, 'f');
      m.slab(f, h.u0 - .224, h.u1 + .224, h.y1 - .017, h.y1 + .086, -.153, .096, finish, 'flru');
    }
  }
}

// 길가의 돌은 창과 문에 닿으면 이어 긋지 않는다.
function courses(m, f, length, holes, s) {
  if (!m.fine) return;
  for (let i = 0; i < 6; i++) {
    const y = 1.041 + i * .637;
    let start = 0;
    for (const h of holes) {
      if (h.y1 < y) continue;
      if (h.u0 > start) m.slab(f, start, h.u0, y, y + .027, -.006, .017, s.sill, 'f');
      start = h.u1;
    }
    m.slab(f, start, length, y, y + .027, -.006, .017, s.sill, 'f');
  }
}

function capitals(m, f, groups, s) {
  for (const centre of groups) {
    m.slab(f, centre - 1.732, centre + 1.732, 16.229, 16.426, -.008, .142, s.ledge, m.fine ? 'flrtu' : 'f');
    if (!m.fine) continue;
    m.slab(f, centre - 1.698, centre + 1.698, 16.264, 16.384, .136, .155, s.sill, 'f');
    for (let i = -5; i <= 5; i++) {
      const u = centre + i * .302;
      m.slab(f, u - .084, u + .084, 16.248, 16.401, .146, .198, s.ledge, 'flr');
    }
  }
  const pitch = groups[1] - groups[0];
  for (let i = 0; i <= groups.length; i++) {
    const u = groups[0] + pitch * (i - .5), w = i === 0 || i === groups.length ? .568 : .814;
    m.slab(f, u - w, u + w, 5.173, 18.697, -.012, .138, s.brick, 'flr');
    if (!m.fine) continue;
    for (const x of [u - w, u + w]) m.slab(f, x - .055, x + .055, 5.183, 18.584, -.022, .245, s.brick, 'flrtu');
    m.slab(f, u - w, u + w, 18.006, 18.634, .074, .221, s.ledge, 'flru');
    for (const sign of [-1, 1]) {
      const x = u + sign * w * .476;
      m.plate(f, [[x - .229, 18.398], [x, 18.103], [x + .229, 18.398], [x, 18.569]], [], .254, s.sill, { rim: .044 });
      m.plate(f, [[x - .157, 18.398], [x, 18.183], [x + .157, 18.398], [x, 18.516]], [], .263, s.ledge);
    }
  }
}

export function powerWall(m, { f, length }, north, s) {
  const groups = north ? interval(6.174, length - 6.174, 5) : [6.686, 12.29, 17.894];
  const slit = north ? [1.862, length - 1.862] : [2.223, 22.344];
  const at = length / 2, main = north ? 1.935 : 1.801;
  const gate = { u0: at - main, u1: at + main, y0: .091, y1: north ? 2.639 : 3.423, door: true, bars: [1, 0], pane: 'base' };
  const ground = [gate], upper = [];
  for (const x of groups.concat(slit)) {
    const end = slit.includes(x), pair = [x - .894, x + .894];
    if (Math.abs(x - at) > .1) {
      const items = north && !end ? pair : [x];
      ground.push(...holesAt(items, [{ w: north ? 1.014 : end ? 1.704 : 3.627, y0: 1.061, y1: 3.473,
        bars: [north ? 0 : end ? 1 : 2, north ? 0 : 2], pane: 'base' }]));
    }
    for (const [y0, y1] of lower) upper.push(...holesAt(end ? [x] : pair, [{ w: end ? .909 : 1.129, y0: north && y0 < 6 ? 5.465 : y0, y1, bars: [end ? 0 : 1, 1] }]));
    upper.push(...holesAt([x], [{ w: end ? .887 : 2.969, y0: 16.47, y1: 18.51, bars: [end ? 0 : 2, 1], pane: 'fifth' }]));
  }
  ground.sort((p, q) => p.u0 - q.u0);
  windows(m, f, 0, length, -2.06, 5.007, ground, s.ledge, s);
  windows(m, f, 0, length, 5.007, 21.115, upper, s.brick, s);
  courses(m, f, length, ground, s);
  if (north) {
    for (const [a, b] of [[.24, at - 2.58], [at + 2.58, length - .24]]) {
      m.slab(f, a, b, -.812, .65, -.06, .498, s.sill, 'flrt');
      if (m.fine) m.slab(f, a - .075, b + .075, .379, .984, .038, .733, s.ledge, 'flrtu');
    }
  }
  capitals(m, f, groups, s);
  entrances(m, f, at, gate, north, s);
  electricSign(m, f, length, north);
}

export function addedWall(m, { f, length }, north, s) {
  const centres = north ? interval(3.242, length - 3.603, 5) : [7.57, 13.07, 18.63];
  const ends = north ? [1.081] : [3.351, 23.027];
  const holes = [];
  for (const x of centres.concat(ends)) {
    const narrow = ends.includes(x);
    for (const [i, y] of [22.266, 25.437].entries()) {
      const door = !north && i === 0 && x === ends[0];
      if (i === 0 && x === ends.at(-1) && !north) continue;
      const half = narrow ? .411 : 1.329;
      holes.push({ u0: x - half, u1: x + half, y0: door ? 21.256 : y - .976, y1: door ? 23.187 : y + .967,
        bars: [narrow ? 0 : 1, door ? 0 : 1], pane: i ? 'seven' : 'six', door });
    }
  }
  windows(m, f, 0, length, 21.136, 27.696, holes, s.brick, s);
  if (!m.fine) return;
  for (const x of centres) for (const u of [x - 2.089, x + 2.089]) {
    m.slab(f, u - .061, u + .061, 21.225, 26.511, -.047, .042, s.brick, 'flr');
  }
  if (north) return;
  m.slab(f, 2.733, 3.992, 23.192, 23.336, -.023, .891, s.ledge, 'flrtu');
  for (const u of [6.843, 9.035]) {
    m.slab(f, u - .446, u + .446, 21.187, 21.867, -.083, .437, s.ledge, 'flrtu');
    for (let i = 0; i < 6; i++) m.slab(f, u - .278, u + .278, 21.274 + i * .086, 21.302 + i * .086, .41, .451, s.sill, 'f');
  }
}
