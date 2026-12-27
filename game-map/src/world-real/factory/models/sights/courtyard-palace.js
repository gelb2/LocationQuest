// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#부품)
import { flat, post, range } from './timber-palace.js';

const metal = { rough: .62, metal: .65 };

// 바깥 굽에서 입 둘레를 거쳐 속바닥까지 잇는다. 두께가 있는 전과 빈 속이 어느 방향에서도 보인다.
function vessel(m, x, y, z, n, profile, [body, rim, dark], edge) {
  const at = (i, [r, h]) => [x + r * Math.sin(i * 2 * Math.PI / n), y + h, z + r * Math.cos(i * 2 * Math.PI / n)];
  for (let i = 0; i < n; i++) {
    for (let k = 1; k < profile.length; k++) {
      const a = profile[k - 1], b = profile[k];
      const paint = b[1] < a[1] ? dark : a[1] >= edge ? rim : body;
      flat(m, [at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)], paint, metal);
    }
  }
  flat(m, range(n, i => at(i, profile.at(-1))), dark, metal);
}

// 근정전 하월대의 무쇠 드므. 넓은 굽과 둥근 배, 바깥으로 벌어진 전을 드러낸다.
export function ironBasin(m, x, y, z) {
  const profile = m.fine
    ? [[.31, 0], [.27, .12], [.51, .26], [.59, .51], [.62, .68], [.54, .68], [.29, .19]]
    : [[.29, 0], [.62, .68], [.54, .68], [.27, .2]];
  vessel(m, x, y, z, 8, profile, ['#383934', '#68655a', '#2d302d'], .51);
}

// 고궁문화 제13호에 실린 용향로 실측값. 받침은 아래가 팔각이고 위가 둥글다.
export function incenseBurner(m, x, y, z) {
  const stone = m.finish('stone', '#b9b4a8', .34, .35);
  const course = (n, bottom, r, top, t) => {
    const ring = (radius, h) => range(n, i => {
      const angle = (2 * i + 1) * Math.PI / n;
      return [x + radius * Math.cos(angle), y + h, z + radius * Math.sin(angle)];
    });
    const lower = ring(r, bottom), upper = ring(t, top);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      m.poly([lower[i], upper[i], upper[j], lower[j]], stone, [lower[i][0] - x, 0, lower[i][2] - z]);
    }
    m.poly(upper, stone, [0, 1, 0]);
  };
  if (m.fine) {
    course(8, 0, .6, .22, .545);
    course(12, .22, .47, .382, .465);
  } else course(8, 0, .6, .382, .47);
  const base = y + .382, body = '#655845', rim = '#917958';
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3;
    post(m, [x + .218 * Math.sin(a), z + .218 * Math.cos(a)], base, base + .395, .059, body, { sides: m.fine ? 4 : 3, top: .097, finish: metal });
  }
  const profile = m.fine
    ? [[.215, .283], [.377, .415], [.405, .587], [.313, .78], [.354, .84], [.354, .896], [.245, .896], [.19, .39]]
    : [[.214, .275], [.39, .58], [.354, .896], [.245, .896], [.19, .39]];
  vessel(m, x, base, z, 8, profile, [body, rim, '#39382e'], .78);
  // 양쪽 손잡이가 입보다 높이 솟고, 중앙은 뚫려 있다.
  for (const s of [-1, 1]) {
    const p = (u, h, w) => [x + s * u, base + h, z + w];
    for (const d of [-1, 1]) {
      const a = p(.35, .586, d * .146), b = p(.426, .698, d * .146);
      const c = p(.452, 1.113, d * .146), e = p(.361, .69, d * .146);
      flat(m, [a, b, c, e], body, { ...metal, upper: rim });
      if (m.fine) flat(m, [b, p(.426, .698, d * .092), p(.452, 1.113, d * .092), c], body, metal);
    }
    flat(m, [p(.452, 1.075, -.146), p(.452, 1.075, .146), p(.486, 1.135, .146), p(.486, 1.135, -.146)], rim, metal);
  }
}

// 하월대 앞 모서리에 놓인 청동 드므. 몸통 아래에서 전을 돌아 속바닥까지 한 단면을 잇는다.
export function bronzeBasin(m, x, y, z) {
  const body = '#514b3d', rim = '#81725b', dark = '#393931';
  const profile = m.fine ? [
    [.25, 0], [.25, .06], [.21, .09], [.35, .15], [.44, .24], [.49, .37], [.49, .46], [.47, .5],
    [.52, .52], [.52, .56], [.43, .56], [.44, .39], [.41, .27], [.33, .19], [.2, .13],
  ] : [[.24, 0], [.48, .29], [.52, .56], [.43, .56], [.21, .13]];
  const n = m.fine ? 16 : 8;
  vessel(m, x, y, z, n, profile, [body, rim, dark], .5);
  if (!m.fine) return;
  // 두 손잡이 안으로 배경이 보이도록 바깥, 안쪽, 위아래 네 면을 잇는다.
  for (const s of [-1, 1]) {
    const handle = (i, t) => {
      const a = i * Math.PI / 6, r = .13 + .024 * Math.cos(t * Math.PI / 2);
      return [x + s * (.448 + r * Math.sin(a)), y + .4 + .024 * Math.sin(t * Math.PI / 2), z + r * Math.cos(a)];
    };
    for (let i = 0; i < 6; i++) for (let t = 0; t < 4; t++) {
      flat(m, [handle(i, t), handle(i + 1, t), handle(i + 1, t + s), handle(i, t + s)], rim, metal);
    }
  }
}
