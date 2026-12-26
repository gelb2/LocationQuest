// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#세빛섬)
// 세빛섬(반포한강공원). 한강에 뜬 세 섬: 가빛(남서), 채빛(북동), 솔빛(북서). 섬마다 부체 위에 청록 유리 건물이 선다: 가빛은 어긋난 세 단, 채빛은 격자 아치 지붕, 솔빛은 낮은 한 단.
// 윤곽은 수치지도 B0010000000RDOCFV·RDORUP·RDOCEU. 원점은 조각 -12_5의 (400, -80), x는 동쪽, z는 남쪽.
import { Mason } from '../mason.js';
import { hoop, resample, scaled, solid, strut } from './parts-large.js';

const islands = [
  { h: 14, ring: [[-78, 67.2], [-70.5, 75.9], [-64.9, 76.7], [-53.8, 71.1], [-44.7, 63.1], [-36.3, 56.6], [-21.1, 43.2], [-15.3, 18.3], [-16.6, 7.4], [-28.8, 1.1], [-35.5, .3], [-50.3, 4.9], [-60.8, 16.5], [-69.7, 34.5], [-77.1, 56.6]] },
  { h: 10.7, ring: [[21.3, -41.7], [25.2, -30.3], [37.8, -24.9], [48.9, -26.5], [63.4, -39.9], [67.2, -54.8], [64.1, -61.6], [56, -66], [47.4, -67.6], [38.6, -66], [31.6, -61.8], [26.4, -55.5]] },
  { h: 7.4, ring: [[-72.6, -53.6], [-70.8, -48.5], [-59.6, -43.2], [-48, -46.1], [-39.2, -56.5], [-43.4, -64.5], [-55, -67], [-62.1, -66.3], [-68.8, -62.7]] },
];

const teal = ['#4f8c8a', '#5b9996', '#467f7f'], glass = { rough: .08, metal: .55 }, white = '#dfe7e4';

export function someSevit(lib, place = {}) {
  const m = new Mason(lib, place);
  const hull = m.finish('concrete', '#8f948f', .3, .4), deckTop = m.finish('concrete', '#c9cbc6', .2, .3), roof = m.finish('concrete', '#b9c0bc', .2, .3);
  islands.forEach(({ ring, h }, which) => {
    const n = m.fine ? [30, 26, 18][which] : 7, r = resample(ring, n), c = r.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]), at = (k, y) => scaled(r, c, k, y);
    // 부체와 갑판.
    const low = at(1.02, -.6), edge = at(1.02, 1.4);
    for (let i = 0; i < n; i++) m.poly([low[i], low[(i + 1) % n], edge[(i + 1) % n], edge[i]], hull, [edge[i][0] - c[0], .1, edge[i][2] - c[1]]);
    m.floor(edge.map(p => [p[0], p[2]]), 1.4, deckTop);
    // 유리 한 층: 아래 고리에서 위 고리로 기울어 서고, 세로 살이 촘촘히 선다.
    const tier = (k0, y0, k1, y1, shift = 0) => {
      const move = ring => ring.map(([x, y, z]) => [x + shift, y, z]), a = move(at(k0, y0)), b = move(at(k1, y1));
      hoop(m, a, b, c, teal[0], glass, { tones: teal, up: .1 });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        for (const t of m.fine ? [0, .333, .667] : [0]) {
          const mix = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
          strut(m, mix(a[i], a[j]), mix(b[i], b[j]), m.fine ? .16 : .6, white);
        }
        strut(m, b[i], b[j], .4, white);
      }
      m.floor(b.map(p => [p[0], p[2]]), y1, roof);
    };
    if (which === 0) { // 가빛: 조금씩 어긋나며 좁아지는 세 단.
      tier(.82, 1.4, .9, 6.2); tier(.82, 6.2, .86, 10.6, -3); tier(.58, 10.6, .64, h, 3);
    } else if (which === 1) { // 채빛: 둥근 유리 몸 위를 은색 격자 아치가 덮는다.
      tier(.8, 1.4, .86, 5.4);
      const arch = [[.9, 1.4], [.92, 5.4], [.84, 8.4], [.62, 10.2], [.3, h]].map(([k, y]) => at(k, y));
      for (let j = 2; j < arch.length; j++) hoop(m, arch[j - 1], arch[j], c, '#7fa3a8', glass, { up: j });
      for (let i = 0; i < n; i++) solid(m, [[c[0], h + .2, c[1]], arch.at(-1)[i], arch.at(-1)[(i + 1) % n]], '#8fb0b4', glass, [0, 1, 0]);
      for (let j = 1; j < arch.length; j++) for (let i = 0; i < n; i++) {
        strut(m, arch[j - 1][i], arch[j][i], .34, '#e8ebea');
        if (m.fine) { strut(m, arch[j][i], arch[j][(i + 1) % n], .22, '#e8ebea'); strut(m, arch[j - 1][i], arch[j][(i + 1) % n], .12, '#d5dbda'); }
      }
    } else tier(.78, 1.4, .86, h);
    if (m.fine) {
      const rail = at(.99, 2.5), foot = at(.99, 1.4);
      for (let i = 0; i < n; i++) { strut(m, rail[i], rail[(i + 1) % n], .1, '#c5caca'); strut(m, foot[i], rail[i], .08, '#c5caca'); }
    }
  });
  return m.build('Some Sevit');
}
