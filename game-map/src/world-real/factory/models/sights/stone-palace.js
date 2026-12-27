// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#부품)
// 답도의 낮은 돋을새김. 기단마다 다른 물매와 너비를 그대로 따른다.
import { flat } from './timber-palace.js';
import { figure } from './roof-palace.js';

// 『고궁문화』 제11호 77~80쪽. 서수의 옆모습과 점마다 달라지는 폭이다.
// 남쪽은 기록에 적힌 순서에서 안과 말의 자리가 바뀌어 현존하는 차례를 따른다.
const carvings = {
  haetae: [[-.24, 0, .8], [.36, 0, .44], [.19, .14, .55], [.36, .22, .7], [.33, .35, .67], [.13, .41, .79], [.01, .55, 0], [-.08, .34, .87], [-.27, .21, 1]],
  an: [[-.25, 0, .83], [.34, 0, .61], [.17, .16, .52], [.4, .28, .52], [.3, .39, .73], [.12, .49, .61], [.01, .55, 0], [-.07, .32, .73], [-.265, .25, 1]],
  horse: [[-.245, 0, .8], [.24, 0, .57], [.125, .28, .61], [.2, .414, .52], [.38, .39, .37], [.39, .475, 0], [.177, .621, .62], [.098, .73, 0], [.01, .52, .58], [-.12, .29, .96], [-.27, .245, .97]],
  bird: [[-.18, 0, .56], [.215, 0, .4], [.25, .22, .72], [.15, .466, .46], [.387, .523, 0], [.178, .603, .54], [.041, .707, 0], [.009, .52, .42], [.058, .295, .66], [-.17, .343, .9], [-.46, .483, 0]],
  rabbit: [[-.285, 0, .98], [.26, 0, .52], [.13, .124, .62], [.304, .236, 0], [.172, .36, .64], [.023, .555, .47], [.046, .355, .6], [-.058, .24, .76], [-.212, .278, .94], [-.308, .16, .95]],
  dragon: [[-.295, 0, .82], [.326, 0, .4], [.112, .2, .67], [.38, .295, .5], [.386, .407, .47], [.157, .39, .57], [.044, .56, .6], [-.159, .641, 0], [-.074, .39, .62], [-.235, .244, .88], [-.4, .329, 0]],
  camel: [[-.26, 0, .89], [.235, 0, .61], [.119, .278, .5], [.342, .32, .45], [.363, .418, 0], [.125, .552, .61], [.017, .405, .45], [.014, .212, .67], [-.185, .365, .9], [-.3, .176, 1]],
  serpent: [[-.253, 0, .88], [.267, 0, .58], [.284, .11, .63], [.07, .29, .55], [.351, .364, .41], [.206, .491, .7], [.048, .48, .56], [-.21, .283, .67], [-.02, .172, .84], [-.341, .163, 0]],
  rooster: [[-.18, 0, .74], [.209, 0, .37], [.231, .22, .73], [.18, .367, .5], [.372, .405, 0], [.158, .497, .49], [.06, .604, 0], [.027, .383, .53], [-.079, .256, .8], [-.285, .443, 0], [-.394, .245, .65]],
  tiger: [[-.312, 0, .86], [.372, 0, .48], [.18, .143, .68], [.36, .22, .62], [.266, .345, .86], [.077, .434, .82], [.018, .289, .78], [-.219, .261, .91], [-.419, .355, 0]],
  monkey: [[-.221, 0, .87], [.287, 0, .5], [.122, .146, .67], [.245, .299, .53], [.174, .328, .6], [.145, .49, .66], [-.009, .544, .46], [-.106, .429, .61], [-.143, .236, .92], [-.296, .19, .87]],
  wolf: [[-.31, 0, .77], [.32, 0, .54], [.143, .156, .66], [.39, .286, 0], [.21, .376, .68], [.079, .538, .42], [.021, .292, .74], [-.28, .209, .92], [-.452, .058, 0]],
  rat: [[-.365, 0, 0], [.25, 0, .6], [.372, .063, 0], [.174, .19, .77], [.034, .307, .62], [.002, .208, .71], [-.178, .216, .89], [-.251, .136, .89]],
  turtle: [[-.31, 0, .39], [.24, 0, .64], [.218, .089, .88], [.373, .146, .37], [.323, .229, .41], [.207, .18, .58], [.038, .342, .74], [-.137, .294, .91], [-.276, .151, .78]],
};
const family = [[-.15, 0, .67], [.246, 0, 0], [.151, .173, .65], [.347, .29, .46], [.145, .42, .82], [-.02, .52, 0], [-.26, .212, .9]];

/** 남쪽 계단 양옆의 네 줄, 다른 계단의 두 줄, 네 귀의 서수 무리. */
export function guardian(m, x, z, y, dx, dz, animal) {
  if (!m.fine) return;
  const tint = '#b6afa2', stone = m.finish('stone', tint, .32, .42);
  const box = a => [x - a, x + a, z - a, z + a];
  m.block(box(.24), y, box(.19), y + .84, stone, 'fblrt');
  if (animal) {
    figure(m, [x, y + .83, z], [dx, dz], carvings[animal], 1, .39, tint);
    return;
  }
  // 두 마리는 조금씩 바깥으로 고개를 튼다. 남쪽 네 귀에서는 그 앞에 작은 해치가 앉는다.
  for (const s of [-1, 1]) {
    figure(m, [x + dz * s * .128, y + .83, z - dx * s * .128], [dx + dz * s * .35, dz - dx * s * .35], family, .91, .302, tint);
  }
  if (dz > 0) figure(m, [x + dx * .157, y + .837, z + dz * .157], [dx, dz], family, .49, .174, tint);
}

// 계단의 경사를 따르는 네모난 난간대. 양 끝은 석주에 물린다.
export function inclinedRail(m, x, lower, foot, upper, end) {
  if (!m.fine) return;
  const ring = (y, z) => [[-.092, 0], [0, -.092], [.092, 0], [0, .092]].map(([r, h]) => [x + r, y + .65 + h, z]);
  const a = ring(lower, foot), b = ring(upper, end), stone = m.finish('stone', '#c4beb1', .25, .35);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.poly([a[i], a[j], b[j], b[i]], stone, [a[i][0] + a[j][0] - 2 * x, a[i][1] + a[j][1] - 2 * lower - 1.3, 0]);
  }
}

export function relief(m, f, u, width, top, bottom, run, kind) {
  if (!m.fine) return;
  const slope = Math.hypot(run + .25, top - bottom);
  const at = (x, v, d) => m.on(f, u + x * width, top + (bottom - top) * v + d * (run + .25) / slope,
    v * (run + .25) + d * (top - bottom) / slope);
  const strip = (path, thick, lift) => {
    for (let i = 1; i < path.length; i++) {
      const [x, a] = path[i - 1], [w, b] = path[i];
      const dx = (w - x) * width, dy = (b - a) * slope, k = thick * .5 / Math.hypot(dx, dy);
      const p = k * dy / width, q = k * dx / slope;
      const edge = (s, d) => [at(x + p * s, a - q * s, d), at(w + p * s, b - q * s, d)];
      // 낮은 돋을새김은 가운데를 솟게 하고 두 빗면을 답도 안쪽까지 내린다.
      const [ridgeA, ridgeB] = edge(0, lift), [l, v] = edge(-1, -.003), [r, t] = edge(1, -.003);
      flat(m, [ridgeA, ridgeB, v, l], '#dad3c2', { upper: '#988f81' });
      flat(m, [ridgeB, ridgeA, r, t], '#dad3c2', { upper: '#aca492' });
    }
  };
  // 답도 한가운데는 건물에 따라 서로 마주 보는 봉황 또는 용을 새긴다.
  if (kind === 'twin') {
    // 중화전. 여의주를 향해 머리를 든 두 용의 몸통과 굽은 꼬리를 각각 새긴다.
    strip([[0, .14], [.037, .163], [0, .201], [-.037, .163], [0, .14]], .054, .047);
    for (const side of [-1, 1]) {
      const curl = (path, w, h) => strip(path.map(([x, z]) => [side * x, z]), w, h);
      curl([[.062, .23], [.136, .213], [.248, .22], [.337, .29], [.343, .398],
        [.268, .462], [.138, .493], [.094, .558], [.154, .631], [.299, .651], [.363, .716], [.312, .809], [.19, .832]], .142, .054);
      curl([[.07, .258], [.15, .285], [.212, .252]], .054, .039);
      curl([[.182, .184], [.251, .111], [.353, .163]], .052, .033);
      curl([[.208, .814], [.138, .745], [.17, .714], [.207, .74]], .072, .042);
      for (const [x, z] of [[.301, .405], [.29, .65]]) {
        curl([[x, z], [x - .101, z - .046], [x - .16, z - .013]], .062, .035);
        for (const t of [-1, 0, 1]) curl([[x - .16, z - .013], [x - .201 + t * .03, z + t * .048]], .032, .024);
      }
    }
    return;
  }
  if (kind === 'dragon') {
    // 집옥재. 몸통이 판석 가운데를 가로지르고 꼬리가 아래로 말린다.
    strip([[.02, .24], [-.1, .2], [-.22, .25], [-.24, .34], [-.15, .39], [0, .41],
      [.17, .385], [.26, .43], [.24, .52], [.1, .58], [0, .59], [-.19, .6],
      [-.245, .695], [-.16, .761], [0, .773], [.16, .71]], .151, .061);
    strip([[.11, .735], [.26, .686], [.35, .734], [.31, .81], [.2, .856]], .073, .034);
    for (const s of [-1, 1]) {
      strip([[-.04, .22], [-.007, .204 + s * .046], [.092, .246 + s * .024], [.109, .251]], .106, .054);
      strip([[-.075, .213], [-.15, .14 + s * .034], [-.255, .153 + s * .035]], .047, .031);
      const t = s < 0 ? .595 : .385;
      strip([[s * .12, t], [s * .244, t - .056], [s * .33, t - .061]], .083, .041);
      for (const v of [-1, 0, 1]) strip([[s * .327, t - .06], [s * (.355 - .034 * v), t - .105], [s * (.386 - .047 * v), t - .12]], .03, .025);
    }
    for (const [x, t, d] of [[-.23, .3, -1], [.235, .46, 1], [-.23, .67, -1]]) {
      for (let i = -2; i <= 2; i++) strip([[x, t + i * .022], [x + .093 * d, t + i * .034]], .046, .032);
    }
    return;
  }
  if (kind === 'lobed') {
    for (const s of [-1, 1]) {
      const path = [[0, .074], [.085, .133], [.25, .13], [.33, .17], [.41, .26], [.41, .43], [.463, .5], [.41, .57], [.41, .74], [.33, .83], [.25, .87], [.085, .867], [0, .926]];
      strip(path.map(([x, t]) => [s * x, t]), .046, .028);
    }
  } else strip([[-.45, .08], [.45, .08], [.45, .92], [-.45, .92], [-.45, .08]], .047, .021);
  for (const s of [-1, 1]) {
    const mark = (path, w, lift = .034) => strip(path.map(([x, t]) => [s * x, t]), w, lift);
    mark([[.025, .30], [.105, .24], [.135, .29], [.09, .37], [.17, .49], [.21, .61]], .077, .043);
    mark([[.16, .48], [.27, .39], [.38, .22]], .073);
    mark([[.13, .43], [.23, .32], [.26, .19]], .044);
    mark([[.19, .52], [.32, .46], [.37, .39]], .047);
    for (const t of [-1, 0, 1]) mark([[.205, .59], [.24 + t * .054, .71], [.19 + t * .12, .83]], .038);
    mark([[.085, .27], [.123, .18], [.18, .15]], .029, .025);
  }
}

// 돌짐승의 코에서 꼬리까지 타원형 단면을 잇는다. 소맷돌에 엎드리면 높이에 물매를 반영한다.
export function stoneRings(m, f, u, top, drop, stone, rows) {
  const rings = rows.map(([d, h, w, b]) => Array.from({ length: 10 }, (_, j) => {
    const angle = (j - 2.5) * Math.PI / 5;
    return [u + w * Math.sin(angle), top - d * drop + h + b * Math.cos(angle), d];
  }));
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < 10; j++) {
    const k = (j + 1) % 10, a = rings[i - 1], b = rings[i], v = (j - 2) * Math.PI / 5;
    m.sheet(f, [a[j], a[k], b[k], b[j]], stone, [Math.sin(v), Math.cos(v), 0]);
  }
  m.sheet(f, rings.at(-1), stone);
  m.sheet(f, rings[0], stone, [0, 0, -1]);
}

// 앞발을 뻗고 엎드린 소맷돌의 해태. 몸통과 다리는 경사에 붙이고 얼굴은 수평으로 내민다.
export function haetae(m, f, u, top, bottom, length, mane) {
  if (!m.fine) return;
  const stone = m.finish('stone', '#b2ab9d', .32, .42);
  const drop = (top - bottom) / length, start = length - .59;
  const at = (a, h, d) => m.on(f, u + a, top - d * drop + h, d);
  const body = (axis, rows) => stoneRings(m, f, u + axis, top, drop, stone, rows);
  const head = length - .24;
  body(0, [[length * .07, .01, .09, .09], [start * .49, .027, .19, .15], [start * .75, .019, .215, .179],
    [start, .069, .237, .244], [head - .15, .158, .254, .258], [head - .015, .238, .246, .248],
    [head + .105, .245 + .12 * drop, .184, .156], [head + .16, .232 + .175 * drop, .134, .095]]);
  // 눈썹 아래 양쪽 눈과 콧방울, 입과 턱 밑을 빛과 그늘로 가른다.
  const cheek = (x, h, d) => at(x, .24 + h + drop * d, head + d);
  const line = (x, y, z, dx, dy, dz, r, tone) => flat(m, [cheek(x - r, y, z), cheek(x + r, y, z), cheek(dx + r, dy, dz), cheek(dx - r, dy, dz)], tone);
  for (const s of [-1, 1]) {
    body(s * .136, [[start, .016, .08, .1], [head, .02, .102, .12], [length + .014, .044, .086, .083], [length + .055, .04, .071, .058]]);
    const relief = (x, y, z, a, b, depth, color, light) => {
      const ring = Array.from({ length: 7 }, (_, i) => {
        const v = i * 2 * Math.PI / 7;
        return cheek(s * (x + a * Math.cos(v)), y + b * Math.sin(v), z - .5 * a * Math.cos(v));
      });
      for (let i = 0; i < ring.length; i++) flat(m, [ring[i], ring[(i + 1) % ring.length], cheek(x * s, y, z + depth)], color, { upper: light });
    };
    relief(.139, .073, .091, .058, .049, .046, '#786f62', '#cec6b7');
    relief(.055, .019, .157, .057, .039, .025, '#948a7a', '#aca393');
    line(s * .135, -.071, .135, s * .096, -.13, .114, .028, '#a79c8a');
    for (const t of [-1, 1]) line(s * .136 + t * .026, -.216 - .28 * drop, .281, s * .136 + t * .026, -.154 - .27 * drop, .255, .006, '#807869');
  }
  line(0, -.047, .157, 0, -.073, .145, .112, '#665e54');
  // 가운데 뿔과 갈기를 한 덩어리로 붙인다.
  const horn = (a, h, d, r, b) => {
    const ring = Array.from({ length: 6 }, (_, i) => at(a + r * Math.sin(i * Math.PI / 3), h, d + r * Math.cos(i * Math.PI / 3)));
    for (let i = 0; i < 6; i++) flat(m, [ring[i], ring[(i + 1) % 6], at(a, h + b, d - r * 1.68)], '#b0a592', { upper: '#c5bead' });
  };
  horn(0, .404, head - .08, .085, mane ? .21 : .245);
  const count = Math.max(3, Math.round(start / .165));
  for (let i = 0; i < count; i++) {
    const d = start * (.34 + i * .64 / count);
    horn(0, .116 + .12 * (d / start) ** 2, d, .076, mane ? .148 : .109);
  }
}

/** 둥근 주춧돌. 밑단은 기단에 물리고 윗면은 기둥 밑까지 닫는다. */
export function roundBaseStone(m, x, y, z, low, high, stone) {
  const top = [];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, b = a + Math.PI / 4;
    const rim = (t, r, h) => [x + r * Math.cos(t), y + h, z + r * Math.sin(t)];
    top.push(rim(a, high, .2));
    m.poly([rim(a, low, -.02), rim(b, low, -.02), rim(b, high, .2), top[i]], stone, [Math.cos(a + Math.PI / 8), .25, Math.sin(a + Math.PI / 8)]);
  }
  m.poly(top, stone, [0, 1, 0]);
}

/** 함실아궁이. 구멍은 실측한 너비와 높이, 이맛돌과 굇돌은 기단 갑석 아래 남은 높이에 맞춘다. */
export function fireboxWall(m, f, left, right, bottom, top, body, stone, [width, height, centres]) {
  const rectangle = (a, b, lo, hi) => [[a, lo], [b, lo], [b, hi], [a, hi]];
  const holes = centres.map((u, i) => {
    const a = u - width / 2, b = u + width / 2, hi = top - .077, lo = hi - (height[i] ?? height);
    const edge = .099, box = rectangle(a, b, lo, hi);
    m.leaf(f, box.map(([x, y]) => [x, y, -.17]), '#171513');
    // 두 단의 이맛돌. 사이 줄눈은 안으로 들인다.
    m.slab(f, a - edge, b + edge, hi, hi + .037, 0, .042, stone, 'flru');
    m.slab(f, a - edge, b + edge, hi + .044, top, 0, .058, stone, 'flru');
    for (const x of [a - edge, b]) m.slab(f, x, x + edge, lo, hi, 0, .04, stone, 'flr');
    m.slab(f, a - edge, b + edge, lo - .055, lo, 0, .052, stone, 'flrtu');
    return box;
  });
  m.plate(f, rectangle(left, right, bottom, top), holes, 0, body, { depth: .17 });
}

// 월대 가운데 계단 양쪽의 소맷돌은 갑석에서 시작하고 앞머리가 아래로 둥글게 휜다.
export function roundedCheek(m, f, a, b, y, low, run) {
  const stone = m.finish('stone', '#c4beb2', .25, .4);
  const arc = t => [y + .052 - (y - low) * .562 * t * t, run * .776 * t - .09];
  const base = low - .25;
  for (let i = 0; i < 12; i++) {
    const [h, z] = arc(i / 12), [k, d] = arc((i + 1) / 12);
    m.sheet(f, [[a, h, z], [b, h, z], [b, k, d], [a, k, d]], stone, [0, d - z, h - k]);
    for (const u of [a, b]) {
      m.sheet(f, [[u, base, z], [u, base, d], [u, k, d], [u, h, z]], stone, [u === a ? -1 : 1, 0, 0]);
    }
  }
  for (const t of [0, 1]) {
    const [h, d] = arc(t);
    m.sheet(f, [[a, base, d], [b, base, d], [b, h, d], [a, h, d]], stone, [0, 0, t ? 1 : -1]);
  }
}
