// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 경회루. 루의 중심이 원점이다. 동쪽에 다리 셋, 서쪽에 배로 내려가는 계단이 있다.
import { Mason, face } from '../mason.js';
import { beam, figure, flat, hall, PAINT, pane, plaque, post, stairs, stations, terrace } from './parts-palace.js';

const front = [4.55, 4.85, 4.95, 5.7, 4.95, 4.85, 4.55], side = [5.2, 5.75, 6.6, 5.75, 5.2];
const xs = stations(front), zs = stations(side), X = xs.at(-1), Z = zs.at(-1);
const ground = .9, deck = ground + 5.45, eave = deck + 3.87;
const south = face(0, Z, 0, 1), north = face(0, -Z, 0, -1);
const east = face(X, 0, 1, 0), west = face(-X, 0, -1, 0);

// 『고궁문화』 제7호 그림 9. 같은 다리에서도 섬 쪽과 육지 쪽의 동물이 다르다.
const animals = {
  dragon: [[-.29, -.02], [.27, -.02], [.13, .19], [.38, .31, .55], [.39, .42, .6], [.2, .42], [.08, .55, .8], [-.1, .63, 0], [-.04, .39], [-.16, .25], [-.41, .31, 0]],
  kirin: [[-.24, -.02], [.27, -.02], [.18, .29], [.36, .36, .58], [.31, .47, .68], [.11, .53], [-.14, .74, 0], [-.04, .51, .83], [.01, .36], [-.27, .309], [-.38, .11]],
  chi: [[-.21, -.02], [.17, -.02], [.15, .18], [.21, .258], [.3, .32, .58], [.28, .406, .67], [.21, .427], [.17, .51, .76], [.091, .526], [-.06, .461], [-.07, .39], [-.194, .32], [-.25, .19]],
  zouwu: [[-.29, -.02], [.24, -.02], [.18, .156], [.39, .27, .67], [.24, .42], [.05, .51], [.03, .3], [-.21, .32], [-.47, .21, .35], [-.42, .1, .39], [-.32, .19]],
  elephant: [[-.28, -.02], [.23, -.02], [.21, .28], [.31, .14, .63], [.46, .23, .65], [.4, .1, .5], [.31, .073, .5], [.44, .015, .46], [.5, .085, .33], [.42, .41, .76], [.27, .53], [.05, .46], [-.21, .38], [-.347, .24]],
  haechi: [[-.33, -.02], [.27, -.02], [.19, .23], [.39, .28, .58], [.36, .42, .75], [.2, .53], [.18, .69, 0], [.09, .52], [-.07, .47], [-.11, .31], [-.3, .28], [-.38, .11]],
};

// 가운데 다리의 뭍 쪽 난간석. 동쪽 면에 꽃잎이 새겨지고 그 위에 두 앞발이 걸친다.
function chi(m, x, y, z) {
  const dir = z < 1 ? 1 : -1;
  const on = (u, h, d) => [x + .252 + d, y + h, z + u];
  for (const i of [-1.5, -.5, .5, 1.5]) {
    const u = i * .12;
    for (const s of [-1, 1]) flat(m, [
      on(u, -.274, .017), on(u + s * .054, -.252, 0), on(u + s * .056, -.068, 0),
      on(u, -.032, .018),
    ], '#cdc5b6');
  }
  for (const a of [-.134, .134]) {
    figure(m, [x + a, y, z], [0, dir], [[.04, -.01], [.275, 0, .71], [.263, .067], [.1, .151], [.037, .107]], 1, .149, '#bcb5a8');
  }
  figure(m, [x, y, z], [0, dir], animals.chi, 1, .375, '#b6afa2');
  for (const sign of [-1, 1]) {
    const at = (u, h, d) => [x + d * sign, y + h, z + u * dir];
    const carving = (points, stone) => flat(m, points.map(p => at(...p)), stone);
    carving([[.128, .413, .164], [.198, .459, .166], [.19, .394, .185], [.173, .371, .19]], '#cdc6b8');
    carving([[.164, .419, .184], [.214, .411, .183], [.195, .39, .193], [.169, .391, .197]], '#8a8377');
    carving([[.02, .33, .193], [.094, .36, .209], [.196, .357, .184], [.125, .304, .215], [.063, .295, .194]], '#c7c0b0');
    for (const v of [.108, .185]) {
      carving([[-.186, v, .204], [-.055, v + .044, .198], [-.007, v + .122, .197], [-.075, v + .076, .212], [-.175, v + .051, .189]], '#cec6b7');
    }
  }
}

// 석축과 석교의 팔각 난간대 아래에 허리가 오목한 하엽동자를 세운다.
function stoneRail(m, path, y, stone, bridge) {
  for (let k = 1; k < path.length; k++) {
    const [x, z] = path[k - 1], [x1, z1] = path[k];
    const len = Math.hypot(x1 - x, z1 - z), f = face(x, z, (z - z1) / len, (x1 - x) / len);
    const n = Math.round(len / .986);
    if (!m.fine) {
      pane(m, f, 0, len, y, y + .195, 0, '#b5aea2');
      pane(m, f, 0, len, y + .699, y + .892, 0, '#c6c0b2');
      for (let j = 1; j < n; j += 2) pane(m, f, j * len / n - .112, j * len / n + .112, y + .195, y + .699, 0, '#bdb5a7');
      continue;
    }
    m.slab(f, 0, len, y, y + .21, -.155, .155, stone, 'fbt');
    const point = (j, u) => [u, y + .793 + .119 * Math.cos((j + .5) * Math.PI / 4), .119 * Math.sin((j + .5) * Math.PI / 4)];
    for (let i = 0; i < 8; i++) {
      const a = (i + 1) * Math.PI / 4;
      m.sheet(f, [point(i, 0), point(i, len), point(i + 1, len), point(i + 1, 0)], stone, [0, Math.cos(a), Math.sin(a)]);
    }
    for (let i = 1; i < n; i++) {
      const u = len * i / n, band = (l, w, b, h) => flat(m, [[-l, b], [l, b], [w, h], [-w, h]].map(([d, v]) => m.on(f, u + d, y + v, 0)), '#c8c0b1');
      band(.25, .103, .205, .44);
      band(.103, .312, .44, .709);
    }
    for (const j of k === 1 ? [k - 1, k] : [k]) {
      const [cx, cz] = path[j];
      const r = bridge ? .247 : .216, base = y + 1;
      m.box(cx - r, cx + r, y, base, cz - r, cz + r, stone, 'fblrt');
      if (!bridge) continue;
      m.box(cx - .262, cx + .262, base - .325, base - .277, cz - .262, cz + .262, stone, 'fblrt');
      if (bridge[j] === 'chi') chi(m, cx, base, cz);
      else figure(m, [cx, base, cz], [j === 1 ? 1 : -1, 0], animals[bridge[j]], 1, .426, '#b6afa2');
    }
  }
}

function island(m, stone) {
  const y = ground - .35, bank = 19.45, edge = bank + .1;
  terrace(m, [-bank, bank, -25.4, 25.4], -3.2, y, { floor: '#848760', courses: 5, courseHeight: .36 });
  terrace(m, [-X - 1.68, X + 1.68, -Z - 1.96, Z + 1.96], y - .06, ground, { cap: .18, floor: '#999387' });
  const fence = (path, bridge) => stoneRail(m, path, y, stone, bridge);
  const gaps = [-24.9];
  for (const [z, w, pair] of [[-18.3, 1.86, ['haechi', 'elephant']], [1, 1.86, ['zouwu', 'chi']], [19.9, 2.36, ['kirin', 'dragon']]]) {
    gaps.push(z - w, z + w);
    m.box(edge, 29.6, y - .65, y, z - w, z + w, stone, 'fbtu');
    for (const s of [-1, 1]) {
      const v = z + s * (w - .17);
      fence([[19.6, v], [29.4, v]], pair);
      if (m.fine) for (const x of [21.6, 24.4, 27.2]) {
        const a = z + s * (w - .64);
        m.box(x - .33, x + .33, -3.2, y - .65, a - .33, a + .33, stone, 'fblr');
        m.box(x - .45, x + .45, y - .89, y - .62, a - .44, a + .44, stone, 'fblru');
      }
    }
    // 남쪽 다리 중앙의 어도.
    if (z > 10) m.box(19.2, 29.6, y, y + .072, z - .83, z + .83, stone, 'fbt');
  }
  gaps.push(24.9);
  for (let i = 0; i < gaps.length; i += 2) fence([[19.1, gaps[i]], [19.1, gaps[i + 1]]]);
  for (const s of [-1, 1]) fence([[19.1, s * 24.9], [-19.1, s * 24.9], [-19.1, s * 1.74]]);
  stairs(m, face(-edge, 0, -1, 0), -1.45, 1.45, y, -1.26, { curb: .24 });
}

// 돌기둥 바깥 24개는 각주, 안 24개는 원주. 그 위에는 같은 자리에 나무기둥이 선다.
function columns(m, stone) {
  for (const [i, x] of xs.entries()) for (const [j, z] of zs.entries()) {
    const outer = !i || !j || i === 7 || j === 5;
    if (outer) {
      m.block([x - .48, x + .48, z - .48, z + .48], ground,
        [x - .38, x + .38, z - .38, z + .38], deck - .39, stone, 'fblr');
    } else {
      post(m, [x, z], ground, deck - .39, .48, '#b5af9f', { top: .38, sides: m.fine ? 10 : 6 });
      if (!m.fine) continue;
      post(m, [x, z], deck, eave + 1.18, .31, PAINT.post, { top: .27 });
    }
    if (m.fine) {
      if (outer) {
        m.box(x - .425, x + .425, deck - .83, deck - .38, z - .425, z + .425, m.finish('stone', '#63554f', .22, .24), 'fblru');
      } else {
        m.box(x - .51, x + .51, ground, ground + .33, z - .51, z + .51, stone, 'fblrt');
        post(m, [x, z], deck - .81, deck - .43, .417, '#544c46', { sides: 8 });
      }
    }
  }
}

// 동남쪽과 서남쪽에 놓은 목계단. 마루를 비우고 그 안으로 층계를 올린다.
function stair(m, x, z0, z1) {
  const count = 23, step = i => z0 + (z1 - z0) * i / count, at = i => deck - (deck - ground) * i / count;
  const timber = m.finish('wood', '#765139', .3, .3);
  if (!m.fine) {
    flat(m, [[x - 1, deck, z0], [x + 1, deck, z0], [x + 1, ground, z1], [x - 1, ground, z1]], PAINT.board);
    return;
  }
  for (let i = 0; i < count; i++) {
    m.box(x - .96, x + .96, at(i + 1), at(i), step(i), step(i + 1), timber, 't');
    pane(m, face(x, step(i + 1), 0, 1), -.96, .96, at(i + 1), at(i), 0, '#95655a', { upper: '#80574c' });
  }
  flat(m, [[x - .958, deck - .28, z0], [x + .958, deck - .28, z0], [x + .958, ground - .28, z1], [x - .958, ground - .28, z1]], '#5a4032');
  for (const s of [-1, 1]) {
    const u = x + s * .96;
    for (const [h, w] of [[.032, .4], [.91, .11]]) {
      const edge = d => [[u + d, at(0) + h, z0], [u + d, at(count) + h, z1]];
      const [a, b] = edge(-.08), [c, d] = edge(.08), low = p => [p[0], p[1] - w, p[2]];
      flat(m, [a, b, d, c], PAINT.post);
      for (const [p, q] of [[a, b], [c, d]]) flat(m, [p, q, low(q), low(p)], PAINT.board);
    }
    for (const i of [0, 5, 10, 15, 20, count]) post(m, [u, step(i)], at(i) - .32, at(i) + .96, .09, PAINT.post, { sides: 4 });
  }
}

// 하층 우물반자. 한 장으로 이은 격자에 황색 꽃무늬를 번갈아 넣고 계단이 지나가는 두 곳을 비운다.
function coffers(m, base, z0, z1) {
  const y = deck - .695, nx = 29, nz = 23, dx = 2 * X / nx, dz = 2 * Z / nz;
  const strip = (a, b, c, d, h) => flat(m, [[a, h, c], [b, h, c], [b, h, d], [a, h, d]], '#bb6145');
  for (let j = 1; j < nx; j++) {
    const x = -X + j * dx, bar = (a, b) => strip(x - .059, x + .059, a, b, y);
    if (Math.abs(Math.abs(x) - base) < 1.06) {
      bar(-Z, z0);
      bar(z1, Z);
    } else bar(-Z, Z);
  }
  for (let i = 0; i < nz; i++) {
    const z = -Z + i * dz, bar = (a, b) => strip(a, b, z - .068, z + .068, y - .012);
    if (i && z > z0 - .07 && z < z1 + .07) {
      bar(-X, -base - 1);
      bar(-base + 1, base - 1);
      bar(base + 1, X);
    } else if (i) bar(-X, X);
    for (let j = i % 2; j < nx; j += 2) {
      const x = -X + (j + .5) * dx, v = z + dz / 2;
      if (Math.abs(Math.abs(x) - base) < 1.37 && v > z0 - .37 && v < z1 + .37) continue;
      for (const a of [-1, 1]) {
        const petal = [[-.32, -.32], [.11, -.11], [.32, .32], [-.11, .11]];
        flat(m, petal.map(([p, q]) => [x + p, y + .004 * a, v + a * q]), '#cf9e56', { upper: '#efc275' });
      }
    }
  }
}

function flooring(m) {
  const wood = m.finish('wood', '#795538', .27, .3);
  const piece = (a, b, c, d) => {
    m.box(a, b, deck - .68, deck, c, d, wood, 'fblrt');
    flat(m, [[a, deck - .68, c], [a, deck - .68, d], [b, deck - .68, d], [b, deck - .68, c]], '#573b32');
  };
  const base = X - front[0] * .5, z0 = 6.35, z1 = 12.65;
  piece(-X, X, -Z, z0);
  piece(-X, X, z1, Z);
  piece(-base + 1, base - 1, z0, z1);
  for (const sign of [-1, 1]) {
    piece(sign > 0 ? base + 1 : -X, sign > 0 ? X : -base - 1, z0, z1);
    stair(m, sign * base, z0, z1);
  }
  if (!m.fine) return;
  coffers(m, base, z0, z1);
  // 외진, 헌, 정당의 높이 차이는 각각 25cm, 10cm다.
  for (const k of [1, 2]) {
    const x = -xs[k], z = -zs[k], y = deck + (k === 1 ? .25 : .35);
    m.box(-x, x, k === 1 ? deck : deck + .25, y, -z, z, wood, 'fblrt');
    for (const u of xs.slice(k + 1, -k - 1)) m.box(u - .04, u + .04, y, y + .018, -z, z, wood, 't');
    for (const v of zs.slice(k + 1, -k - 1)) m.box(-x, x, y, y + .024, v - .045, v + .045, wood, 't');
  }
}

// 안쪽 정당 양옆의 끝 문짝. 네모살은 바른 종이보다 조금 앞으로 내민다.
function folded(m, f, a, b, y, t) {
  const frame = '#659e86', bar = '#46715a';
  pane(m, f, a, b, y, t, .04, frame);
  const x = a + .083, w = b - .083;
  for (const side of [-1, 1]) {
    pane(m, f, x, w, y + .38, t - .087, side * .066, '#dbd2ba');
    for (let i = 1; i < 6; i++) {
      const u = x + (w - x) * i / 6;
      const z = i % 2 ? .2 : 0;
      pane(m, f, u - .018, u + .018, y + .38 + z, t - .087 - z, side * .083, bar);
    }
    for (let i = 0; i < 7; i++) {
      const h = y + .58 + (t - y - .867) * i / 6;
      pane(m, f, x, w, h - .014, h + .014, side * .087, bar);
    }
  }
}

// 두 줄의 내진 고주에 끼운 교창. 교창 아래 분합문을 들어 올려 바깥 마루까지 트인다.
function screens(m) {
  if (!m.fine) return;
  for (const k of [1, 2]) {
    const x = -xs[k], z = -zs[k], h = deck + 2.33 + .22 * k, t = h + 1.29;
    for (const [f, us] of [[face(0, z, 0, 1), xs], [face(0, -z, 0, -1), xs], [face(x, 0, 1, 0), zs], [face(-x, 0, -1, 0), zs]]) {
      beam(m, f, us[k], -us[k], h, h + .18, -.19, .19, PAINT.post);
      beam(m, f, us[k], -us[k], t, t + .13, -.18, .18, PAINT.board);
      pane(m, f, us[k], -us[k], t + .13, eave + .99, .014, '#ad9f7f');
      for (let j = k; j < us.length - k - 1; j++) {
        const a = us[j] + .17, b = us[j + 1] - .17, span = (b - a) / 4;
        pane(m, f, a, b, h + .18, t, 0, '#cfc3a3');
        const n = k === 2 ? 20 : 9, d = (b - a) / n, width = k === 2 ? 3 : 2;
        for (let l = 1 - width; l < n; l++) {
          const u = a + l * d, left = Math.max(u, a), right = Math.min(b, u + width * d);
          for (const [lo, hi] of [[h + .18, t], [t, h + .18]]) {
            const slat = (x, v) => m.on(f, x + v, lo + (hi - lo) * (x - u) / (d * width), hi > lo ? .021 : .027);
            flat(m, [slat(left, 0), slat(left, .054), slat(right, 0), slat(right, -.054)], '#4a634d');
          }
        }
        for (let i = 1; i < 3; i++) {
          const u = a + (b - a) * i / 3;
          pane(m, f, u - .034, u + .034, h + .18, t, .041, '#385748');
        }
        if (k === 2 && f.nx) {
          folded(m, f, a, a + span * .8, deck + .35, h);
          folded(m, f, b - span * .8, b, deck + .35, h);
        } else for (let l = 0; l < 4; l++) {
          const u = a + l * span, v = u + span - .04;
          beam(m, f, u, v, h - .12, h, .08, 2.06, PAINT.door, 'uf');
          beam(m, f, u + .082, v - .082, h - .137, h, .225, 1.725, '#ded6bb', 'u');
        }
      }
    }
  }
}

// 위층의 바깥 통로. 고주에서 바깥 기둥까지 들보가 걸리고, 그 위로 서까래가 나란히 보인다.
function walkway(m, f, us) {
  const width = us[1] - us[0], y = eave + .79;
  const on = (u, h, t) => m.on(f, u, y + h, t);
  const span = f.nx ? front[0] : side[0], end = us.at(-1) - width;
  const outer = f.nx ? end : end + width, n = Math.round(outer * 2 / .54);
  for (let j = 0; j < n; j++) {
    const u = (j * 2 + 1 - n) / n * outer;
    for (const s of [-1, 1]) {
      const w = u + .12 * s;
      flat(m, [on(u, -.146, -.04), on(w, -.048, -.04), on(w, .182, -span), on(u, .095, -span)], s < 0 ? '#59725d' : '#749073');
    }
  }
  for (const u of us.slice(1, -1)) {
    const a = -.665, b = -.102;
    beam(m, f, u - .175, u + .175, y + a, y + b, .004 - span, .02, '#829975', 'ulr');
    for (const s of [-1, 1]) {
      const band = (v, t, color) => flat(m, [[v, a + .022], [v + .072, a + .022], [t + .072, b - .019], [t, b - .019]].map(([w, h]) => on(u + .18 * s, h, .39 + w - span)), color);
      band(.03, .112, PAINT.blue);
      band(.132, .214, PAINT.gold);
      band(.234, .316, PAINT.red);
    }
  }
}

// 서까래 밑에 보이는 꽃무늬. 현판과 겹치지 않게 창방 바로 위에 잇는다.
function rosettes(m, f, us) {
  const half = us.at(-1), n = Math.round(2 * half / .515);
  beam(m, f, -half, half, eave + .035, eave + .333, .17, .325, '#563829', 'fut');
  for (let k = 0; k < n; k++) {
    const u = (2 * k + 1 - n) / n * half, y = eave + .181, h = .133;
    const petal = (a, b) => m.on(f, u + a * h, y + b * h, .337);
    flat(m, [[-1, 0], [-.5, -.88], [.5, -.88], [1, 0], [.5, .88], [-.5, .88]].map(([a, b]) => petal(a, b)), '#bf8c45', { upper: '#dab064' });
  }
}

function perimeter(m, f, us) {
  const w = us.at(-1);
  const end = w + .56;
  // 윗마루가 기둥 밖으로 뻗은 자리. 손스침 바로 아래에 녹청색 하엽을 대고 가는 계자각을 걸친다.
  beam(m, f, -end, end, deck - .725, deck + .08, -.12, .56, '#80554c', 'fut');
  beam(m, f, -end, end, deck + .76, deck + .856, .59, .726, '#896151', 'fut');
  if (!m.fine) {
    const n = Math.round(w / .66);
    for (let i = 0; i <= n; i++) {
      const u = (i * 2 / n - 1) * w;
      pane(m, f, u - .066, u + .066, deck, deck + .78, .637, '#755046');
    }
    return;
  }
  walkway(m, f, us);
  rosettes(m, f, us);
  pane(m, f, -end, end, deck + .12, deck + .369, .534, '#84574d');
  pane(m, f, -end, end, deck + .39, deck + .615, .517, '#374935');
  for (let i = 0; i < us.length; i++) {
    const u = us[i], n = i === 0 ? 1 : Math.round((u - us[i - 1]) / .61);
    pane(m, f, u - .25, u + .25, deck - .716, deck + .816, .575, '#764c43');
    if (!i) continue;
    for (let j = 1; j < n; j++) {
      const x = u + j / n * (us[i - 1] - u);
      const rib = (l, r, a, b, w0, w1, color) => flat(m, [[-l, a, w0], [l, a, w0], [r, b, w1], [-r, b, w1]].map(([v, y, d]) => m.on(f, x + v, deck + y, d)), color);
      rib(.058, .046, -.68, .676, .578, .671, '#67463f');
      rib(.061, .168, .634, .764, .688, .7, '#82a08b');
    }
  }
  for (let i = 1; i < us.length; i++) {
    const a = us[i - 1] + .19, b = us[i] - .19, t = eave - .41;
    pane(m, f, a, b, t - .126, t, .068, '#8c9f7a');
    pane(m, f, a, b, t - .174, t - .126, .076, '#465777');
    for (const [u, s] of [[a, 1], [b, -1]]) {
      const edge = [[.97, 0], [.96, .15], [.56, .18], [.43, .37], [.24, .53], [.2, 1.08], [0, 1.36]];
      const point = ([v, down], offset) => m.on(f, u + s * v, t - down, offset);
      const pivot = point([0, 0], .04);
      for (let j = 1; j < edge.length; j++) {
        const p = edge[j - 1], q = edge[j];
        flat(m, [pivot, point(p, .04), point(q, .04)], j % 2 ? PAINT.arm : '#829777');
        flat(m, [point(p, .04), point(q, .04), point(q, -.06), point(p, -.06)], PAINT.red);
      }
    }
  }
}

export function gyeonghoeru(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone', '#c6c0b2', .25, .4);
  island(m, stone);
  columns(m, stone);
  flooring(m);
  for (const [f, us] of [[south, xs], [north, xs], [east, zs], [west, zs]]) perimeter(m, f, us);
  hall(m, {
    y: deck, beasts: 11, pitch: .62,
    levels: [{ bays: [front, side], h: eave - deck, r: .34, square: true, base: false, fill: ['o', 'o', 'o', 'o'], eave: 2.95, drop: .67, bracket: { kind: 'ik', height: .87, out: .75, tiers: 2 } }],
    roof: { rise: 10.04, ridgeLength: 29.4, gableDepth: 24.5, curl: .97, sweep: .54, eagle: 1.23, crest: 1.01, crestWide: .54, sag: .45 },
  });
  if (m.fine) {
    const t = eave + 1;
    for (const x of xs.slice(1, -1)) beam(m, face(x, 0, 1, 0), -Z, Z, t - .26, t + .13, -.16, .16, PAINT.arm, 'fu');
    for (const z of zs.slice(1, -1)) beam(m, face(0, z, 0, 1), -X, X, t - .3, t + .1, -.18, .18, PAINT.beam, 'fu');
  }
  screens(m);
  plaque(m, south, 0, deck + 3.22, .79, 3.11, 1.22, '慶會樓', { ink: '#e4b75d', rim: '#95412e', board: '#302329', thick: .137 });
  if (m.fine) {
    for (const s of [-1, 1]) {
      beam(m, south, s * 1.575 - .063, s * 1.575 + .063, deck + 2.24, deck + 2.63, .71, .782, '#b65639', 'fur');
      pane(m, south, s * 1.575 - .044, s * 1.575 + .044, deck + 2.35, deck + 2.48, .797, PAINT.arm);
    }
  }
  return m.build('gyeonghoeru');
}
