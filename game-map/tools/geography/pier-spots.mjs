// 고가 교각의 높이와 자리. 올린 상판 밑의 교각은 상판까지 올리고, 차도나 아래층 상판을 뚫는 교각은 고가를 따라 8m까지 옮긴다.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리. bridge-decks.mjs가 부른다.
import { areaIndex } from '../../src/mapped/area-index.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { deckDepth, sections } from '../../src/mapped/viaducts.js';

const reach = 8, apart = 16, shifts = Array.from({ length: reach * 2 }, (_, i) => (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1));

/** `made`는 손대기 전의 고가 자료, `rise`는 올린 값(고가 번호 → 단면마다 cm), `pierced(x, z, top)`은 아래층 상판을 뚫는 자리.
 * 고친 교각만 `{ 번호: [x, z, 윗면, 방향] }`(cm, 도)로 낸다. */
export function pierSpots(data, made, rise, pierced) {
  const lanes = areaIndex(data.mobility.roads.filter(road => !roadIsFootpath(road)));
  const pavement = areaIndex(data.street.roadSurfaces.filter(item => item.role !== 'sidewalk'));
  const water = areaIndex(data.surface.water), house = areaIndex(data.structures.buildings);
  const lines = made.strips.map((strip, index) => {
    let run = 0;
    const rows = sections(strip).map(({ l, r, y }, at, all) => {
      const mid = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
      if (at) run += Math.hypot(mid[0] - (all[at - 1].l[0] + all[at - 1].r[0]) / 2, mid[1] - (all[at - 1].l[1] + all[at - 1].r[1]) / 2);
      const wide = Math.hypot(r[0] - l[0], r[1] - l[1]) || 1;
      return { mid, y, s: run, across: [(r[0] - l[0]) / wide, (r[1] - l[1]) / wide], lift: (rise?.[index]?.[at] ?? 0) / 100 };
    });
    return { rows, depth: deckDepth[strip.kind] };
  });
  /** 고가의 `s`m 자리의 단면. */
  const at = ({ rows }, s) => {
    let i = 1;
    while (i < rows.length - 1 && rows[i].s < s) i++;
    const a = rows[i - 1], b = rows[i], t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1))), mix = (p, q) => p + (q - p) * t;
    const across = [mix(a.across[0], b.across[0]), mix(a.across[1], b.across[1])], long = Math.hypot(...across) || 1;
    return { mid: [mix(a.mid[0], b.mid[0]), mix(a.mid[1], b.mid[1])], y: mix(a.y, b.y), lift: mix(a.lift, b.lift), across: across.map(v => v / long) };
  };
  const stands = made.piers.map(([x, z]) => [x / 100, z / 100]), out = {}, count = { raised: 0, moved: 0, left: 0 };
  made.piers.forEach(([px, pz, high, turn, width], index) => {
    const p = [px / 100, pz / 100], top = high / 100, wide = width / 100;
    // 이 교각을 얹은 고가: 바닥 높이가 교각 윗면과 같고 가장 가까운 것.
    let own;
    for (const line of lines) for (let i = 1; i < line.rows.length; i++) {
      const a = line.rows[i - 1], b = line.rows[i], dx = b.mid[0] - a.mid[0], dz = b.mid[1] - a.mid[1], long = dx * dx + dz * dz;
      const t = long ? Math.max(0, Math.min(1, ((p[0] - a.mid[0]) * dx + (p[1] - a.mid[1]) * dz) / long)) : 0;
      const away = Math.hypot(p[0] - a.mid[0] - dx * t, p[1] - a.mid[1] - dz * t), fit = Math.abs(a.y + (b.y - a.y) * t - line.depth - top);
      if (fit < 1 && away < 25 && (!own || away + fit < own.score)) own = { line, s: a.s + (b.s - a.s) * t, score: away + fit };
    }
    if (!own) return;
    const here = at(own.line, own.s), side = (p[0] - here.mid[0]) * here.across[0] + (p[1] - here.mid[1]) * here.across[1];
    const feet = wide > 24 ? [-wide * .24, wide * .24] : [0];
    const tried = (s, paved) => {
      const to = at(own.line, s), spot = s === own.s ? p : [to.mid[0] + to.across[0] * side, to.mid[1] + to.across[1] * side];
      const angle = turn + (Math.atan2(to.across[1], to.across[0]) - Math.atan2(here.across[1], here.across[0])) * 180 / Math.PI;
      const way = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)], height = top + (to.y - here.y) + to.lift;
      const bad = feet.some(u => [[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([du, dv], edge) => {
        const q = [spot[0] + way[0] * u + du, spot[1] + way[1] * u + dv];
        if (pierced(q[0], q[1], height)) return true;
        if (water(...q)) return false;
        // 지금 자리는 기둥 가운데가 차도인지로, 옮길 자리는 기둥 둘레까지 본다.
        if (s === own.s && edge) return false;
        return Boolean(lanes(...q) || paved && (pavement(...q) || house(...q)));
      }));
      return { bad, spot, height, angle: ((angle % 180) + 180) % 180 };
    };
    let found = tried(own.s, false);
    if (found.bad) {
      const free = paved => shifts.map(shift => own.s + shift).filter(s => s > 1 && s < own.line.rows.at(-1).s - 1).map(s => tried(s, paved))
        .find(next => !next.bad && !stands.some((q, i) => i !== index && Math.hypot(q[0] - next.spot[0], q[1] - next.spot[1]) < Math.min(apart, Math.hypot(q[0] - p[0], q[1] - p[1]))));
      const next = free(true) ?? free(false);
      if (next) { found = next; count.moved++; } else count.left++;
    }
    if (found.spot === p && Math.abs(found.height - top) < .3) return;
    if (found.height - top >= .3) count.raised++;
    stands[index] = found.spot;
    out[index] = [Math.round(found.spot[0] * 100), Math.round(found.spot[1] * 100), Math.round(found.height * 100), Math.round(found.angle * 10) / 10];
  });
  return { piers: out, count };
}
