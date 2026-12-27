// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
// 전투나 탐색에서 돌아온 메뉴가 내려다볼 자리를 고른다. 이미 선 조각의 건물과 물만 읽고 새로 받지 않는다.
import { Vector3 } from 'three';
import { sceneTiles } from '../flyover.js';

/** 겨눈 땅을 620m 밖에서 58도로 내려다보며 40초에 140m를 지난다. 조각 가운데를 겨누면 평지에서는 화면이 그 조각 밖으로 나가지 않는다. */
export const quarters = [14, 104, 194, 284].map(yaw => Object.freeze({ yaw, pitch: 58, reach: 620, ahead: 140, right: 0, turn: 5 }));
/** 차례로 볼 구도의 수. 고른 자리가 `least` 보다 적으면 같은 자리를 다른 쪽에서 더 본다. */
const most = 8, least = 4;
/** 훑는 동안 늘 지켜야 하는 몫. 화면에서 지붕이 덮는 몫의 하한과, 가운데 네모(가로세로 절반)에서의 하한이다. 용산공원 한가운데는 1%, 한강대교 둘레는 3%, 광주 시내는 20~29%, 을지로는 44%다. */
const roofed = .19, roofedMiddle = .17;
/** 화면에서 물이 덮는 몫의 상한. 58도로 내려다본 저녁 강물은 하늘을 12%만 비춰 짙은 남색 판이 된다(water-shader.js 의 `duskSurface`). */
const watered = .06;
/** 화면을 가로 넷, 세로 셋으로 나눈 칸에서 지붕이 8%보다 적은 칸의 상한. 한쪽 구석의 공원 하나까지다. */
const bareCells = 1, bareBelow = .08;
/** 땅을 이만한 네모(m)로 나눠 지붕인지 물인지 한 번만 묻는다. */
const pitch = 40;
const across = 16, down = 12, moments = [0, .5, 1], inMiddle = across * down / 4;
const open = 0, roof = 1, water = 2, unbuilt = 3;
/** 겨눌 곳의 후보: 조각의 가운데와 거기서 240m 떨어진 둘레 여덟. */
const steps = [-240, 0, 240], around = steps.flatMap(x => steps.map(z => [x, z])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
/** 한 조각에서 살펴볼 전용 모형의 수와, 둘레 조각이 다 섰는지 물어볼 후보의 수. */
const modelsEach = 12, triesEach = 4;
/** 이보다 가까운 두 자리는 같은 동네로 보인다(m). */
const apart = 420;

/** 구도 하나가 훑는 동안 화면에 고르게 놓은 점이 닿는 땅. 겨눈 곳에서 잰 x, z 와 그 점이 든 화면 칸, 가운데 네모 안인지다. 땅은 겨눈 곳과 같은 높이로 본다. */
function printOf(view, scene) {
  const points = [], ray = new Vector3(), { camera } = view, ground = { x: 0, y: 0, z: 0 };
  for (const part of moments) {
    view.pose(scene, part, ground);
    for (let row = 0; row < down; row++) for (let col = 0; col < across; col++) {
      const right = (col + .5) / across * 2 - 1, up = (row + .5) / down * 2 - 1;
      ray.set(right, up, .5).unproject(camera).sub(camera.position);
      const far = -camera.position.y / ray.y;
      points.push(camera.position.x + ray.x * far, camera.position.z + ray.z * far, Math.floor(row / 4) * 4 + Math.floor(col / 4), Number(Math.abs(right) < .5 && Math.abs(up) < .5));
    }
  }
  return points;
}

/** 다 선 조각들의 땅을 네모로 나눠 지붕, 물, 나머지로 적는다. 전투에서 무너진 건물은 지붕으로 치지 않는다. */
function groundPlan(world, ids) {
  const { frame } = world, { size } = frame, middles = ids.map(id => frame.middle(id)), each = Math.round(size / pitch);
  const west = Math.min(...middles.map(([x]) => x)) - size / 2, north = Math.min(...middles.map(([, z]) => z)) - size / 2;
  const wide = Math.round((Math.max(...middles.map(([x]) => x)) + size / 2 - west) / pitch), tall = Math.round((Math.max(...middles.map(([, z]) => z)) + size / 2 - north) / pitch);
  const cells = new Uint8Array(wide * tall).fill(unbuilt);
  for (const [mx, mz] of middles) {
    const c0 = Math.round((mx - size / 2 - west) / pitch), r0 = Math.round((mz - size / 2 - north) / pitch);
    for (let r = r0; r < r0 + each; r++) for (let c = c0; c < c0 + each; c++) {
      const x = west + (c + .5) * pitch, z = north + (r + .5) * pitch;
      cells[r * wide + c] = world.topAt(x, z) > -Infinity ? roof : world.wet(x, z) ? water : open;
    }
  }
  return (x, z) => {
    const c = Math.floor((x - west) / pitch), r = Math.floor((z - north) / pitch);
    return c < 0 || r < 0 || c >= wide || r >= tall ? unbuilt : cells[r * wide + c];
  };
}

/** (`x`, `z`)를 겨눴을 때 화면에서 지붕이 덮는 몫. 건물이 모인 자리가 아니면 0 이다. `cells` 는 화면 칸 열둘을 셀 배열이다. */
function builtShare(kindAt, print, x, z, cells) {
  const each = across * down;
  let all = 0;
  cells.fill(0);
  for (let moment = 0; moment < moments.length; moment++) {
    let roofs = 0, middle = 0, wet = 0;
    for (let i = moment * each * 4, end = i + each * 4; i < end; i += 4) {
      const kind = kindAt(x + print[i], z + print[i + 1]);
      if (kind === unbuilt) return 0;
      if (kind === water) wet++;
      if (kind !== roof) continue;
      roofs++;
      middle += print[i + 3];
      cells[print[i + 2]]++;
    }
    if (roofs < roofed * each || middle < roofedMiddle * inMiddle || wet > watered * each) return 0;
    all += roofs;
  }
  let bare = 0;
  for (const count of cells) if (count < bareBelow * each * moments.length / cells.length) bare++;
  return bare <= bareCells ? all / each / moments.length : 0;
}

/** 돌아온 메뉴가 차례로 볼 자리와 구도, 훑는 동안 화면에 드는 조각. `view` 는 메뉴 뒤에서 볼 카메라(flyover.js 의 overheadCamera), `from` 은 전투를 끝낸 자리다.
 * 전용 모형이 있는 조각이 먼저이고, 그 안에서는 `from` 에서 가까운 차례다. 건물이 모인 자리가 없으면 비어 있다. */
export function hoverViews(world, view, from) {
  const ids = world.openTiles().filter(world.standsWhole);
  if (!ids.length) return [];
  const kindAt = groundPlan(world, ids), prints = quarters.map(scene => printOf(view, scene)), counts = new Uint8Array(12), views = [];
  const spotted = (x, z, which) => {
    const spot = { x, y: world.ground(x, z), z }, scene = quarters[which];
    return { ...spot, scene, ids: [...sceneTiles(view, world.frame, part => view.pose(scene, part, spot))] };
  };
  const whole = found => found.ids.every(world.standsWhole);
  /** 겨눌 만한 자리마다 방향별 지붕의 몫. 지붕이 많은 자리부터다. */
  const choices = points => points.map(([x, z]) => { const shares = prints.map(print => builtShare(kindAt, print, x, z, counts)); return { x, z, shares, best: Math.max(...shares) }; })
    .filter(({ best }) => best > 0).sort((a, b) => b.best - a.best);
  const tiles = ids.map(id => {
    const [mx, mz] = world.frame.middle(id), models = choices(world.ownModels(id).filter(([x, z]) => world.topAt(x, z) > -Infinity).slice(0, modelsEach));
    return { away: Math.hypot(mx - from.x, mz - from.z), model: models.length > 0, spots: [...models, ...choices(around.map(([x, z]) => [mx + x, mz + z]))] };
  }).filter(({ spots }) => spots.length).sort((a, b) => b.model - a.model || a.away - b.away);
  for (const { spots } of tiles) {
    if (views.length === most) break;
    let tries = 0;
    for (const { x, z, shares } of spots) {
      if (views.some(seen => Math.hypot(seen.x - x, seen.z - z) < apart)) continue;
      if (tries++ === triesEach) break;
      // 구도마다 90도씩 돌려 본다. 그 방향이 비었으면 다음 방향이다.
      const turn = quarters.findIndex((_, i) => shares[(views.length + i) % quarters.length] > 0), which = (views.length + turn) % quarters.length, found = spotted(x, z, which);
      if (!whole(found)) continue;
      views.push({ ...found, which, shares });
      break;
    }
  }
  // 반대쪽이 먼저고, 그래도 모자라면 옆이다.
  const first = views.slice();
  for (const turn of [2, 1, 3]) for (const { x, z, which, shares } of first) {
    if (views.length >= least) return views;
    const other = (which + turn) % quarters.length, found = shares[other] > 0 && spotted(x, z, other);
    if (found && whole(found)) views.push(found);
  }
  return views;
}
