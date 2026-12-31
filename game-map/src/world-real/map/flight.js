// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { descentMs, flightDescent } from '../flyover.js';
import { landingFocus } from '../landing-spots.js';
import { glideTour } from '../scene-tour.js';

/** 한 장에 조각을 준비하는 시간(ms). 비행을 시작하기 전에는 로딩 화면뿐이라 더 일한다. 움직이는 오프닝이 덮으면 가장 짧게 쓴다. */
export const flightWork = 4, flightLoading = 10, flightCalm = 3;
/** 로딩 막이 덮은 동안 한 장에 짓는 시간(ms). 남는 시간은 셰이더 준비와 화면 갱신이 쓴다. 할 일이 없으면 부름이 바로 끝나므로, 잇달아 `idle` 번 바로 끝나면 그 장은 쉰다. */
const covered = { work: 20, quick: .5, idle: 4 };

/** 첫 화면에서 서울을 내려다보며 여러 동네를 끊기지 않고 천천히 이어 나는 카메라와 하강. 그 카메라와 시각, 내려앉을 자리는 여기에만 있다.
 * `first`는 지도를 열 때 만든 카메라(없으면 바로 탐색), `warm`은 비행 중에 만드는 조각(flight-tiles.js), `mode()`는 지도에 얹은 모드, `light`는 하강하는 동안 바꿔 갈 빛이다. */
export function mapFlight({ first, tiles, world, renderer, ground, gate, light, mode }, warm) {
  let flyover = first, tour, time, still = false, descent, descentLight, landing = false, locked, submitting = false;
  let nearbyTile, nextLook = 0, aimed, aimedTiles = [];

  function focus() {
    const point = landingFocus(flyover, world.frame, tiles.index), spot = world.aimLanding(point);
    if (spot) { point.x = spot.x; point.z = spot.z; }
    point.y = ground(point.x, point.z);
    return point;
  }
  function draw(now) {
    world.fly(flyover.camera, flyover.target, now / 1000);
    world.beforePicture(flyover.camera);
    world.film.render(world.scene, flyover.camera, now / 1000, flyover.target);
    gate.drawn();
  }
  function land(now, began) {
    const { camera, target } = flyover, finished = descent?.step(now, began);
    if (descent) light.relight(true);
    world.fly(camera, target, now / 1000, true, descent ? undefined : target);
    // The shadow map is filled again at the handoff, after the descent.
    const shadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    world.beforePicture(camera);
    world.film.render(world.scene, camera, now / 1000, target);
    renderer.shadowMap.needsUpdate = shadows;
    if (finished) { descent.done(); descent = undefined; }
  }
  /** 앞길의 조각이 모두 선 데까지만 나아간다. 작전 화면에서 먼 출발지를 고르면 첫 화면의 조각이 칸을 내줄 수 있다. */
  function setOut(now) {
    const standing = id => world.flightReady(id)?.flightWarmed === true, seen = flyover.pieces().map(ids => ids.filter(id => tiles.index.tiles[id]));
    tour = glideTour(flyover.path, seen.length, which => seen[which].every(standing));
    tour.start(now);
    time = now;
    performance.mark('서울 비행 시작');
  }
  function advance(now) {
    if (still) return;
    if (time < 0) setOut(now);
    flyover.show(tour.step(now));
  }
  /** 내려앉을 자리의 조각 가운데 아직 준비하지 못한 것에 다가간다. */
  function look(now) {
    const near = focus(), [x, z] = world.frame.middle(world.nextLandingTile() ?? world.frame.at(near.x, near.z));
    nearbyTile = world.approach({ x, z });
    nextLook = now + 500;
  }
  const waiting = id => { const tile = world.flightReady(id); return tile && !tile.flightWarmed; };
  /** 로딩 막 뒤에서 짓는다. 지도는 한 번 부를 때 큰 버퍼 하나까지만 올리고 가까운 소품 하나에서 멈추므로, 시간이 남으면 다시 부른다. */
  function buildCovered() {
    const until = performance.now() + covered.work;
    for (let quick = 0, at = performance.now(); at < until && quick < covered.idle;) {
      world.prepareFlight(Math.min(until, at + flightLoading));
      const now = performance.now();
      quick = now - at < covered.quick ? quick + 1 : 0;
      at = now;
    }
  }

  return {
    /** 지금 나는 비행({ camera, target }). 내려앉은 뒤에는 없다. */
    get now() { return flyover; },
    get landing() { return landing; },
    /** 내려앉는 자리의 빛({ landed(), part })과 거기까지 바뀐 몫. 하강하는 동안만 있다. */
    get descentLight() { return descentLight; },
    /** 첫 화면의 그림을 브라우저에 내는 동안. */
    get submitting() { return submitting; },
    /** 출발 단추를 누르기 전. */
    get waiting() { return Boolean(flyover) && time === undefined; },
    focus, draw,
    start() { if (flyover) time = -1; },
    /** 측정할 때 한 자세에 세운다. 첫 자리에서 고르게 난 시각(초)이다. 놓아 주면 첫 자리부터 다시 난다. */
    pose(seconds) {
      if (!flyover) return;
      still = seconds !== null;
      if (still) flyover.at(seconds); else if (time !== undefined) time = -1;
      gate.mark();
    },
    async submit(work) {
      submitting = true;
      try { return await work(); } finally { submitting = false; }
    },
    /** 내려앉을 자리를 정해 두고 비행을 따라 조각을 갈지 않는다. */
    lock(point) { return locked = point; },
    /** 고른 자리의 조각을 비행하는 동안 먼저 만든다. 그 조각들의 이름을 돌려준다. */
    aim(point) {
      aimed = point;
      world.approach(aimed);
      if (flyover) aimedTiles = world.reserveLandingView(aimed);
      return aimedTiles;
    },
    get aimed() { return aimed; },
    dropAim() {
      aimed = undefined;
      if (aimedTiles.length) world.reserveLandingView();
      aimedTiles = [];
      nextLook = 0;
      world.approach?.();
    },
    resize(width, height) { flyover?.resize(width, height); },
    /** 다시 하늘로 올라가 출발을 기다린다. */
    rise(next) { flyover = next; world.approach(focus()); time = undefined; },
    /** 하강하다 멈춘 비행을 잇는다. */
    resume() {
      if (!flyover) return;
      descent = descentLight = undefined;
      locked = aimed = undefined;
      world.approach();
      landing = false;
      flyover.camera.userData.seoulFlight = true;
      light.relight();
      gate.mark();
    },
    end() { flyover = tour = descentLight = undefined; landing = false; locked = undefined; },
    /** 탐색으로 내려앉는다. `landed()`는 내려앉은 자리의 빛이고, 하강하는 동안 그 빛으로 바꿔 간다. */
    descend(end, to, landed) {
      const { camera, target } = flyover;
      landing = true;
      const interpolate = flightDescent(camera, target, end, to);
      let start, wallStart;
      return new Promise(done => { descent = { step(now, wall) {
        if (start === undefined) {
          start = now;
          wallStart = wall;
          performance.mark('서울 하강 시작');
        }
        const elapsed = Math.min(now - start, wall - wallStart), way = Math.min(1, elapsed / descentMs);
        descentLight = { landed, part: way * way * (3 - 2 * way) };
        return interpolate(elapsed);
      }, done }; });
    },
    /** 비행하는 동안의 한 장. */
    frame(now) {
      const began = performance.now();
      if (landing) return land(now, began);
      // 로딩 막이 덮은 동안에는 보이지 않는 비행을 그리지 않는다. 조각은 계속 만든다.
      if (!gate.veiled && (gate.stale || time !== undefined)) {
        if (time !== undefined) advance(now);
        draw(now);
      }
      if (!locked && !aimed && now >= nextLook) look(now);
      const calm = Boolean(mode()?.calm);
      if (!warm.settling && !mode()?.priming) {
        // 막이 덮은 동안에는 끊길 화면이 없으므로 조각 하나의 셰이더를 엮는 사이에도 다른 조각을 짓는다.
        if (time === undefined) buildCovered();
        else if (!warm.busy) world.prepareFlight(Math.min(began + (calm ? flightCalm : 13), performance.now() + (calm ? flightCalm : gate.veiled ? flightLoading : flightWork)));
      }
      if (locked || warm.busy || mode()?.loading) return;
      if (calm && !aimed) return;
      const { camera } = flyover;
      (warm.tile(aimed ? aimedTiles.find(waiting) : nearbyTile, camera) ?? (aimed ? undefined : warm.tile(world.nextFlightTile(), camera)))?.catch(console.error);
    },
  };
}
