// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 퇴계로 67의 두 동은 유리 모서리와 맨 위 작은 창에 같은 틀을 쓴다.
import { glazed, grid, plain, wall } from './parts-hotel.js';
import { joints, reveal } from './parts-hotel4.js';

// 마지막 창틀은 외벽 안쪽으로 35cm 들어간다. 그 뒤에 8cm 두께의 난간 벽을 남긴다.
export const parapet = .35 + .08;

const tint = ['#61779c', '#536883', '#526a8e', '#647d9d'];
export const skin = { tones: tint, frame: '#4c5362', line: .063, seed: 35 };
export const sill = { ...skin, depth: .2, split: 2, w: 1.77, h: 1.72, sill: .72, ends: [.35, .35] };

// 퇴계로 전면과 동쪽을 잇는 유리 모서리. 층마다 수평 돌 띠를 두 면에 이어 놓는다.
export function corner(m, f, g, start, end, low, high, rows, stone) {
  // 두 벽의 법선을 더한 방향으로 안팎의 교점을 구한다.
  const t = (f.tx * g.nx + f.tz * g.nz) / (1 + f.nx * g.nx + f.nz * g.nz);
  const inset = -.55;
  for (const [side, first] of [[f, true], [g, false]]) {
    const left = depth => first ? start : -depth * t;
    const right = depth => first ? f.L + depth * t : end;
    glazed(m, side, left(inset), right(inset), low, high, {
      ...skin, tones: ['#253957', '#31405a'], frame: '#202638', cols: first ? 3 : 4, rows, spandrel: .28, plane: inset,
    });
    reveal(m, side, left(0), right(0), low, high, inset, 0, stone, first ? 'l' : 'r');
    const shelf = (y, dir, depth) => m.sheet(side, [
      [left(inset), y, inset], [right(inset), y, inset], [right(depth), y, depth], [left(depth), y, depth],
    ], stone, [0, dir, 0]);
    shelf(high, -1, 0);
    if (!m.fine) continue;
    for (let j = 1; j < rows; j++) {
      const y = low + (high - low) * j / rows, out = .045;
      plain(m, side, left(out), right(out), y - .1, y + .08, stone, out);
      shelf(y + .08, 1, out);
      shelf(y - .1, -1, out);
    }
  }
}

export function slots(m, f, a, b, low, top, cols, stone) {
  const edge = Math.min(.51, (b - a) * .185);
  plain(m, f, a, a + edge, low, top, stone);
  plain(m, f, b - edge, b, low, top, stone);
  grid(m, f, a + edge, b - edge, low, top, { ...skin, wall: stone, cols, rows: 1, storey: top - low,
    sill: .32, h: top - low - .79, w: (b - a - edge * 2) / cols - .23, depth: .35, split: 1, tones: ['#252930'] });
}

export function returnSides(m, walls, low, top, stone, rows, inter) {
  for (const f of walls) {
    plain(m, f, 0, f.L, low, top, stone);
    joints(m, f, low, top, rows, Math.round(f.L / inter), '#92938d', { line: .048 });
  }
}
