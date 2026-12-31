// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 운영 화면에서 더한 장소가 설 자리와 두 장소 사이의 걷는 길. 미리 만든 길(tools/courses/links.mjs)과 같은 칸 판에서 같은 조건으로 찾는다.
import { centerOf } from './mode-address.js';
import { cell, cost, paintGrid } from './course-grid.js';
import { cheapest, mainStreets, nearestWalk, smooth, strayed } from './course-walk.js';

/** 두 장소의 둘레 몇 미터까지 보는지. 앞의 것으로 이어지지 않으면 뒤의 것으로 다시 찾는다. */
const margins = [300, 900, 1800];
/** 한 구간에서 길 밖과 차도는 각각 여기까지다. */
const stray = 20;
/** 한 번에 칠하는 칸. 이보다 넓으면 기기의 메모리를 수백 MB 쓴다. */
const most = 4_000_000;
/** 곧은 부분에도 이만큼마다, 그리고 두 장소에서 이만큼 안에 점을 둔다. 서버는 지도 없이 점의 간격만 보고 길을 가린다(src/shared/seoul-tours/walk.mjs). */
const gap = 100, touch = 8;
// 투영을 되짚을 때 처음 놓는 자리. 서울 가운데 언저리다.
const anchor = [127, 37.55];

const between = ([ax, az], [bx, bz]) => Math.hypot(bx - ax, bz - az);
const lengthOf = line => line.slice(1).reduce((sum, here, i) => sum + between(line[i], here), 0);

/** 두 장소 사이의 점들. 두 장소의 자리는 빼고 준다. */
export function dotted(whole) {
  const end = whole.length - 2;
  return whole.slice(1).flatMap((to, index) => {
    const from = whole[index], length = between(from, to), parts = Math.ceil(length / gap), cuts = Array.from({ length: Math.max(0, parts - 1) }, (_, part) => (part + 1) * length / parts);
    if (length > touch && index === 0) cuts.push(touch);
    if (length > touch && index === end) cuts.push(length - touch);
    const points = cuts.sort((a, b) => a - b).map(at => from.map((value, axis) => value + (to[axis] - value) * at / length));
    return index === end ? points : [...points, to];
  });
}

/** 칠하는 데 쓰는 것만 남긴다. 조각 하나의 나무와 높이까지 들고 있지 않는다. */
export const walkScene = ({ surface: { water }, structures: { buildings }, street: { roadSurfaces, crosswalks, footbridges }, mobility: { roads } }) => ({
  surface: { water }, structures: { buildings: buildings.map(({ ring, holes }) => ({ ring, holes })) }, street: { roadSurfaces, crosswalks, footbridges }, mobility: { roads },
});

/** 칸의 눈금이 만들 때와 달라 자리가 막힌 옆 칸에 들면 걸을 수 있는 가장 가까운 칸으로 옮긴다. */
function onFoot(grid, [x, z]) {
  let best = [x, z], gap = Infinity;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const spot = [x + dx * cell, z + dz * cell], value = grid.at(...spot), away = Math.hypot(dx, dz);
    if (value > 0 && value <= cost.surface && away < gap) [best, gap] = [spot, away];
  }
  return best;
}

/** `frame` 은 조각의 틀, `sceneOf(id)` 는 조각 하나의 장면을 주는 약속이다. 자리는 모두 [위도, 경도]다. */
export function courseLegs(frame, sceneOf) {
  const [ax, az] = frame.point(...anchor), place = ([lat, lon]) => frame.point(lon, lat);
  const degrees = ([x, z]) => centerOf(anchor, [x - ax, z - az]).map(value => +value.toFixed(6));

  async function gridAround(points, margin) {
    const down = value => Math.floor((value - margin) / cell) * cell, up = value => Math.ceil((value + margin) / cell) * cell;
    const xs = points.map(([x]) => x), zs = points.map(([, z]) => z), box = [down(Math.min(...xs)), down(Math.min(...zs)), up(Math.max(...xs)), up(Math.max(...zs))];
    const wide = box[2] - box[0], deep = box[3] - box[1];
    if (wide * deep / cell ** 2 > most) return;
    const over = id => { const [x, z] = frame.middle(id); return x + frame.half > box[0] && x - frame.half < box[2] && z + frame.half > box[1] && z - frame.half < box[3]; };
    const ids = frame.around((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, Math.hypot(wide, deep) / 2).map(({ id }) => id).filter(over);
    return paintGrid(await Promise.all(ids.map(async id => ({ middle: frame.middle(id), scene: await sceneOf(id) }))), box);
  }

  return {
    /** 더한 장소가 설 자리. 둘레 200m에 이어진 길이 없으면 `none` 이다. */
    async stand(at) {
      const spot = place(at), grid = await gridAround([spot], margins[0]), found = nearestWalk(grid, spot, mainStreets(grid));
      return found ? { at: degrees(found.point) } : { reason: 'none' };
    },
    /** 두 자리 사이의 걷는 길. 찾지 못하면 까닭만 준다. `far` 너무 멀다, `cut` 이어지지 않는다, `rough` 길 밖이나 차도를 20m 넘게 지난다. */
    async leg(from, to) {
      const ends = [place(from), place(to)];
      let reason = 'far';
      for (const margin of margins) {
        const grid = await gridAround(ends, margin);
        if (!grid) break;
        const cells = cheapest(grid, ...ends.map(end => onFoot(grid, end)));
        if (!cells) { reason = 'cut'; continue; }
        const line = smooth(grid, cells), near = (point, end) => between(point, end) < cell;
        const inner = line.slice(near(line[0], ends[0]) ? 1 : 0, near(line.at(-1), ends[1]) ? -1 : undefined), whole = [ends[0], ...inner, ends[1]];
        const { off, road } = strayed(grid, whole);
        if (off > stray || road > stray) { reason = 'rough'; continue; }
        return { path: dotted(whole).map(degrees), metres: Math.round(lengthOf(whole) / 10) * 10 };
      }
      return { reason };
    },
  };
}
