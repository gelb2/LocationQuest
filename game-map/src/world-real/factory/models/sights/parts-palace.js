// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#부품)
// 궁궐 전각의 부품: 기와 지붕(우진각·팔작·맞배·모임), 처마와 서까래, 공포, 기둥과 창방, 창호와 벽, 월대와 돌난간, 마루와 잡상.
// 전각마다 값만 넣는다. 돌과 기와, 회벽은 마감 배열(벽 메시), 나무와 단청은 꼭짓점 색(부품 메시)이라 모형 하나는 늘 메시 두 장이다.
import { beam, exposedFrame, flat, lerp, mix, pane, post, range, sum } from './timber-palace.js';
import { crests, eaves, finial, gables, ridge, roofShape, roundRafter, skin, tiles } from './roof-palace.js';
export { beam, flat, pane, post, range, sum };
export { figure, roofShape } from './roof-palace.js';
import { face, Mason } from '../mason.js';
import { fireboxWall, haetae, relief, roundBaseStone, roundedCheek } from './stone-palace.js';
import { HANJA } from './hanja-palace.js';

// 기둥·문얼굴·합각의 석간주와 공포·창방·서까래의 녹색. 실물과 같은 구도에서 잰 값은 정본의 색 표에 있다.
const seokganju = '#794d44', green = '#748567';
/** 단청과 나무, 기와의 밑색. 전각마다 paint로 덮어쓴다. */
export const PAINT = {
  post: seokganju, beam: green, board: seokganju, soffit: '#6f3527', rafter: green, tip: '#a9c4ae', flying: '#33695a', dot: '#d8d2bd',
  arm: green, arm2: '#a5503a', tongue: '#5d9a84', gold: '#c9a24a', blue: '#3d5f86', white: '#dcd6c4', red: '#a33f2e',
  door: '#5f8873', lattice: '#77a08b', paper: '#a79f8a', panel: '#4f7a66', eave: '#54585a', disc: '#8d9291', ridge: '#5d6163', beast: '#8a877e', iron: '#3c3a36',
};
/** 단청을 하지 않은 집(백골집)의 나무색. */
export const PLAIN = { post: '#6f5038', beam: '#7a5a40', board: '#a08c70', soffit: '#a59a86', rafter: '#7b5c42', tip: '#94775a', flying: '#6d4f38', dot: '#94775a', arm: '#7f5f45', arm2: '#735439', tongue: '#7f5f45', gold: '#7a5a40', blue: '#7a5a40', white: '#cfc8b8', red: '#6f5038', door: '#6d5038', lattice: '#7d5f45', paper: '#cbc4b2', panel: '#66492f' };

// 흥화문의 주두와 쇠서 밑면에 흰 실선과 붉은 띠를 두르고, 짙은 끝판에 흰 꽃심을 넣는다.
function paintedArm(m, f, u, y, w, lip, tip, paint) {
  const near = w + .028, end = lip - .005;
  // 정면에서는 첨차의 끝을 보고, 처마 밑에서는 넓은 밑면과 가장자리의 색띠를 본다.
  for (const s of [-1, 1]) {
    const corner = (x, v, h = 0) => m.on(f, u + s * x, y + h, w - v);
    flat(m, [corner(.111, 0), corner(.288, 0), corner(.385, .06), corner(.385, .124), corner(.111, .124)], paint.arm);
    flat(m, [corner(.111, .016, -.009), corner(.284, .016, -.009), corner(.38, .072, -.009), corner(.38, .109, -.009), corner(.111, .109, -.009)], '#c97b5a');
    flat(m, [corner(.111, .033, -.016), corner(.28, .033, -.016), corner(.372, .085, -.016), corner(.111, .085, -.016)], '#e2d0ac');
    flat(m, [corner(.111, .124), corner(.385, .124), corner(.385, .124, .139), corner(.111, .124, .139)], paint.board);
    flat(m, [corner(.385, .06), corner(.385, .124), corner(.385, .124, .139), corner(.385, .06, .139)], paint.beam);
  }
  const box = (a, b, lo, hi, dx, color) => flat(m, [m.on(f, u + a, y + dx, lo), m.on(f, u + b, y + dx, lo), m.on(f, u + b, y + dx, hi), m.on(f, u + a, y + dx, hi)], color);
  beam(m, f, u - .113, u + .113, y - .052, y + .107, w - .08, lip, paint.arm, 'fulr');
  box(-.076, .076, near, end, -.063, '#e1cc9e');
  box(-.046, .046, near, end, -.071, '#c4553b');
  // 바닥을 향해 기울어진 끝판이라 아래에서 꽃이 보인다.
  const p = (a, b, d) => m.on(f, u + a, y + b * (tip - y) - d, lip + b * .24 + d);
  flat(m, [p(-.083, .08, .012), p(.083, .08, .012), p(.077, .54, .012), p(-.077, .54, .012)], '#26342c');
  for (const [a, b] of [[0, .17], [-.042, .3], [.042, .3], [0, .43], [0, .3]]) {
    flat(m, [p(a - .017, b, .018), p(a, b - .061, .018), p(a + .017, b, .018), p(a, b + .061, .018)], paint.white);
  }
}

/** 공포 한 줄. us = 공포가 앉는 자리(벽면 u), out = 외목도리까지 나온 거리, tiers = 출목 수. */
function brackets(m, f, half, us, y, h, out, tiers, paint, spine = false, bands = false) {
  if (!m.fine) { flat(m, [m.on(f, -half, y, 0), m.on(f, half, y, 0), m.on(f, half + out, y + h, out), m.on(f, -half - out, y + h, out)], paint.arm); return; }
  pane(m, f, -half, half, y, y + h, .03, paint.board); flat(m, [m.on(f, -half, y + h, 0), m.on(f, half, y + h, 0), m.on(f, half + out, y + h, out), m.on(f, -half - out, y + h, out)], paint.soffit);
  // 안쪽 단의 윗면과 아랫면은 바로 위아래 첨차와 도리에 묻힌다.
  const step = h / (tiers + .7);
  for (let i = 1; i <= tiers; i++) { const w = out * i / tiers, top = y + step * (i + .7); beam(m, f, -half - w, half + w, top - .1, top + .08, w - .1, w + .08, i === tiers ? paint.beam : paint.arm, 'fu'); }
  for (const u of us) {
    for (let i = 0; i <= tiers; i++) {
      const w = out * i / tiers + .1, y0 = y + step * (i + .12), y1 = y0 + step * .62, a = i % 2 ? .5 : .4, tone = i % 2 ? paint.arm2 : paint.arm;
      // 첨차: 밑이 둥글게 깎인 가로 팔. 양 끝의 소로는 밝은 끝면을 내민다.
      flat(m, [m.on(f, u - a * .55, y0, w), m.on(f, u + a * .55, y0, w), m.on(f, u + a, y1, w), m.on(f, u - a, y1, w)], tone, { upper: i === tiers ? paint.tip : i % 2 ? paint.board : paint.rafter });
      if (bands) {
        // 근정문의 첨차 양끝에는 밝은 테와 모서리를 접은 소로의 색띠가 반복된다.
        for (const d of [-1, 1]) {
          const c = u + d * a * .61, low = y0 + (y1 - y0) * .3;
          pane(m, f, c - .062, c + .062, low, y1 - .07, w + .015, paint.gold);
          pane(m, f, c - .037, c + .037, low + .013, y1 - .082, w + .026, paint.blue);
        }
      }
      if (!i && tiers < 3) flat(m, [m.on(f, u - a, y1 - .065, w + .01), m.on(f, u + a, y1 - .065, w + .01), m.on(f, u + a, y1 + .01, w + .01), m.on(f, u - a, y1 + .01, w + .01)], paint.white);
      if (i === tiers) continue;
      // 쇠서의 아랫면은 주두까지 물리고 너비가 있는 끝은 다음 도리 쪽으로 치켜올린다.
      const lip = w + out / tiers, d = lip + .24, root = w - .09, tip = y1 + step * .25;
      const foot = m.on(f, u, y0 - .035, root);
      const a0 = m.on(f, u - .105, y0, lip), a1 = m.on(f, u + .105, y0, lip);
      const b0 = m.on(f, u - .08, tip, d), b1 = m.on(f, u + .08, tip, d);
      flat(m, [a0, a1, b1, b0], paint.tongue, { upper: paint.tip });
      if (bands === 'flower') paintedArm(m, f, u, y0, w, lip, tip, paint);
      // 큰 다포는 첨차와 물리는 쇠서 몸통을 중심 단면에 잇고 끝의 너비와 물매를 유지한다.
      if (spine) {
        flat(m, [foot, m.on(f, u, y0, lip), m.on(f, u, tip, d)], paint.arm);
        continue;
      }
      flat(m, [foot, a0, b0], paint.arm);
      flat(m, [foot, b1, a1], paint.arm);
      flat(m, [foot, a1, a0], paint.arm2);
    }
  }
}
// 사랑채의 굴도리. 장여 위에 원통의 바깥 부분과 두 끝의 나이테 면을 내민다.
function roundPurlin(m, f, half, y, h, out, paint) {
  const span = half + out + .14, r = .132, mid = y + h - .095;
  pane(m, f, -half, half, y, y + h, .02, paint.board);
  beam(m, f, -span + .14, span - .14, mid - .2, mid - .09, 0, out + .08, paint.beam, 'fu');
  const rim = u => range(10, i => {
    const a = i * Math.PI / 5;
    return m.on(f, u, mid + r * Math.cos(a), out + r * Math.sin(a));
  });
  const left = rim(-span), right = rim(span);
  for (let i = 0; i < 10; i++) {
    const j = (i + 1) % 10;
    flat(m, [left[i], left[j], right[j], right[i]], paint.post);
  }
  for (const end of [left, right]) flat(m, end, paint.tip);
}

/** 익공: 기둥머리에서 뻗은 혀와 칸 사이의 화반. */
export function wings(m, f, half, posts, y, h, out, tiers, paint, extra = out) {
  if (!m.fine) {
    // 익공을 한 면으로 줄여도 도리가 내민 폭만큼 기울여 처마 안쪽에 붙인다.
    flat(m, [m.on(f, -half, y, 0), m.on(f, half, y, 0), m.on(f, half + extra, y + h, out), m.on(f, -half - extra, y + h, out)], paint.board);
    return;
  }
  pane(m, f, -half, half, y, y + h, .02, paint.board); beam(m, f, -half - out, half + out, y + h - .24, y + h, 0, out + .12, paint.beam, 'fut');
  if (!tiers) return;
  for (const u of posts) for (let i = 0; i < tiers; i++) {
    const w = .097 - .016 * i, e = out + .5 - i * .12, y0 = y + h * (i / (tiers + .4)), y1 = y0 + h * .46;
    for (const s of [-w, w]) flat(m, [[.02, y0 - .1], [e * .7, y0], [e, y1], [.02, y1]].map(([q, r]) => m.on(f, u + s, r, q)), i % 2 ? paint.arm : paint.tongue);
    flat(m, [m.on(f, u - w, y0, e * .7), m.on(f, u + w, y0, e * .7), m.on(f, u + w, y1, e), m.on(f, u - w, y1, e)], paint.gold); pane(m, f, u - .24, u + .24, y1 - .1, y1 + .06, .2, paint.white);
  }
  for (let i = 1; i < posts.length; i++) { const a = posts[i - 1], b = posts[i], n = b - a > 3.6 ? 2 : 1; for (let k = 1; k <= n; k++) { const u = lerp(a, b, k / (n + 1)); flat(m, [m.on(f, u - .14, y, .08), m.on(f, u + .14, y, .08), m.on(f, u + .32, y + h * .72, .08), m.on(f, u - .32, y + h * .72, .08)], paint.arm); } }
}

/** 창방과 평방, 그 끝마다 머리초의 색띠. */
export function lintel(m, f, half, posts, y, h, paint, { plate = .22, r = .3, decor = true } = {}) {
  if (!m.fine) {
    pane(m, f, -half, half, y - h, y, r * .7, paint.beam);
    if (plate) pane(m, f, -half - .25, half + .25, y, y + plate, r + .06, paint.arm2);
    return;
  }
  beam(m, f, -half, half, y - h, y, -.05, r * .7, paint.beam, 'fu');
  if (plate) beam(m, f, -half - .25, half + .25, y, y + plate, -.1, r + .06, paint.arm2, 'fut');
  if (!decor) return;
  const mid = y - h * .5, dy = h * .5 - .025;
  for (let i = 1; i < posts.length; i++) {
    // 짧은 칸에서 두 머리초가 겹치지 않도록 기둥 사이의 길이에 맞춘다.
    const span = Math.min(decor === 'short' ? .61 : .92, (posts[i] - posts[i - 1]) * .48 - r);
    if (span <= .04) continue;
    for (const [a, s] of [[posts[i - 1] + r, 1], [posts[i] - r, -1]]) {
      const at = (u, v, w = 0) => m.on(f, a + u * s * span, mid + dy * v, r * .7 + .012 + w);
      const lozenge = (l, c, z, h, w, color) => flat(m, [at(l, 0, w), at(c, -h, w), at(z, 0, w), at(c, h, w)], color);
      const root = decor === 'short' ? [at(0, -1), at(.73, 0), at(0, 1)] : [at(0, -1), at(.47, -1), at(.47, 1), at(0, 1)];
      flat(m, root, paint.red);
      lozenge(.05, .42, .94, 1, .007, paint.white);
      lozenge(.16, .43, .84, .86, .014, paint.blue);
      if (decor !== 'short') {
        lozenge(.28, .46, .68, .55, .021, paint.gold);
        for (const t of [-1, 1]) flat(m, [at(.46, t, .006), at(1, t, .006), at(.56, .69 * t, .006)], paint.tongue);
      }
    }
  }
}

/** 창호. style: comb 띠살, flower 꽃살(빗살), wanja 완자살, plank 판문. leaves = 문짝 수, sill = 궁판 높이의 비율, transom = 교창 높이. */
export function doors(m, f, u0, u1, y0, y1, w, paint, { leaves = 4, style = 'comb', latticePitch = .165, sill = .27, transom = 0, glow = 0, row = [u0, u1] } = {}) {
  if (!m.fine) {
    if (style === 'plank') return pane(m, f, u0, u1, y0, y1, w, paint.post);
    const bottom = lerp(y0, y1, sill), centre = (u0 + u1) / 2;
    pane(m, f, u0, u1, y0, bottom, w, paint.panel);
    pane(m, f, u0, u1, bottom, y1, w, paint.paper, { upper: paint.lattice });
    if (leaves > 1) pane(m, f, centre - .05, centre + .05, bottom, y1, w + .03, paint.door);
    return;
  }
  const top = y1 - transom, wide = (u1 - u0) / leaves, pad = Math.min(.085, wide * .14);
  const board = (a, b, color, offset, finish) => row && pane(m, f, row[0], row[1], a, b, w + offset, color, finish);
  const band = (y, t, tone, out = .067) => board(y - t, y + t, tone, out);
  const line = (x0, a, x1, b, width, offset) => {
    const dx = x1 - x0, dy = b - a, r = width / Math.hypot(dx, dy) * .5, x = dy * r, y = dx * r;
    flat(m, [[x0 - x, a + y], [x0 + x, a - y], [x1 + x, b - y], [x1 - x, b + y]].map(([u, h]) => m.on(f, u, h, w + offset)), paint.lattice);
  };
  const diamonds = (bottom, high, pitch, width) => {
    const h = high - bottom;
    if (h <= .04) return;
    const n = Math.max(2, Math.round((u1 - u0 + h) / pitch));
    for (let i = 1; i < n; i++) {
      const start = lerp(u0 - h, u1, i / n), a = Math.max(u0, start), b = Math.min(u1, start + h);
      if (b - a < .028) continue;
      line(a, bottom + a - start, b, bottom + b - start, width, .038);
      line(a, high - a + start, b, high - b + start, width, .044);
    }
  };
  if (style === 'plank') {
    pane(m, f, u0, u1, y0, y1, w, paint.post);
    for (let i = 1; i < leaves * 4; i++) {
      const u = u0 + i * wide / 4, p = i % 4 ? .008 : .025;
      pane(m, f, u - p, u + p, y0, y1, w + .015, paint.soffit);
    }
    for (const v of [.18, .5, .82]) band(lerp(y0, y1, v), .056, paint.board);
    return;
  }
  const base = y0 + (top - y0) * sill, low = Math.max(y0 + .09, base + .04), high = top - .105;
  board(y0, y1, paint.paper, 0, paint.glass ? { rough: .18, metal: .23, upper: '#acc0c2' } : { rough: .9, glow });
  band(top - .055, .065, paint.door);
  if (transom) {
    diamonds(top + .025, y1 - .04, Math.min(Math.max(.38, latticePitch * 2.3), transom * .63), .041);
    band(y1 - .026, .026, paint.door);
  }
  band(y0 + .045, .045, paint.door);
  if (sill > .05) {
    board(y0 + .08, base, paint.panel, .022);
    band(base, .05, paint.door);
  }
  if (style === 'flower' || style === 'diagonal') diamonds(low, high, paint.petals ? .253 : .325, .045);
  else if (style !== 'wanja') for (const t of [.06, .13, .46, .54, .87, .94]) band(lerp(low, high, t), .018, paint.lattice, .041);
  for (let i = 0; i <= leaves; i++) {
    const u = u0 + i * wide;
    pane(m, f, Math.max(u0, u - pad), Math.min(u1, u + pad), y0, top, w + .076, paint.door);
    if (i && i < leaves && wide >= 1.38) pane(m, f, u - .013, u + .013, y0, top, w + .083, paint.panel);
    if (i === leaves) continue;
    if (style === 'wanja') {
      // 네 팔이 꺾이는 완자살을 문짝의 가로세로 비율에 맞춰 올린다.
      const n = Math.max(2, Math.round((high - low) / wide * (paint.weave ?? 1))), step = (high - low) / n;
      for (let k = 0; k < n; k++) {
        const x = u + wide / 2, y = low + step * (k + .5);
        const b = (l, r, a, t, z) => pane(m, f, x + l * wide, x + r * wide, y + a * step, y + t * step, w + z, paint.lattice);
        b(-.026, .026, -.5, .5, .042);
        b(-.5, .5, -.024, .024, .044);
        b(-.28, -.23, -.02, .5, .042);
        b(.23, .28, -.5, .02, .042);
        b(-.026, .5, .23, .28, .044);
        b(-.5, .026, -.28, -.23, .044);
        if (k) b(-.5, .5, -.525, -.475, .044);
      }
    } else if (style === 'flower' || style === 'diagonal') {
      // 꽃살문의 세로 울거미와 빗살이 만나는 자리.
      const x = u + wide / 2;
      pane(m, f, x - .018, x + .018, low, high, w + .05, paint.lattice);
      if (style === 'diagonal') continue;
      if (paint.petals) {
        // 명정전 꽃살의 가운데 줄기에 양옆 꽃잎을 번갈아 걸고 세로살을 한 줄씩 더한다.
        const n = Math.max(6, Math.round((high - low) / .196)), step = (high - low) / n;
        for (const s of [-1, 1]) for (const d of [0, 1]) {
          const stem = x + s * d * wide * .249;
          if (d) pane(m, f, stem - .016, stem + .016, low, high, w + .054, paint.lattice);
          for (let j = 0; j < n; j++) {
            const y = low + (j + (d ? .24 : .05)) * step;
            const leaf = (u, v) => m.on(f, stem + u * s * wide, y + v * step, w + .061 + d * .006);
            flat(m, [leaf(0, 0), leaf(.112, .41), leaf(.098, .692), leaf(0, .48)], paint.petals, { upper: paint.lattice });
          }
        }
        continue;
      }
      for (const t of [.25, .5, .75]) {
        const h = lerp(low, high, t);
        flat(m, [[x, h - .093], [x + .065, h], [x, h + .093], [x - .065, h]].map(([v, z]) => m.on(f, v, z, w + .061)), paint.door);
      }
    } else {
      const n = Math.max(3, Math.round(wide / latticePitch));
      for (let k = 1; k < n; k++) {
        const x = u + wide * k / n;
        pane(m, f, x - .017, x + .017, low, high, w + .036, paint.lattice);
      }
    }
  }
}

/** 위층의 짧은 살창. 긴 문짝의 궁판과 띠 대신 한 칸을 통째로 짠다. */
function clerestory(m, f, a, b, y, h, w, paint, row, leaves) {
  const edge = (u0, u1, y0, y1, tone, out = .04) => pane(m, f, u0, u1, y0, y1, w + out, tone);
  const bottom = lerp(y, h, .17), top = lerp(y, h, .84);
  if (row) {
    edge(row[0], row[1], y - .15, h + .15, paint.board, 0);
    edge(row[0], row[1], bottom, top, leaves ? '#4a4037' : m.fine ? paint.paper : paint.door, .02);
  }
  if (!m.fine) return;
  if (leaves) {
    // 두 정전의 위층 교창은 짧고 사이마다 폭이 넓은 울거미가 있다.
    if (row) for (const side of [bottom, top]) edge(row[0], row[1], side - .04, side + .04, paint.lattice);
    for (let j = 1; j < leaves; j++) {
      const x = lerp(a, b, j / leaves);
      edge(x - .081, x + .081, bottom, top, paint.post, .058);
    }
    for (let j = 0; j < leaves; j++) for (const t of [.25, .5, .75]) {
      const x = lerp(a, b, (j + t) / leaves);
      edge(x - .025, x + .025, bottom, top, paint.lattice, .031);
    }
    return;
  }
  const count = Math.max(8, Math.round((b - a) / .34));
  for (let j = 1; j < count; j++) {
    const u = lerp(a, b, j / count), r = j % 4 ? .027 : .065;
    edge(u - r, u + r, bottom, top, paint.lattice);
  }
  if (row) for (const t of [0, .5, 1]) {
    const k = lerp(bottom, top, t);
    edge(row[0], row[1], k - .044, k + .044, paint.door, .055);
  }
}

/** 근정문 복랑의 꺾은 모서리 빗살창. 창틀과 안쪽 살이 보인다. */
function galleryWindow(m, f, a, b, low, high, w, paint, square) {
  if (!m.fine) return;
  const u = (a + b) / 2, y = lerp(low, high, .76), W = Math.min(.78, (b - a) * .34), H = (high - low) * .155;
  if (square) {
    // 서·동행각 바깥에서 본 네모난 창의 양옆에는 회벽을 남긴다.
    const base = y - H, top = y + H;
    pane(m, f, u - W, u + W, base, top, w + .035, '#453d32');
    pane(m, f, u - W, u + W, base, top, w - .14, '#4b4538');
    for (let i = -1; i <= 1; i++) {
      const j = u + W * i / 2;
      pane(m, f, j - .037, j + .037, base, top, w - .16, paint.lattice);
    }
    pane(m, f, u - W, u + W, y - .035, y + .035, w - .17, paint.lattice);
    for (let j = -4; j <= 4; j++) {
      const x = u + W * j / 4;
      pane(m, f, x - .024, x + .024, base, top, w + .066, paint.door);
    }
    for (let j = -2; j <= 2; j++) {
      const h = y + H * j / 2;
      pane(m, f, u - W, u + W, h - .023, h + .023, w + .074, paint.door);
    }
    return;
  }
  const points = [[-.68, -1], [.68, -1], [1, -.57], [1, .57], [.68, 1], [-.68, 1], [-1, .57], [-1, -.57]];
  for (const [scale, d, color] of [[1, .035, paint.board], [.83, .05, '#453d32']]) {
    flat(m, points.map(([x, z]) => m.on(f, u + x * W * scale, y + z * H * scale, w + d)), color);
  }
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const shift = i * .42, l = Math.max(-.74, -.72 - shift), r = Math.min(.74, .72 - shift);
    const p = (x, offset) => m.on(f, u + x * W + offset, y + s * (x + shift) * H, w + .066);
    flat(m, [p(l, -.03), p(r, -.03), p(r, .03), p(l, .03)], paint.beam);
  }
}

/** 붉은 머름 위에 띠살창을 단다. 수정전의 사분합창과 자경전 누마루의 창에 쓴다. */
export function sillWindow(m, f, u0, u1, y0, a, b, w, paint, o, leaves) {
  const sill = y0 + (paint.railHeight ?? .786), count = Math.max(4, Math.round((u1 - u0) / .405));
  const { row = [u0, u1] } = o;
  if (row) pane(m, f, row[0], row[1], a, sill, w, paint.board);
  if (m.fine) {
    for (let i = 0; i < count; i++) {
      const x = lerp(u0, u1, (i + .5) / count), s = (u1 - u0) / count * .315;
      pane(m, f, x - s, x + s, a + .139, sill - .18, w + .018, '#542d26');
      pane(m, f, x - s + .027, x + s - .027, a + .163, sill - .204, w + .026, paint.sillPanel ?? '#839d88');
    }
    if (row) beam(m, f, row[0], row[1], sill - .121, sill, w, w + .128, paint.post, 'ft');
  }
  doors(m, f, u0, u1, sill, b, w, paint, { leaves, row, sill: 0, latticePitch: o.latticePitch, transom: o.transom });
}

/** 기둥 사이 한 칸. kind: d 문, f 꽃살문, g 빗살문, r 머름 위 빗살창, h 머름 위 띠살창, p 판문, w 벽 위의 창, s 회벽, b 화방벽, c 모서리 꺾은 창, l 윗살창, q 빗살 교창, j 사각 살창, i 붉은 벽과 전돌, a 붉은 판벽, u 홍살을 꽂은 판벽, o 트임. */
function infill(m, f, u0, u1, y0, y1, w, kind, paint, o) {
  if (kind === 'o') return;
  const plaster = () => m.finish('hanok', o.plaster ?? '#d9d2c0', .2, .3), frame = m.fine ? .16 : 0;
  const { row = [u0, u1] } = o;
  if (frame && row && !o.rails) {
    pane(m, f, row[0], row[1], y0, y0 + frame, w + .06, paint.post);
    pane(m, f, row[0], row[1], y1 - frame, y1, w + .06, paint.post);
  }
  const a = y0 + frame, b = y1 - frame, leaves = o.leaves ?? Math.max(2, Math.round((u1 - u0) / 1.15 / 2) * 2);
  // 벽 마감은 바깥만 보이므로 트인 칸으로 들여다보이는 안쪽 면을 한 장 댄다.
  if (kind === 'u') {
    // 명정문 기둥과 행각 사이의 반 칸. 낮은 전벽돌 위에 판벽을 놓고 위는 홍살로 열어 둔다.
    const sill = y0 + .56, cross = b - .69;
    m.slab(f, u0, u1, y0, sill, w - .13, w + .12, m.finish('long-brick', '#c9bda9', .36, .43), 'flrt');
    pane(m, f, u0, u1, sill, cross, w, '#b25240');
    pane(m, f, u0, u1, cross - .11, cross, w + .046, paint.post);
    for (let i = 1; i < 10; i++) {
      const u = lerp(u0, u1, i / 10);
      pane(m, f, u - .034, u + .034, cross, b, w, paint.post);
    }
    return;
  }
  if (kind === 'a') {
    // 명정문은 기둥 한 칸, 행각은 반 칸 너비로 나눈 판을 쓴다. 안쪽에도 가로대와 세로대를 보인다.
    const mid = (u0 + u1) / 2, rail = lerp(a, b, o.rails ? .72 : .52);
    pane(m, f, u0, u1, a, b, w, '#b25240');
    if (!m.fine) return;
    // 위아래 네 장의 가운데를 띠로 나누고, 각 판에는 가는 담색 선을 따로 넣는다.
    const split = o.rails ? [[u0 + .075, mid - .087], [mid + .087, u1 - .075]] : [[u0 + .085, u1 - .085]];
    for (const s of [1, -1]) {
      for (const [l, r] of split) for (const [low, high] of [[a + .05, rail - .115], [rail + .115, b - .05]]) {
        pane(m, f, l, r, low, high, w + s * .012, '#cf9476');
        pane(m, f, l + .025, r - .025, low + .024, high - .024, w + s * .022, s > 0 ? '#ad5742' : '#99503e');
      }
      pane(m, f, u0, u1, rail - .07, rail + .07, w + s * .054, paint.post);
      if (o.rails) pane(m, f, mid - .076, mid + .076, a, b, w + s * .048, paint.post);
    }
    return;
  }
  if (kind === 'i') {
    // 인정전 행각은 전돌을 낮게 쌓고 주칠 기둥 사이로 붉은 벽과 안쪽 가로대를 잇는다.
    const sill = lerp(y0, y1, .32);
    m.slab(f, u0, u1, y0, sill, w - .08, w + .115, m.finish('stone', '#918880', .42, .55), 'flrt');
    pane(m, f, u0, u1, sill, b, w, '#a45f53');
    pane(m, f, u0, u1, a, b, w - .13, '#935144');
    pane(m, f, u0, u1, sill, sill + .1, w + .14, paint.post);
    pane(m, f, u0, u1, sill, sill + .1, w - .155, paint.post);
    return;
  }
  if (kind === 'q') {
    // 근정문 위층. 협칸 세 쪽, 어칸 네 쪽, 측면은 칸마다 두 쪽이다.
    const count = Math.round((u1 - u0) / 1.22);
    return doors(m, f, u0, u1, a, b, w, { ...paint, paper: '#51473b', lattice: '#c3b397', door: paint.post }, { style: 'diagonal', leaves: count, sill: 0 });
  }
  if (kind === 'l') return clerestory(m, f, u0, u1, a, b, w, paint, row, o.leaves);
  if (m.fine && 'sbcw'.includes(kind)) pane(m, f, u0, u1, a, b, w - .08, '#b9b09c');
  if (kind === 'm') doors(m, f, u0, u1, a, b, w, paint, { leaves, style: 'wanja', sill: o.sill, transom: o.transom });
  else if (kind === 'd' || kind === 'f') doors(m, f, u0, u1, a, b, w, paint, { leaves, row, style: kind === 'f' ? 'flower' : 'comb', latticePitch: o.latticePitch, sill: o.sill, transom: o.transom ?? 0, glow: o.glow ?? 0 });
  else if (kind === 'h') sillWindow(m, f, u0, u1, y0, a, b, w, paint, o, leaves);
  else if (kind === 'g' || kind === 'r') {
    // 인정전의 앞뒤 어칸만 바닥까지 열리고 나머지 창에는 낮은 머름이 있다.
    const rail = kind === 'r', bottom = rail ? y0 + .8 : a;
    if (rail) {
      pane(m, f, u0, u1, a, bottom, w, paint.panel);
      if (m.fine) {
        pane(m, f, u0, u1, bottom - .1, bottom, w + .093, paint.post);
        pane(m, f, u0, u1, a, a + .08, w + .078, paint.door);
        for (let i = 1; i < leaves; i++) {
          const x = lerp(u0, u1, i / leaves);
          pane(m, f, x - .056, x + .056, a + .08, bottom - .1, w + .072, paint.door);
        }
      }
    }
    doors(m, f, u0, u1, bottom, b, w, paint, { leaves, style: 'diagonal', sill: rail ? .08 : .26, transom: o.transom });
  }
  else if (kind === 'p') doors(m, f, u0, u1, a, b, w, paint, { leaves: 2, style: 'plank' });
  else if (kind === 's') { m.slab(f, u0, u1, a, b, 0, w, plaster(), 'f'); if (m.fine) pane(m, f, u0, u1, lerp(a, b, .55) - .07, lerp(a, b, .55) + .07, w + .05, paint.post); }
  else if (kind === 'b' || kind === 'c') { const h = lerp(a, b, .52); m.slab(f, u0, u1, y0, h, 0, w + .14, m.finish('stone', o.stone ?? '#b9b3a6', .4, .5), 'flrt'); m.slab(f, u0, u1, h, b, 0, w, plaster(), 'f'); if (m.fine) pane(m, f, u0, u1, h, h + .13, w + .16, paint.post); if (kind === 'c') galleryWindow(m, f, u0, u1, y0, b, w, paint); }
  else if (kind === 'v') {
    // 명정전 퇴칸. 기둥 앞으로 내민 전돌 위에 문턱과 꽃살창을 얹는다.
    const h = y0 + .848;
    m.slab(f, u0, u1, y0, h, w - .05, w + .32, m.finish('long-brick', '#c7b7a5', .297, .47), 'flrt');
    if (m.fine) {
      for (let k = 1; k < 12; k++) {
        const line = y0 + k * (h - y0) / 12;
        pane(m, f, u0, u1, line - .0065, line + .0065, w + .329, '#897969');
      }
      beam(m, f, u0, u1, h, h + .1, w - .05, w + .225, paint.post, 'ftlr');
    }
    doors(m, f, u0, u1, h + (m.fine ? .1 : 0), b, w, paint, { leaves, style: 'flower', sill: .07, transom: o.transom });
  }
  else if (kind === 'w') { const h = lerp(a, b, .36); m.slab(f, u0, u1, a, h, 0, w, plaster(), 'f'); if (m.fine) pane(m, f, u0, u1, h - .06, h + .08, w + .06, paint.post); doors(m, f, u0, u1, h + .08, b, w, paint, { leaves: o.leaves ?? 4, sill: 0, transom: 0 }); }
}

/** 모형 안의 다른 자리에 돌려 세울 작은 틀. 같은 메시에 쌓는다. */
export const nested = (m, x, y, z, turn = 0) => new Mason(m.lib, { at: m.place([x, y, z]), turn: Math.atan2(m.sin, m.cos) + turn, fine: m.fine, wall: m.wall, parts: m.parts, trees: m.trees });

/** 나무 난간(계자난간). 바닥 널과 난간대, 살대. */
export function railing(m, f, u0, u1, y, w, paint, { h = .85, pitch = 1.1, floor = .22, straight = false } = {}) {
  beam(m, f, u0, u1, y - floor, y, w - .5, w + .08, paint.post, 'fu'); if (!m.fine) { pane(m, f, u0, u1, y, y + h, w, paint.post); return; }
  if (!straight) pane(m, f, u0, u1, y + .1, y + h * .52, w, paint.panel);
  beam(m, f, u0, u1, y + h - .09, y + h, w - .02, w + .1, paint.post, 'fut'); beam(m, f, u0, u1, y + h * .52, y + h * .6, w, w + .05, paint.post, 'f');
  const n = Math.max(1, Math.round((u1 - u0) / pitch)); for (let i = 0; i <= n; i++) { const u = lerp(u0 + .05, u1 - .05, i / n); flat(m, [m.on(f, u - .05, y, w + .01), m.on(f, u + .05, y, w + .01), m.on(f, u + .05, y + h, w + (straight ? .01 : .09)), m.on(f, u - .05, y + h, w + (straight ? .01 : .09))], paint.beam); }
}

/** 기둥 줄. 칸 너비 목록을 가운데를 0으로 하는 기둥 자리로. */
export const stations = bays => { const half = sum(bays) / 2; let u = -half; return [u, ...bays.map(b => u += b)]; };

/** 몸체 한 층: 기둥, 창방·평방, 칸마다 창호나 벽. bays = [앞면 칸, 옆면 칸], fill = 앞·뒤·오른쪽·왼쪽의 칸 글자. */
export function storey(m, { bays, y, h, r = .28, cornerRadius = r, fill = ['d', 's', 's', 's'], paint, square = false, lintelH = .42, plate = .22, base = true, roundBase = false, inset = 0, solid = false, decor = true, latticePitch, transom, sill, plaster, stone, leaves, glow }) {
  const [front, side] = bays, X = sum(front) / 2, Z = sum(side) / 2, xs = stations(front), zs = stations(side), stoneOf = m.finish('stone', '#bdb7aa', .3, .4);
  const faces = [[face(0, Z, 0, 1), xs, X], [face(0, -Z, 0, -1), xs.map(v => -v).reverse(), X], [face(X, 0, 1, 0), zs.map(v => -v).reverse(), Z], [face(-X, 0, -1, 0), zs, Z]];
  faces.forEach(([f, us, half], i) => {
    const spec = fill[i] ?? fill[3] ?? fill[1], n = us.length - 1, kinds = spec.length >= n ? [...spec] : range(n, k => spec[Math.min(k, n - 1 - k, spec.length - 1)]);
    lintel(m, f, half, us, y + h, lintelH, paint, { plate, r, decor: Array.isArray(decor) ? decor[i] : decor });
    // 같은 창호가 계속되면 종이 바탕과 수평 부재는 기둥 뒤로 한 번에 잇는다. 세로 울거미와 살은 칸별로 짠다.
    const continuous = m.fine && solid && !inset && 'ldf'.includes(kinds[0]) && kinds.every(v => v === kinds[0]);
    for (let k = 0; k < n; k++) {
      let row = continuous ? k === 0 ? [us[0] + r * .7, us[n] - r * .7] : null : undefined;
      // 문이나 열린 칸을 만나기 전까지 머름과 띠살창의 가로재를 잇는다.
      if (m.fine && kinds[k] === 'h') {
        row = null;
        if (kinds[k - 1] !== 'h') {
          let end = k + 1;
          while (kinds[end] === 'h') end++;
          row = [us[k] + r * .7, us[end] - r * .7];
        }
      }
      const panels = Array.isArray(leaves) ? leaves[i > 1 ? 1 : 0][Math.min(k, n - 1 - k)] : leaves;
      infill(m, f, us[k] + r * .7, us[k + 1] - r * .7, y, y + h - lintelH, -(inset[i] ?? inset), kinds[k], paint, { transom, latticePitch, sill, plaster, stone, leaves: panels, glow, row });
    }
    if (!m.fine) for (const u of us.slice(1)) pane(m, f, u - r, u + r, y, y + h, .05, paint.post);
  });
  if (!m.fine) return faces;
  const spots = [...xs.flatMap(x => [[x, Z], [x, -Z]]), ...zs.slice(1, -1).flatMap(z => [[X, z], [-X, z]])];
  for (const p of spots) {
    const [x, z] = p, nx = Math.abs(x) > X - .001 ? Math.sign(x) : 0, nz = Math.abs(z) > Z - .001 ? Math.sign(z) : 0;
    // 닫힌 벽에서는 가운데 기둥은 반 바퀴, 모서리 기둥은 3/4바퀴만 보인다.
    const partial = solid && !square && !inset, facets = nx && nz ? 6 : 4;
    const arc = partial ? { facets, turn: Math.atan2(nz, nx) - facets * Math.PI / 8 } : {};
    const radius = nx && nz ? cornerRadius : r;
    post(m, p, partial && !base ? y - .32 : y, y + h, radius, paint.post, { sides: square ? 4 : 8, top: radius * .94, ...arc });
    if (base) {
      const a = radius * 1.7, b = radius * 1.35;
      if (roundBase) {
        roundBaseStone(m, x, y, z, a, b, stoneOf);
        continue;
      }
      const faceSet = partial && !(nx && nz) ? 'fblrt'.replace(nx ? nx < 0 ? 'r' : 'l' : nz < 0 ? 'f' : 'b', '') : 'fblrt';
      m.block([x - a, x + a, z - a, z + a], y - .02, [x - b, x + b, z - b, z + b], y + .2, stoneOf, faceSet);
    }
  }
  return faces;
}

/** 돌 기단이나 월대 한 단. rect = [x0, x1, z0, z1]. 위에 갑석을 얹는다. */
export function terrace(m, [x0, x1, z0, z1], y0, y1, { color = '#bdb7aa', kind = 'stone-large', cap = .2, lip = .1, courses = 1, courseHeight = .3, floor = '#b3ac9e', top = true, hearths } = {}) {
  const body = m.finish(kind, color, .3, .5), slabs = m.finish('stone', color, .25, .4);
  // 갑석이 닿는 선은 두 거리에서 같다. 멀리서는 몸돌과 한 덩어리로 만든다.
  if (m.fine) {
    let sides = 'fblr';
    if (hearths) {
      const walls = {
        s: ['f', face(0, z1, 0, 1), x0, x1], n: ['b', face(0, z0, 0, -1), -x1, -x0],
        e: ['r', face(x1, 0, 1, 0), -z1, -z0], w: ['l', face(x0, 0, -1, 0), z0, z1],
      };
      for (const [side, openings] of Object.entries(hearths)) {
        const [omit, wall, left, right] = walls[side];
        sides = sides.replace(omit, '');
        fireboxWall(m, wall, left, right, y0, y1 - cap, body, slabs, openings);
      }
    }
    // 장대석은 줄눈을 한 겹만 남긴다. 맨 아래 돌은 경사진 땅 안까지 내린다.
    for (let i = 0; i < courses; i++) {
      const high = y1 - cap - i * courseHeight, low = i + 1 < courses ? high - courseHeight : y0;
      m.box(x0, x1, low, i ? high - .018 : high, z0, z1, body, sides);
      if (i) m.box(x0, x1, high - .018, high, z0, z1, body, sides, { shade: .48 });
    }
  }
  m.box(x0 - lip, x1 + lip, m.fine ? y1 - cap : y0, y1, z0 - lip, z1 + lip, m.fine ? slabs : body, m.fine ? 'fblru' : 'fblr');
  if (top) m.poly([[x0 - lip, y1, z0 - lip], [x1 + lip, y1, z0 - lip], [x1 + lip, y1, z1 + lip], [x0 - lip, y1, z1 + lip]], m.finish('stone', floor, .3, .4), [0, 1, 0]);
}

// 기단 앞뒤의 평평한 돌길을 격자 높이까지 내린다. 경사로 한쪽 기둥 밑이 드러나는 것을 막는다.
export function forecourt(m, f, y, width, z, low, high) {
  const stone = m.finish('stone-large', '#b4ad9f', .42, .5), steps = m.fine ? 12 : 4;
  const row = i => [-width + 2 * width * i / steps, low + (high - low) * i / steps, z];
  for (let i = 0; i < steps; i++) {
    const a = row(i), b = row(i + 1);
    m.sheet(f, [[a[0], y, 0], [b[0], y, 0], b, a], stone, [0, 1, .15]);
    m.sheet(f, [[a[0], -1.5, z], [b[0], -1.5, z], b, a], stone);
  }
  for (const i of [0, steps]) {
    const [x, h] = row(i);
    m.sheet(f, [[x, y, 0], [x, h, z], [x, -1.5, z], [x, -1.5, 0]], stone, [Math.sign(x), 0, 0]);
  }
}

/** 돌계단. f 앞으로 내려오고 u0~u1 폭, y1에서 y0까지. curb면 양옆에 소맷돌. path가 있으면 가운데를 막는 답도. */
export function stairs(m, f, u0, u1, y1, y0, { tread = .34, rise = .19, color = '#c2bcaf', curb = .4, rounded = false, path = 0, count, carved = false, guards, lip = .1, foot = y0 <= .15 ? .2 : 0 } = {}) {
  const n = count ?? Math.max(1, Math.round((y1 - y0) / rise)), h = (y1 - y0) / n, fin = m.finish('stone', color, .3, .4), run = n * tread;
  // 첫 단의 밑면은 지형 격자의 좌우 높이 차만큼 더 내린다.
  if (foot) m.slab(f, u0, u1, y0 - foot, y0, 0, run, fin, 'flr');
  const sides = (a, b, shape) => {
    for (const [u, sign] of [[a, -1], [b, 1]]) m.sheet(f, shape.map(([y, w]) => [u, y, w]), fin, [sign, 0, 0]);
  };
  if (!m.fine) {
    m.sheet(f, [[u0, y0, run], [u1, y0, run], [u1, y1, 0], [u0, y1, 0]], fin, [0, 1, 1]);
    sides(u0, u1, [[y0, 0], [y0, run], [y1, 0]]);
    return;
  }
  for (let i = 0; i < n; i++) {
    const top = y1 - i * h, w = i * tread;
    m.sheet(f, [[u0, top - h, w + tread], [u1, top - h, w + tread], [u1, top, w + tread], [u0, top, w + tread]], fin);
    m.sheet(f, [[u0, top, w], [u1, top, w], [u1, top, w + tread], [u0, top, w + tread]], fin, [0, 1, 0]);
    if (!curb || rounded) sides(u0, u1, [[y0, w], [y0, w + tread], [top, w + tread], [top, w]]);
  }
  const slope = (a, b, up, low = y0, end = run + .25) => {
    // 소맷돌은 갑석 아래로 들어가 몸돌까지 닿는다. 답도의 경사는 유지한다.
    const bottom = y0 - Math.max(.4, foot), high = y1 + up + lip * (y1 - low) / end;
    sides(a, b, [[bottom, -lip], [bottom, end], [low + up, end], [high, -lip]]);
    m.sheet(f, [[a, low + up, end], [b, low + up, end], [b, high, -lip], [a, high, -lip]], fin, [0, 1, .6]);
    m.sheet(f, [[a, bottom, end], [b, bottom, end], [b, low + up, end], [a, low + up, end]], fin);
    m.sheet(f, [[a, y1, -lip], [b, y1, -lip], [b, high, -lip], [a, high, -lip]], fin, [0, 0, -1]);
  };
  if (rounded && curb) {
    roundedCheek(m, f, u0 - curb, u0, y1, y0, run);
    roundedCheek(m, f, u1, u1 + curb, y1, y0, run);
  } else if (curb) { const up = Math.max(.16, h + .01); slope(u0 - curb, u0, up); slope(u1, u1 + curb, up); }
  if (path) {
    const c = (u0 + u1) / 2, lift = h + .018;
    // 명정전의 석수와 중앙 봉황석은 첫 단의 디딤돌 위에서 끝난다.
    const first = guards === 'flanking', base = first ? y0 + h : y0, reach = first ? run - tread + .016 : run + .25;
    slope(c - path / 2, c + path / 2, lift, base, reach);
    if (carved) relief(m, f, c, path, y1 + lift, base + lift, reach - .25, carved);
    if (guards) {
      const inner = guards === 'inner' || first, up = inner ? lift + .032 : Math.max(.16, h + .01);
      const location = first ? path / 2 + .66 : inner ? path / 2 + .28 : (u1 - u0 + curb) / 2;
      for (const side of [-1, 1]) {
        const x = c + side * location;
        if (inner) slope(x - .266, x + .266, up, base, reach);
        haetae(m, f, x, y1 + up, base + up, reach, carved === 'lobed');
      }
    }
  }
  return run + .25;
}

/** 돌난간: 동자기둥과 연봉, 팔각 돌란대, 그 밑의 하엽. path = [x, z]의 열린 길 하나. */
export function balustrade(m, path, y, { pitch = 2.7, openEnds = false, tapered = false, lotus = false, color = '#c4beb1', height = 1.05, post: half = .16 } = {}) {
  const fin = m.finish('stone', color, .25, .35);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, f = face(a[0], a[1], uz, -ux), n = Math.max(1, Math.round(L / pitch));
    const dir = f.tx * ux + f.tz * uz > 0 ? 1 : -1, U = v => v * dir;
    if (!m.fine) { m.sheet(f, [[U(0), y + height * .55, 0], [U(L), y + height * .55, 0], [U(L), y + height * .8, 0], [U(0), y + height * .8, 0]], fin); m.sheet(f, [[U(0), y + height * .55, 0], [U(L), y + height * .55, 0], [U(L), y + height * .8, 0], [U(0), y + height * .8, 0]], fin, [0, 0, -1]); continue; }
    for (let k = i === 1 && !openEnds ? 0 : 1; k <= n; k++) {
      if (openEnds && i === path.length - 1 && k === n) continue;
      const u = U(L * k / n), h = y + height;
      const [cx, , cz] = m.on(f, u, 0, 0), box = [cx - half, cx + half, cz - half, cz + half], bud = half * .65;
      if (tapered) m.block([cx - half * 1.13, cx + half * 1.13, cz - half * 1.13, cz + half * 1.13], y, box, h - .1, fin, 'fblr');
      else {
        m.block(box, y, [cx - bud, cx + bud, cz - bud, cz + bud], h - .24, fin, 'fblr');
        m.block([cx - bud, cx + bud, cz - bud, cz + bud], h - .24, box, h - .1, fin, 'fblr');
      }
      const edge = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [cx + x * half, h - .1, cz + z * half]);
      for (let j = 0; j < 4; j++) m.poly([edge[j], edge[(j + 1) % 4], [cx, h + .12, cz]], fin, [0, 1, 0]);
    }
    const r = .1, rail = y + height * .62;
    for (const [w0, y0, w1, y1, out] of [[r, 0, 0, r, [0, 1, 1]], [r, 0, 0, -r, [0, -1, 1]], [-r, 0, 0, r, [0, 1, -1]], [-r, 0, 0, -r, [0, -1, -1]]]) m.sheet(f, [[U(0), rail + y0, w0], [U(L), rail + y0, w0], [U(L), rail + y1, w1], [U(0), rail + y1, w1]], fin, out);
    // 근정전 두 단 월대 앞쪽은 돌기둥 사이에 하엽 셋을 둔다.
    const supports = lotus ? n * 3 : n;
    for (let k = 0; k < supports; k++) {
      const u = U(L * (k + .5) / supports);
      if (tapered) {
        const leaf = (a, b, v, w) => flat(m, [[u - v, a], [u + v, a], [u + w, b], [u - w, b]].map(([x, h]) => m.on(f, x, h, 0)), color);
        if (lotus) {
          leaf(y, y + .24, .24, .105);
          leaf(y + .24, rail - .05, .105, .29);
        } else leaf(y, rail - .05, .11, .2);
      } else for (const s of [1, -1]) m.sheet(f, [[u - .11, y, s * .09], [u + .11, y, s * .09], [u + .2, rail - .05, s * .09], [u - .2, rail - .05, s * .09]], fin, [0, 0, s]); }
  }
}

/** 툇간 안쪽의 문선은 바깥 기둥과 같은 축에 놓는다. 먼 모형에도 문을 남겨 지붕 밑이 뚫리지 않게 한다. */
function recessedDoors(m, faces, level, base, porch, paint) {
  for (const [side, start, end, depth, kinds] of porch) {
    const [f, us] = faces['snew'.indexOf(side)], top = base + level.h - (level.lintelH ?? .42);
    const a = us[start], b = us[end], w = -depth;
    if (!m.fine) {
      pane(m, f, a, b, base, top, w, paint.panel);
      continue;
    }
    for (let i = start; i <= end; i++) {
      beam(m, f, us[i] - .1, us[i] + .1, base, top, w - .08, w + .09, paint.post, 'flr');
      if (i !== end) infill(m, f, us[i] + .095, us[i + 1] - .095, base, top, w, kinds[(i - start) % kinds.length], paint, level);
    }
    beam(m, f, a, b, top - .06, top + .14, w - .08, w + .1, paint.beam);
    const ceil = top + .035;
    flat(m, [m.on(f, a, ceil, w), m.on(f, b, ceil, w), m.on(f, b, ceil, 0), m.on(f, a, ceil, 0)], paint.soffit);
  }
}

/** 전각 하나: 층마다 몸체와 공포, 처마와 지붕을 쌓는다. 원점은 전각 평면의 가운데, y는 기단 윗면이다. 돌려주는 값은 마루 높이. */
export function hall(m, spec) {
  const { y = 0, levels, roof, paint: over = {} } = spec, paint = { ...PAINT, ...over }, tile = m.finish('roof-tile', spec.tile ?? '#5b6062', .35, .4); let top = y;
  levels.forEach((level, i) => {
    const last = i === levels.length - 1, { bays, h, r = .28, bracket = {}, eave = 2.2, drop = eave * .2 } = level, X = sum(bays[0]) / 2, Z = sum(bays[1]) / 2, base = level.y ?? top;
    const faces = storey(m, { ...level, y: base, paint, r, base: i === 0 && level.base !== false }), plate = level.plate ?? .22, by = base + h + plate, { kind = 'dapo', height = 1.1, out = .9, tiers = 2, between = 2 } = bracket;
    if (!i && spec.porch) recessedDoors(m, faces, level, base, spec.porch, paint);
    faces.forEach(([f, us, half], k) => {
      const form = bracket.byFace?.[k] ?? kind;
      if (form === 'wall') return;
      if (form === 'round' && m.fine) roundPurlin(m, f, half, by - plate, height + plate, out, paint);
      else if (form === 'ik' || form === 'round') wings(m, f, half, us, by - plate, height + plate, out, bracket.byTier?.[k] ?? tiers, paint);
      else { const list = us.flatMap((u, q) => { if (!q) return [u]; const n = Array.isArray(between) ? between[k > 1 ? 1 : 0][Math.min(q - 1, us.length - 1 - q)] ?? between[k > 1 ? 1 : 0].at(-1) : between; return [...range(n, t => lerp(us[q - 1], u, (t + 1) / (n + 1))), u]; }); brackets(m, f, half, list, by, height, out, tiers, paint, bracket.spine, bracket.bands); }
    });
    const yb = by + height, under = [X + out, Z + out, yb], shape = last ? roof : level.roof, thick = shape.thick ?? .3, flush = shape.gable === 0, R = roofShape({ X: flush ? X + .1 : X + out + eave, Z: Z + out + eave, y: yb - drop + thick, curl: .55, ...flush ? { over: 1 } : {}, ...shape });
    // 열린 문루와 툇간에서 지붕 안으로 하늘이 비치지 않게 도리 밑을 덮는다.
    if (level.exposed && m.fine) {
      exposedFrame(m, X, Z, yb, faces[0][1], paint, level.coffer);
    } else if (level.fill?.some(v => v.includes('o'))) {
      const t = yb - .08;
      flat(m, [[-X, t, -Z], [X, t, -Z], [X, t, Z], [-X, t, Z]], paint.soffit);
    }
    const d1 = last ? 1 : shape.stop ?? 1;
    tiles(m, R, tile, d1); eaves(m, R, under, paint, { double: spec.double ?? true, pitch: level.pitch ?? spec.pitch ?? .46, lowStop: spec.lowStop, thick }); if (last) gables(m, R, paint, { board: roof.board, down: roof.down });
    crests(m, R, paint, { white: spec.white ?? true, beasts: shape.beasts ?? spec.beasts ?? 0, upper: last, eagle: roof.eagle, d1, height: roof.crest ?? .75, width: roof.crestWide ?? .42, dragon: shape.dragon ?? spec.dragon, bare: roof.bare, variant: roof.variant, rake: shape.rake });
    top = last ? R.top : R.y + R.climb(1) - .1; level.top = top; spec.roofShape = R;
  });
  return top;
}

// 먼 행각도 열린 칸과 통로를 그대로 두고, 기둥·가로재·화방벽은 한 면씩 잇는다.
function distantGallery(m, f, length, count, kinds, y, h, r, paint, bayAt, grid) {
  const upper = y + h - .3, rail = lerp(y, upper, .52);
  const wall = (a, b, kind) => {
    if (kind === 'o') return;
    if (kind === 'u') {
      pane(m, f, a, b, y, y + .56, 0, '#c9bda9');
      pane(m, f, a, b, y + .56, upper - .69, 0, '#b25240');
      pane(m, f, a, b, upper - .69, upper, 0, '#512d24');
      return;
    }
    if (kind === 'a') {
      pane(m, f, a, b, y, upper, 0, '#b25240');
      pane(m, f, a, b, y + .66 * h, y + .66 * h + .14, .038, paint.post);
      return;
    }
    if (kind === 'p') return pane(m, f, a, b, y, upper, 0, paint.post);
    if (kind === 'i') {
      const sill = lerp(y, upper, .32);
      pane(m, f, a, b, y, sill, 0, '#918880');
      pane(m, f, a, b, sill, upper, 0, '#c27c61');
      return;
    }
    if (kind === 'd' || kind === 'w') {
      pane(m, f, a, b, y, rail, 0, kind === 'w' ? '#d9d2c0' : paint.panel);
      pane(m, f, a, b, rail, upper, 0, paint.paper);
    } else {
      if (kind === 'b') pane(m, f, a, b, y, rail, .05, '#b9b3a6');
      pane(m, f, a, b, kind === 'b' ? rail : y, upper, 0, '#d9d2c0');
      pane(m, f, a, b, rail, rail + .13, .063, paint.post);
    }
  };
  pane(m, f, 0, length, upper, y + h + .14, .03, paint.beam);
  let start = 0, prev;
  for (let j = 0; j <= count; j++) {
    const u = grid?.[j] ?? length * j / count, b = grid?.[j + 1] ?? length * (j + 1) / count;
    pane(m, f, u - r, u + r, y, upper, .085, paint.post);
    let kind = j === count ? 'o' : kinds[j % kinds.length];
    if (j < count && bayAt?.(m, f, (u + b) / 2, b - u - r * 1.4, y, h)) kind = 'o';
    if (kind === 'c' || kind === 'j') {
      const mid = (u + b) / 2, w = Math.min(.67, (b - u) * .28);
      pane(m, f, mid - w, mid + w, rail + .22, upper - .24, .05, '#453d32');
      kind = 'b';
    }
    if (kind !== prev) {
      if (prev) wall(start, u, prev);
      prev = kind;
      start = u;
    }
  }
}

// 행각에서 같은 마감이 이어지면 기둥 뒤에 벽과 가로대를 잇는다. 창틀과 빗살은 칸마다 남긴다.
function galleryFill(m, f, station, k, kinds, y, h, r, paint, o, bayAt) {
  const low = j => station(j) + r * .56, high = j => station(j) - r * .56;
  const top = y + h - .3, char = j => kinds[j % kinds.length];
  // 출입구에서 끊고 각 벽의 위아래 문지방을 한 번만 놓는다.
  const solid = range(k, j => {
    const a = low(j), b = high(j + 1);
    return !bayAt?.(m, f, (a + b) / 2, b - a, y, h) && char(j) !== 'o';
  });
  let railEnd = 0;
  for (let j = 0; j < k;) {
    if (!solid[j]) { j++; continue; }
    const a = low(j), kind = char(j);
    if (j >= railEnd) {
      railEnd = j + 1;
      while (solid[railEnd]) railEnd++;
      pane(m, f, a, high(railEnd), y, y + .16, .04, paint.post);
      pane(m, f, a, high(railEnd), top - .16, top, .04, paint.post);
    }
    let end = j + 1;
    if ('cijbds'.includes(kind)) while (solid[end] && char(end) === kind) end++;
    if (kind === 'd' && end > j + 1) {
      for (let t = j; t < end; t++) infill(m, f, low(t), high(t + 1), y, top, -.02, kind, paint, { ...o, row: t === j ? [a, high(end)] : null });
    } else {
      const window = kind === 'c' || kind === 'j';
      infill(m, f, a, high(end), y, top, -.02, window ? 'b' : kind, paint, o);
      if (window) {
        pane(m, f, a, high(end), y, top, -.123, paint.board);
        pane(m, f, a, high(end), y + (top - y) * .54, y + (top - y) * .58, -.147, paint.post);
      }
      if (kind === 'c') pane(m, f, a, high(end), y + (top - y) * .54, top - .16, -.007, paint.board);
      if (window) for (let t = j; t < end; t++) galleryWindow(m, f, low(t), high(t + 1), y, top - .16, -.02, paint, kind === 'j');
    }
    j = end;
  }
}

// 트인 두 줄의 주춧돌은 위쪽 둘레가 기둥 밑과 일치하므로 덮개가 필요 없다.
function galleryPost(m, p, y, high, r, paint, stone, turn = 0) {
  const foot = stone ? .26 : 0;
  if (foot) {
    const ring = (i, width, base) => [p[0] + Math.cos(turn + i * Math.PI / 3) * width, base, p[1] + Math.sin(turn + i * Math.PI / 3) * width];
    for (let j = 0; j < 6; j++) {
      const a = turn + (j + .5) * Math.PI / 3;
      m.poly([ring(j, r * 1.45, y), ring(j + 1, r * 1.45, y), ring(j + 1, r, y + foot), ring(j, r, y + foot)], stone, [Math.cos(a), .2, Math.sin(a)]);
    }
  }
  post(m, p, y + foot, high, r, paint.post, { sides: 6, turn });
}

// 복랑의 기둥은 안뜰 쪽 칸을 기준으로 한다. 모서리에서 바깥 벽은 두 칸씩 더 돌아간다.
function galleryGrid(f, L, inner, count) {
  const [a, b] = inner.map(([x, z]) => (x - f.ox) * f.tx + (z - f.oz) * f.tz);
  const grid = range(count + 1, i => lerp(a, b, i / count));
  if (a > .1) grid.unshift(0, a / 2);
  if (b < L - .1) grid.push((b + L) / 2, L);
  return grid;
}

/**
 * 행각: 길을 따라 도는 맞배 기와 회랑. courses는 각 구간을 등분해 놓는 기단 윗면의 높이다. nodes = [x, z, 땅 높이]의 꺾은 길, half = 가운데에서 처마 끝, 왼쪽(left)과 오른쪽(right)은 길을 따라 걸을 때의 벽면이다.
 * 칸 글자는 infill과 같고 o는 트인 회랑이라 안쪽 벽이 보인다. 땅이 기울면 0.5m 안쪽의 층으로 나눠 지붕이 계단지게 한다.
 */
export function cloister(m, nodes, { half = 4.8, eave = 1.15, h = 3, base = .5, rise = 2.5, bay = 3.9, left = 'b', right = 'o', paint: over = {}, r = .2, pitch = .85, tile = '#5b6062', closed = [true, true], step = .5, courses, loft, trim = 0, square = true, middle = false, innerBays, leaves, transom, bayAt, rafterAt, spur = false, levelCorners = false } = {}) {
  const paint = { ...PAINT, ...over }, roof = m.finish('roof-tile', tile, .35, .4), stone = m.finish('stone', '#bdb7aa', .3, .45), crest = m.finish('stucco', '#6c7072', .4, .5), n = nodes.length - 1;
  const dirs = range(n, i => { const [a, b] = [nodes[i], nodes[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }), normal = ([x, z]) => [-z, x];
  const corner = (i, off) => { const a = normal(dirs[Math.max(0, i - 1)]), b = normal(dirs[Math.min(n - 1, i)]), k = off / (1 + a[0] * b[0] + a[1] * b[1]); return [nodes[i][0] + (a[0] + b[0]) * k, nodes[i][1] + (a[1] + b[1]) * k]; };
  const floor = paint.earth ? m.finish('stucco', paint.earth, .28, .4) : stone;
  const wall = half - eave, climb = d => rise * (.72 * d + .28 * d * d), rows = m.fine ? [0, .3, .65, 1] : [0, 1];
  // 구간마다 층의 기단 높이. levelCorners면 모서리에 닿는 두 층이 꼭짓점의 땅 높이를 함께 써서 층은 구간 중간에서만 진다.
  const levels = range(n, i => {
    if (courses?.[i]) return courses[i];
    const g0 = nodes[i][2] ?? 0, g1 = nodes[i + 1][2] ?? 0, count = Math.max(1, Math.round(Math.abs(g1 - g0) / step));
    const from = levelCorners && i > 0, to = levelCorners && i < n - 1, level = t => lerp(g0, g1, t) + base;
    if (from && to) return count === 1 && g0 === g1 ? [level(0)] : range(count + 1, q => level(q / count));
    return range(count, q => level((q + (from ? 0 : to ? 1 : .5)) / count));
  });
  const apart = (a, b) => Math.abs(a - b) > 1e-6;
  let previous;
  for (let i = 0; i < n; i++) {
    const g0 = nodes[i][2] ?? 0, g1 = nodes[i + 1][2] ?? 0, pieces = levels[i].length, length = Math.hypot(nodes[i + 1][0] - nodes[i][0], nodes[i + 1][1] - nodes[i][1]);
    // 안칸이 정해진 구간은 층의 경계를 칸의 경계에 맞춘다.
    const cut = q => innerBays && !courses?.[i] ? Math.round(q / pieces * innerBays[i]) / innerBays[i] : q / pieces;
    const walk = Array.isArray(left) ? left[i] : left, inner = walk.includes('o') ? 1 : -1;
    const at = (t, off) => {
      if (t === 0 || t === 1) return corner(i + t, off);
      // 기단 높이가 바뀌는 경계가 세 줄 기둥을 가로질러 직선으로 이어진다.
      const offset = innerBays ? inner * wall : off, a = corner(i, offset), b = corner(i + 1, offset);
      return [lerp(a[0], b[0], t) - dirs[i][1] * (off - offset), lerp(a[1], b[1], t) + dirs[i][0] * (off - offset)];
    };
    for (let q = 0; q < pieces; q++) {
      const t0 = cut(q), t1 = cut(q + 1), y = levels[i][q], ye = y + h + .12, [nx, nz] = normal(dirs[i]), first = i === 0 && q === 0, last = i === n - 1 && q === pieces - 1;
      // 정자 쪽 마루 끝만 정자 팔각형 변에 맞추고, 벽과 지붕은 더 안으로 물린다.
      const end = last && trim ? t1 - trim / length : t1;
      // 아래층 위로 걸치는 쪽 지붕은 12cm 내민다.
      const higher = k => levels[i][k] !== undefined && y - levels[i][k] > 1e-6, over = k => m.fine && higher(k) ? .12 / length : 0;
      const r0 = t0 - over(q - 1), r1 = t1 + over(q + 1);
      const pad = [at(t0, wall + .55), at(end, wall + .55), at(end, -wall - .55), at(t0, -wall - .55)]; m.poly(pad.map(([x, z]) => [x, y, z]), floor, [0, 1, 0]);
      // 양 끝은 박공 아래에서 지면까지 닫고 중간 단은 높이 차이만큼 한 면을 댄다.
      const bottom = y - (courses ? 2.5 : 1.6);
      const fascia = (a, b, low, high, sign) => {
        const facing = [sign * dirs[i][0], 0, sign * dirs[i][1]];
        m.poly([[a[0], low, a[1]], [b[0], low, b[1]], [b[0], high, b[1]], [a[0], high, a[1]]], stone, facing, { eaves: high });
      };
      if (first && closed[0]) fascia(pad[0], pad[3], bottom, y, -1);
      if (!first && apart(previous, y)) fascia(pad[0], pad[3], Math.min(previous, y), Math.max(previous, y), previous < y ? -1 : 1);
      if (last && closed[1]) fascia(pad[1], pad[2], bottom, y, 1);
      previous = y;
      if (loft) {
        const deck = [at(t0, wall), at(end, wall), at(end, -wall), at(t0, -wall)];
        m.poly(deck.map(([x, z]) => [x, y + loft, z]), m.finish('wood', '#79573e', .32, .35), [0, 1, 0]);
      }
      for (const s of [1, -1]) {
        const pts = (off, to = t1) => s > 0 ? [at(t0, off * s), at(to, off * s)] : [at(to, off * s), at(t0, off * s)], [A, B] = pts(wall), [C, D] = pts(half), L = Math.hypot(B[0] - A[0], B[1] - A[1]), f = face(A[0], A[1], nx * s, nz * s), own = s > 0 ? left : right, kinds = Array.isArray(own) ? own[i] : own;
        const grid = innerBays && galleryGrid(f, L, pts(s * inner * wall), Math.round(t1 * innerBays[i]) - Math.round(t0 * innerBays[i]));
        const k = grid ? grid.length - 1 : Math.max(1, Math.round(L / bay)), station = j => grid?.[j] ?? L * j / k;
        const roofed = off => s > 0 ? [at(r0, off * s), at(r1, off * s)] : [at(r1, off * s), at(r0, off * s)];
        const [P, Q] = pts(wall + .55, end); m.poly([[P[0], bottom, P[1]], [Q[0], bottom, Q[1]], [Q[0], y, Q[1]], [P[0], y, P[1]]], stone, [nx * s, 0, nz * s], { eaves: y });
        skin(m, rows.map(d => { const [a, b] = roofed(half * (1 - d)); const c = a[0] * f.tx + a[1] * f.tz, e = b[0] * f.tx + b[1] * f.tz; return [[a[0], ye + climb(d), a[1], c, d], [b[0], ye + climb(d), b[1], e, d]]; }), roof);
        const quad = (a, b, y0, y1, hex) => flat(m, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], hex);
        quad(...roofed(half), ye - .24, ye, paint.eave); flat(m, [[A[0], y + h + .14, A[1]], [B[0], y + h + .14, B[1]], [D[0], ye - .24, D[1]], [C[0], ye - .24, C[1]]], paint.soffit);
        if (!m.fine) {
          distantGallery(m, f, L, k, kinds, y, loft ?? h, r, paint, bayAt, grid);
          if (loft) distantGallery(m, f, L, k, kinds, y + loft, h - loft, r, paint, bayAt, grid);
          if (first && !closed[0] || last && !closed[1]) {
            const [a, b] = pts(0);
            flat(m, [[A[0], y + h, A[1]], [B[0], y + h, B[1]], [b[0], ye + rise, b[1]], [a[0], ye + rise, a[1]]], paint.soffit);
          }
          continue;
        }
        const reach = j => {
          if (last || j !== (s > 0 ? k : 0)) return [y, y + h];
          const next = levels[i][q + 1] ?? levels[i + 1][0];
          return [Math.min(y, next), Math.max(y, next) + h];
        };
        lintelLine(m, f, L, y + h, paint, r);
        if (loft) beam(m, f, 0, L, y + loft - .23, y + loft, -.12, .12, paint.post, 'fud');
        if (paint.earth && kinds.includes('a')) {
          // 회랑 바깥쪽에는 빠진 칸을 제외하고 기단의 가로 줄눈을 잇는다.
          const start = (P[0] - f.ox) * f.tx + (P[1] - f.oz) * f.tz;
          const stop = (Q[0] - f.ox) * f.tx + (Q[1] - f.oz) * f.tz;
          for (let t = y - .27; t > y - 1.65; t -= .342) pane(m, f, start, stop, t - .013, t + .013, .557, '#90887a');
        }
        const other = s > 0 ? right : left, opposite = Array.isArray(other) ? other[i] : other;
        if (kinds.includes('o') || opposite.includes('o') || first && !closed[0] || last && !closed[1]) {
          // 열린 회랑에서 보이는 서까래 안쪽의 두 물매. 가운데 기둥은 안쪽 한 줄만 세운다.
          const [a, b] = pts(0);
          flat(m, [[A[0], y + h, A[1]], [B[0], y + h, B[1]], [b[0], ye + rise, b[1]], [a[0], ye + rise, a[1]]], paint.soffit);
          if (paint.earth) {
            // 낮은 복랑에서 보이는 양 물매의 서까래와 마룻대.
            const n = Math.ceil(L / .51);
            for (let j = 0; j < n; j++) {
              const t = (j + .5) / n, [x, z] = mix(a, b, t);
              const end = (x - f.ox) * f.tx + (z - f.oz) * f.tz, u = t * L;
              const p = (d, v) => m.on(f, (d ? end : u) + v, d ? ye + rise - .096 : y + h - .09, d ? -wall : 0);
              flat(m, [p(0, -.074), p(0, .074), p(1, .074), p(1, -.074)], paint.rafter);
              flat(m, [p(0, -.074), p(1, -.074), m.on(f, end, ye + rise, -wall), m.on(f, u, y + h, 0)], paint.beam);
            }
            if (s > 0) beam(m, f, 0, L, ye + rise - .24, ye + rise, -wall - .12, -wall + .12, paint.post, 'fu');
          }
          if (middle && kinds.includes('o') && (s > 0 || !opposite.includes('o'))) {
            for (let t = 0; t < k + (grid ? 1 : 0); t++) {
              const u = station(t), [x, , z] = m.on(f, u, 0, -wall);
              if (grid && t === (s > 0 ? 0 : k) && q) continue;
              if (grid) galleryPost(m, [x, z], ...reach(t), r, paint, stone);
              else post(m, mix(a, b, t / k), y, y + h, r, paint.post, { sides: 4 });
              // 두리기둥에 물리는 대들보 앞면은 기둥 안에 잠긴다.
              const buried = grid && Math.hypot(.1, r * .5) < r * Math.cos(Math.PI / 6);
              beam(m, f, u - .1, u + .1, y + h - .2, y + h, -2 * wall + r * .5, -r * .5, paint.beam, buried ? 'ulr' : 'fulr');
            }
            if (grid && !last && q === pieces - 1) galleryPost(m, s > 0 ? b : a, ...reach(s > 0 ? k : 0), r, paint, stone);
          }
        }
        if (!loft) galleryFill(m, f, station, k, kinds, y, h, r, paint, { leaves, transom, rails: true }, bayAt);
        else for (let j = 0; j < k; j++) {
          const a = station(j) + r * .56, b = station(j + 1) - r * .56, fill = kinds[j % kinds.length];
          if (bayAt?.(m, f, (a + b) / 2, b - a, y, h)) continue;
          infill(m, f, a, b, y, y + loft - .23, -.02, fill, paint, { leaves, transom });
          infill(m, f, a, b, y + loft, y + h - .3, -.02, fill, paint, { leaves, transom });
        }
        if (spur && kinds.includes('o')) {
          const mid = face((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, f.nx, f.nz);
          wings(m, mid, L / 2, range(k + 1, t => station(t) - L / 2), y + h - .28, .34, .21, 1, paint);
        }
        for (let j = 0; j <= k; j++) {
          if (grid ? !first && j === (s > 0 ? 0 : k) : (!first && !q && s > 0 && !j || j === k && !last && s < 0)) continue;
          const [x, , z] = m.on(f, station(j), 0, 0);
          if (grid) {
            galleryPost(m, [x, z], ...reach(j), r, paint, kinds.includes('o') ? stone : null, Math.atan2(nz, nx));
            continue;
          }
          post(m, [x, z], y, y + h, r, paint.post, { sides: square ? 4 : 8, turn: Math.atan2(nz, nx) + (square ? Math.PI / 4 : 0) });
          if (kinds.includes('o')) m.block([x - r * 1.3, x + r * 1.3, z - r * 1.3, z + r * 1.3], y, [x - r, x + r, z - r, z + r], y + .3, stone, 'fblr');
        }
        const E = Math.hypot(D[0] - C[0], D[1] - C[1]), c = Math.round(E / pitch);
        for (let j = 0; j <= c; j++) {
          const t = (j + .5) / (c + 1), a = mix(A, B, t), b = mix(C, D, t);
          const ends = face(b[0], b[1], f.nx, f.nz), u = (a[0] - b[0]) * f.tx + (a[1] - b[1]) * f.tz;
          if (rafterAt?.(m, ends, u, y + h, ye, eave, paint)) continue;
          roundRafter(m, ends, [u, y + h + .1, -eave], [0, ye - .23, 0], .089, paint, true);
        }
      }
      // 마루의 끝 기와는 박공보다 5cm 내민다. 끝의 면과 박공이 같은 평면에 놓이지 않는다.
      const top = ye + climb(1), line = [at(r0, 0), at(r1, 0)].map(([x, z], j) => {
        const lip = m.fine ? (j ? .05 : -.05) : 0;
        return [x + dirs[i][0] * lip, top, z + dirs[i][1] * lip];
      });
      ridge(m, line, .34, .32, crest, { ends: m.fine });
      // 지붕이 끝나는 자리의 박공.
      for (const [t, on, d] of [[t0, first && closed[0], -1], [t1, last && closed[1], 1]]) if (on) for (const s of [1, -1]) {
        const e = rows.map(v => { const p = at(t, half * (1 - v) * s); return [p[0], ye + climb(v), p[1]]; });
        for (let j = 1; j < e.length; j++) flat(m, [[e[j - 1][0], ye, e[j - 1][2]], [e[j][0], ye, e[j][2]], e[j], e[j - 1]], paint.board);
        const a = at(t, wall * s), b = at(t, 0); m.poly([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], ye, b[1]], [a[0], ye, a[1]]], m.finish('hanok', '#d9d2c0', .2, .3), [dirs[i][0] * d, 0, dirs[i][1] * d]);
      }
      // 층이 지는 자리는 높은 쪽만 아래 지붕에서 제 지붕까지 한 장으로 막는다.
      for (const [k, t] of [[q - 1, r0], [q + 1, r1]]) if (higher(k)) for (const s of [1, -1]) {
        const drop = y - levels[i][k] + .05, e = rows.map(v => { const p = at(t, half * (1 - v) * s); return [p[0], ye + climb(v), p[1]]; });
        for (let j = 1; j < e.length; j++) flat(m, [[e[j - 1][0], e[j - 1][1] - drop, e[j - 1][2]], [e[j][0], e[j][1] - drop, e[j][2]], e[j], e[j - 1]], paint.eave);
        if (m.fine) ridge(m, e, .22, .2, crest);
      }
      // 높이가 같은 모서리는 바깥 지붕이 만나는 선에 추녀마루를 얹는다.
      if (m.fine && q === pieces - 1 && i < n - 1 && !apart(levels[i + 1][0], y)) {
        const turn = dirs[i + 1][0] * normal(dirs[i])[0] + dirs[i + 1][1] * normal(dirs[i])[1];
        if (Math.abs(turn) > .5) ridge(m, rows.map(v => { const p = corner(i + 1, -Math.sign(turn) * half * (1 - v)); return [p[0], ye + climb(v), p[1]]; }), .26, .22, crest);
      }
    }
  }
}
const lintelLine = (m, f, L, y, paint, r) => { beam(m, f, 0, L, y - .3, y + .14, -.05, r * .8, paint.beam, 'fu'); };

/** 현판. 글자는 오른쪽에서 왼쪽으로 쓴다(ltr이면 왼쪽부터). */
export function plaque(m, f, u, y, w, wide, tall, text, { board = '#26211d', ink = '#c9a856', rim = '#4b8a74', tilt = .14, ltr = false, vertical = false, thick, frame = Math.min(.1, .087 * Math.min(wide, tall)) } = {}) {
  const at = (a, b, d = 0) => m.on(f, u + a, y + b, w + (b / tall + .5) * tilt + d), quad = (a, b, c, d, z, hex) => flat(m, [at(a, c, z), at(b, c, z), at(b, d, z), at(a, d, z)], hex), W = wide / 2, H = tall / 2, chars = [...text];
  const edge = W + frame, top = H + frame;
  if (!m.fine) return quad(-edge, edge, -top, top, 0, board);
  quad(-edge, edge, -top, top, 0, rim);
  // 현판을 비스듬히 볼 때에도 앞면과 옆면 사이에 틈이 나지 않게 각재를 두른다.
  for (const s of [-1, 1]) {
    flat(m, [at(s * edge, -top), at(s * edge, top), at(s * edge, top, -.095), at(s * edge, -top, -.095)], rim);
    flat(m, [at(-edge, s * top), at(edge, s * top), at(edge, s * top, -.095), at(-edge, s * top, -.095)], rim);
  }
  quad(-W, W, -H, H, .008, board);
  const n = chars.length, cell = vertical ? tall / n : wide / n, size = (vertical ? Math.min(cell, wide) : Math.min(cell, tall)) * .81;
  chars.forEach((char, i) => {
    const slot = ltr || vertical ? i : n - 1 - i, x0 = vertical ? -size / 2 : -W + cell * (slot + .5) - size / 2, y0 = vertical ? H - cell * (slot + .5) - size / 2 : -size / 2;
    const strokes = HANJA[char] ?? '', grid = /[A-F]/.test(strokes) ? 15 : 9, radius = thick ?? (grid === 15 ? .064 : .079);
    for (const line of strokes.split(' ')) for (let k = 2; k < line.length; k += 2) {
      const [ax, ay, bx, by] = [line[k - 2], line[k - 1], line[k], line[k + 1]].map(v => parseInt(v, grid + 1) / grid * size), L = Math.hypot(bx - ax, by - ay) || 1, p = (bx - ax) / L * radius * size / 2, q = (by - ay) / L * radius * size / 2;
      flat(m, [[ax - p * .42 + q, ay - q * .42 - p], [bx + p * .65 + q * .82, by + q * .65 - p * .82], [bx + p * .36 - q * .67, by + q * .36 + p * .67], [ax - p * .27 - q, ay - q * .27 + p]].map(([a, b]) => at(x0 + a, y0 + b, .02)), ink, { rough: .5 });
    }
  });
}

/**
 * 전각 한 채: 기단, 계단, 몸체와 지붕, 현판. rim = 기단이 벽선보다 나간 폭 [옆, 앞, 뒤], steps = [면 s·n·e·w, 가운데, 반폭, 내려가는 바닥, 옵션],
 * porch = 앞이나 뒤의 트인 칸 안쪽에 물려 세운 문 [[면, 첫 칸, 끝 칸, 물린 깊이, 칸 글자], …], more(m, y, X, Z)는 그 집에만 있는 것.
 */
export const building = (name, spec) => (lib, place) => { const m = new Mason(lib, place); raise(m, spec); return m.build(name); };
export function raise(m, spec) {
  const { y = .9, ground = -1.2, rim = [1.3, 1.5, 1.3], steps = [], plate, more, terrace: own } = spec, first = spec.levels[0], X = sum(first.bays[0]) / 2, Z = sum(first.bays[1]) / 2, rect = [-X - rim[0], X + rim[0], -Z - (rim[2] ?? rim[1]), Z + rim[1]];
  terrace(m, rect, ground, y, own);
  const lip = own?.lip ?? .1;
  const edge = { s: face(0, rect[3] + lip, 0, 1), n: face(0, rect[2] - lip, 0, -1), e: face(rect[1] + lip, 0, 1, 0), w: face(rect[0] - lip, 0, -1, 0) };
  for (const [side, u, half, bottom = 0, o] of steps) { const f = edge[side]; stairs(m, f, u - half, u + half, y, bottom, { lip, ...o }); }
  hall(m, { ...spec, y });
  if (plate) { const [text, wide, tall, o = {}] = plate, k = o.level ?? 0, L = spec.levels[k], dapo = (L.bracket?.kind ?? 'dapo') === 'dapo', deep = sum(L.bays[1]) / 2; plaque(m, face(0, deep, 0, 1), o.u ?? 0, o.y ?? (k ? spec.levels[k - 1].top : y) + L.h + (dapo ? .75 : -.05), o.w ?? (dapo ? (L.bracket?.out ?? .9) + .38 : (L.bracket?.out ?? .3) + .52), wide, tall, text, o); }
  more?.(m, y, X, Z);
}

// 팔우정의 낙양. 창 좌우에서 늘어진 판의 끝을 오리고 가장자리에 색 띠를 댄다.
function nakyang(m, f, half, y, w, size, paint) {
  const rim = [[0, 1], [.16, .88], [.17, .68], [.3, .6], [.37, .4], [.55, .31], [.63, .19], [.85, .22], [1, 0]];
  for (const s of [-1, 1]) {
    const pt = ([u, v], k) => m.on(f, s * (half - size * k * u), y - size * k * v, w);
    for (let i = 1; i < rim.length; i++) {
      const a = rim[i - 1], b = rim[i];
      flat(m, [pt([0, 0], 0), pt(a, .82), pt(b, .82)], paint.beam);
      flat(m, [pt(a, .82), pt(a, 1), pt(b, 1), pt(b, .82)], paint.gold);
    }
  }
}

/** 모난 정자(네모·여섯모·여덟모). radius = 기둥이 선 다각형의 꼭짓점 반지름. levels의 floor가 있으면 난간을 두른다. */
export function pavilion(m, { sides = 6, radius, y = 0, levels, roof, paint: over = {}, double = true, pitch = .42, white = true, tile = '#5b6062', beasts = 0, crown }) {
  const paint = { ...PAINT, ...over }, tiled = m.finish('roof-tile', tile, .35, .4); let top = y;
  levels.forEach((level, k) => {
    const last = k === levels.length - 1, { h, r = .16, fill = 'o', floor, bracket = {}, eave = 1.3, drop = eave * .22, scale = 1, inset = 0, sill = .2, transom = 0, leaves = 2 } = level, R0 = radius * scale, a0 = R0 * Math.cos(Math.PI / sides), half = R0 * Math.sin(Math.PI / sides), base = level.y ?? top, { height = .5, out = .4, tiers = 2, kind = 'ik' } = bracket;
    const faces = range(sides, i => { const a = Math.PI / 2 + i * 2 * Math.PI / sides, nx = Math.cos(a), nz = Math.sin(a); return face(nx * a0, nz * a0, nx, nz); });
    faces.forEach((f, i) => {
      lintel(m, f, half, [-half, half], base + h, .3, paint, { plate: 0, r, decor: !last || levels.length === 1 });
      infill(m, f, -half + r * .7, half - r * .7, base, base + h - .3, -inset, fill.length > 1 ? fill[i % fill.length] : fill, paint, { sill, transom, leaves });
      if (m.fine && level.nakyang) {
        nakyang(m, f, half - r * .5, base + h - .25, .14, .54, paint);
        if (floor) nakyang(m, f, half + floor * Math.tan(Math.PI / sides), base + .02, floor, .28, paint);
      }
      if (level.gallery) level.gallery(m, f, i, half, base, floor, paint);
      else if (floor) {
        const extra = floor * Math.tan(Math.PI / sides);
        railing(m, f, -half - extra, half + extra, base + .02, floor, paint, { h: .7, pitch: level.straight ? .35 : .7, straight: level.straight });
        if (m.fine && floor > .49) flat(m, [m.on(f, -half, base + .018, 0), m.on(f, half, base + .018, 0), m.on(f, half + extra, base + .018, floor), m.on(f, -half - extra, base + .018, floor)], paint.board);
      }
      if (level.roof || last) { if (kind === 'ik') wings(m, f, half, [-half, half], base + h, height, out, tiers, paint, out * Math.tan(Math.PI / sides)); else brackets(m, f, half, [-half, ...range(level.between ?? 1, q => lerp(-half, half, (q + 1) / ((level.between ?? 1) + 1))), half], base + h, height, out, tiers, paint); }
      if (!m.fine) {
        pane(m, f, -half, -half + r, base, base + h, .08, paint.post);
        pane(m, f, half - r, half, base, base + h, .08, paint.post);
        return;
      }
      const [x, , z] = m.on(f, -half, 0, 0);
      if (level.through) {
        const foot = { sides, prism: true, turn: Math.PI / sides };
        post(m, [x, z], level.footLevel ?? base - .26, base + .22, r * 1.5, paint.white, { ...foot, top: r * 1.17 });
        post(m, [x, z], base + .22, base + level.through, r, paint.post, foot);
      } else if (level.through !== false) post(m, [x, z], base, base + h, r, paint.post, { sides: level.square ? 4 : 8 });
    });
    if (fill.includes('o')) {
      const t = base + h;
      flat(m, faces.map(f => m.on(f, -half, t, 0)), paint.soffit);
    }
    if (!level.roof && !last) { top = base + h; return; }
    const shape = last ? roof : level.roof, yb = base + h + height, thick = shape.thick ?? .24, R = roofShape({ X: a0 + out + eave, Z: a0 + out + eave, y: yb - drop + thick, sides, curl: .4, sweep: .2, power: 2, ...shape });
    tiles(m, R, tiled); eaves(m, R, [0, a0 + out, yb], paint, { double, pitch, thick, square: level.squareRafters }); crests(m, R, paint, { white, beasts, height: roof.crest ?? .6, width: .34 });
    top = last ? R.top : R.y + R.climb(1);
    if (last && crown) finial(m, top - .15, crown.profile, crown);
  });
  return top;
}
