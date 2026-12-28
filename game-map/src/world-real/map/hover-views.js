// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
// 전투나 탐색에서 돌아온 메뉴가 내려다볼 자리를 고른다. 이미 선 조각의 건물과 물만 읽고 새로 받지 않는다.
import { Vector3 } from 'three';
import { sceneTiles, standing } from '../flyover.js';

/** 겨눈 땅을 58도로 내려다보며 40초에 화면 너비의 4분의 1쯤을 지난다. 620m 밖에서 조각 가운데를 겨누면 평지에서는 화면이 그 조각 밖으로 나가지 않는다. */
const yaws = [14, 104, 194, 284], slant = 58;
const sliding = reach => yaws.map(yaw => Object.freeze({ yaw, pitch: slant, reach, ahead: 140 * reach / 620, right: 0, turn: 5 }));
/** 한 자리를 겨눈 채 도는 구도. 화면 가장자리가 미끄러지는 구도와 같은 빠르기로 움직이는 각도다. */
const circling = (reach, turn = 28) => yaws.map((yaw, i) => Object.freeze({ yaw, pitch: slant, reach, ahead: 0, right: 0, turn: i < 2 ? turn : -turn }));
export const quarters = sliding(620);

/** 겨눌 곳의 후보. 조각 가운데와, 거기서 `step` 씩 `most` 까지 떨어진 자리다(m). */
function spread(step, most) {
  const steps = [];
  for (let at = -most; at <= most; at += step) steps.push(at);
  return steps.flatMap(x => steps.map(z => [x, z])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
}
const close = spread(120, 360);
/** 볼 거리. 앞의 거리에서 구도가 모자랄 때만 다음 거리로 다가간다. 가까울수록 화면에 드는 땅이 좁아, 휴대폰처럼 두세 조각만 선 자리에서도 강과 풀밭을 비켜 볼 수 있다.
 * 380m 에서도 화면의 땅은 모두 눈에서 224m(detailReach) 밖이라 첫 화면의 여섯 구도와 같은 거리 단계로 그린다. 더 다가가면 전차가 지나지 않은 거리에 간판과 자동차, 경계석이 없는 것이 보인다.
 * `pitch` 는 땅을 나눠 지붕인지 물인지 한 번만 묻는 네모(m), `apart` 는 이보다 가까우면 같은 동네로 보이는 거리(m)다. */
const looks = [
  { scenes: quarters, spread: spread(240, 240), pitch: 40, apart: 420 },
  { scenes: sliding(460), spread: close, pitch: 20, apart: 310 },
  { scenes: sliding(380), spread: close, pitch: 20, apart: 260 },
];

/** 차례로 볼 구도의 수. 고른 자리가 `least` 보다 적으면 같은 자리를 다른 쪽에서 더 본다. */
const most = 8, least = 4;
/** 한 자리를 다른 쪽에서 볼 때 지붕이 앞 구도의 이만큼은 덮어야 한다. */
const emptier = .9;
/** 훑는 동안 늘 지켜야 하는 몫. `roof` 는 화면에서 지붕이 덮는 몫의 하한, `middle` 은 가운데 네모(가로세로 절반)에서의 하한이다. 용산공원 한가운데는 1%, 한강대교 둘레는 3%, 광주 시내는 20~29%, 을지로는 44%다.
 * `water` 는 화면에서 물이 덮는 몫의 상한이다. 58도로 내려다본 저녁 강물은 하늘을 12%만 비춰 짙은 남색 판이 된다(water-shader.js 의 `duskSurface`).
 * `bare` 는 화면을 가로 넷, 세로 셋으로 나눈 칸에서 지붕이 8%보다 적은 칸의 상한이다. 한쪽 구석의 공원 하나까지다. */
const crowded = { roof: .19, middle: .17, water: .06, bare: 1 }, bareBelow = .08;
/** 화면에서 셀 점의 가로와 세로 수, 훑는 동안 셀 때. */
const coarse = { across: 16, down: 12, moments: [0, .5, 1] }, fine = { across: 32, down: 24, moments: [0, .25, .5, .75, 1] };
/** 어느 거리에서도 구도가 둘이 안 될 때 한 자리씩 도는 구도. `apart` 만큼 떨어진 자리를 `least` 곳까지 보고, 모자라면 다음 거리로 다가간다.
 * 휴대폰으로 투입하자마자 돌아오면 조각이 하나만 서 있다. 그 조각에 강과 아파트 몇 동만 있거나(한강대교, 여의도) 집이 드문 들이면 200m 까지 다가간다. 가까이에서는 건물 한 동이 화면의 큰 몫이라 땅과 화면을 더 잘게 센다. */
const nearby = { roof: .175, middle: .12, water: .06, bare: 6 };
const rounds = [
  { scenes: circling(380), spread: close, pitch: 20, apart: 260, limits: { roof: .16, middle: .14, water: .06, bare: 3 } },
  { scenes: circling(240), spread: spread(30, 420), pitch: 10, apart: 200, limits: nearby, grid: fine },
  { scenes: circling(200, 24), spread: spread(30, 420), pitch: 10, apart: 200, limits: nearby, grid: fine },
];
/** 거기에도 없으면 지붕이 가장 많은 한 자리만 본다. */
const sparse = { scenes: circling(240), spread: spread(60, 390), pitch: 20, limits: { roof: .06, middle: .05, water: .12, bare: 12 } };
const open = 0, roof = 1, water = 2, unbuilt = 3;
/** 한 조각에서 살펴볼 전용 모형의 수와, 둘레 조각이 다 섰는지 물어볼 후보의 수. */
const modelsEach = 12, triesEach = 4;

/** 구도 하나가 훑는 동안 화면에 고르게 놓은 점이 닿는 땅(`points`). 겨눈 곳에서 잰 x, z 와 그 점이 든 화면 칸, 가운데 네모 안인지다. 땅은 겨눈 곳과 같은 높이로 본다.
 * `rim` 은 화면 네 모서리가 땅과 높은 지붕에 닿는 자리다. 여기에 선 조각이 없으면 나머지를 세지 않는다. */
function printOf(view, scene, { across, down, moments }) {
  const points = [], rim = [], ray = new Vector3(), { camera } = view, ground = { x: 0, y: 0, z: 0 };
  for (const part of moments) {
    view.pose(scene, part, ground);
    for (const right of [-1, 1]) for (const up of [-1, 1]) for (const height of [0, standing]) {
      ray.set(right, up, .5).unproject(camera).sub(camera.position);
      const far = (height - camera.position.y) / ray.y;
      rim.push(camera.position.x + ray.x * far, camera.position.z + ray.z * far);
    }
    for (let row = 0; row < down; row++) for (let col = 0; col < across; col++) {
      const right = (col + .5) / across * 2 - 1, up = (row + .5) / down * 2 - 1;
      ray.set(right, up, .5).unproject(camera).sub(camera.position);
      const far = -camera.position.y / ray.y;
      points.push(camera.position.x + ray.x * far, camera.position.z + ray.z * far, Math.floor(row / down * 3) * 4 + Math.floor(col / across * 4), Number(Math.abs(right) < .5 && Math.abs(up) < .5));
    }
  }
  return { points, rim, each: across * down, moments: moments.length };
}

/** 다 선 조각들의 땅을 `pitch` 네모로 나눠 지붕, 물, 나머지로 적는다. 전투에서 무너진 건물은 지붕으로 치지 않는다. */
function groundPlan(world, ids, pitch) {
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

/** (`x`, `z`)를 겨눴을 때 화면에서 지붕이 덮는 몫. `limits` 를 지키지 못하는 자리면 0 이다. `cells` 는 화면 칸 열둘을 셀 배열이다. */
function builtShare(kindAt, { points, rim, each, moments }, x, z, limits, cells) {
  for (let i = 0; i < rim.length; i += 2) if (kindAt(x + rim[i], z + rim[i + 1]) === unbuilt) return 0;
  let all = 0;
  cells.fill(0);
  for (let moment = 0; moment < moments; moment++) {
    let roofs = 0, middle = 0, wet = 0;
    for (let i = moment * each * 4, end = i + each * 4; i < end; i += 4) {
      const kind = kindAt(x + points[i], z + points[i + 1]);
      if (kind === unbuilt) return 0;
      if (kind === water) wet++;
      if (kind !== roof) continue;
      roofs++;
      middle += points[i + 3];
      cells[points[i + 2]]++;
    }
    if (roofs < limits.roof * each || middle < limits.middle * each / 4 || wet > limits.water * each) return 0;
    all += roofs;
  }
  let bare = 0;
  for (const count of cells) if (count < bareBelow * each * moments / cells.length) bare++;
  return bare <= limits.bare ? all / each / moments : 0;
}

/** 돌아온 메뉴가 차례로 볼 자리와 구도, 훑는 동안 화면에 드는 조각. `view` 는 메뉴 뒤에서 볼 카메라(flyover.js 의 overheadCamera), `from` 은 전투를 끝낸 자리다.
 * 전용 모형이 있는 조각이 먼저이고, 그 안에서는 `from` 에서 가까운 차례다. 건물이 모인 자리가 없으면 다가가서 자리마다 돌고, 볼 자리가 하나뿐이면 그 자리를 두 번 돈다. 산이나 강 한가운데여서 그런 자리도 없으면 비어 있다. */
export function hoverViews(world, view, from) {
  const ids = world.openTiles().filter(world.standsWhole), counts = new Uint8Array(12), views = [];
  if (!ids.length) return [];
  let kindAt, pitch;
  /** `look` 의 구도로 `points` 를 겨눌 때 방향별 지붕의 몫. 지붕이 많은 자리부터다. */
  function choices({ prints }, points, limits) {
    return points.map(([x, z]) => { const shares = prints.map(print => builtShare(kindAt, print, x, z, limits, counts)); return { x, z, shares, best: Math.max(...shares) }; })
      .filter(({ best }) => best > 0).sort((a, b) => b.best - a.best);
  }
  function ready(look) {
    if (look.pitch !== pitch) kindAt = groundPlan(world, ids, pitch = look.pitch);
    return { ...look, prints: look.scenes.map(scene => printOf(view, scene, look.grid ?? coarse)) };
  }
  /** 그 자리를 `which` 번째 방향에서 보는 구도. 화면에 드는 조각이 다 서지 않았으면 없다. */
  function sight({ scenes }, { x, z, shares }, which) {
    if (!shares[which]) return;
    const spot = { x, y: world.ground(x, z), z }, scene = scenes[which], seen = [...sceneTiles(view, world.frame, part => view.pose(scene, part, spot))];
    return seen.every(world.standsWhole) ? { ...spot, scene, ids: seen } : undefined;
  }
  /** 반대쪽이 먼저고, 그래도 모자라면 옆이다. */
  function turnRound(look, first, enough) {
    for (const turn of [2, 1, 3]) for (const { choice, which } of first) {
      if (views.length >= enough) return;
      const found = sight(look, choice, (which + turn) % yaws.length);
      if (found) views.push(found);
    }
  }
  const around = (id, steps) => { const [mx, mz] = world.frame.middle(id); return steps.map(([x, z]) => [mx + x, mz + z]); };
  for (const each of looks) {
    const look = ready(each), first = [];
    const tiles = ids.map(id => {
      const [mx, mz] = world.frame.middle(id), models = choices(look, world.ownModels(id).filter(([x, z]) => world.topAt(x, z) > -Infinity).slice(0, modelsEach), crowded);
      return { away: Math.hypot(mx - from.x, mz - from.z), model: models.length > 0, spots: [...models, ...choices(look, around(id, look.spread), crowded)] };
    }).filter(({ spots }) => spots.length).sort((a, b) => b.model - a.model || a.away - b.away);
    for (const { spots } of tiles) {
      if (views.length === most) break;
      let tries = 0;
      for (const choice of spots) {
        if (views.some(seen => Math.hypot(seen.x - choice.x, seen.z - choice.z) < look.apart)) continue;
        if (tries++ === triesEach) break;
        // 구도마다 90도씩 돌려 본다. 그 방향이 비었으면 다음 방향이다.
        const turn = yaws.findIndex((_, i) => choice.shares[(views.length + i) % yaws.length] > 0), which = (views.length + turn) % yaws.length, found = sight(look, choice, which);
        if (!found) continue;
        views.push(found);
        first.push({ choice, which });
        break;
      }
    }
    turnRound(look, first, least);
    if (views.length >= least) return views;
  }
  if (views.length > 1) return views;
  let first, seen;
  /** `each` 의 거리에서 지붕이 많은 자리부터 `enough` 곳이 될 때까지 더 본다. */
  function circle(each, enough) {
    const look = ready(each);
    for (const choice of choices(look, ids.flatMap(id => around(id, look.spread)), look.limits)) {
      if (views.length >= enough) return;
      if (views.some(each => Math.hypot(each.x - choice.x, each.z - choice.z) < look.apart)) continue;
      const which = choice.shares.indexOf(choice.best), found = sight(look, choice, which);
      if (!found) continue;
      views.push(found);
      if (views.length === 1) { first = { choice, which }; seen = look; }
    }
  }
  for (const each of rounds) if (views.length < least) circle(each, least);
  if (!views.length) circle(sparse, 1);
  // 한 자리뿐이면 다른 쪽에서도 본다. 다른 쪽이 모두 강이나 빈 땅이거나 많이 비면 같은 쪽을 거꾸로 돈다.
  if (views.length === 1) {
    if (first) turnRound(seen, [{ which: first.which, choice: { ...first.choice, shares: first.choice.shares.map(share => share < first.choice.best * emptier ? 0 : share) } }], 2);
    const [found] = views;
    if (views.length === 1) views.push({ ...found, scene: { ...found.scene, turn: -found.scene.turn } });
  }
  return views;
}
