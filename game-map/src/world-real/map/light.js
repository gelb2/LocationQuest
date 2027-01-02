// 정본: [시각과 빛](../../../../design/LIGHTING-EFFECTS-CANON.md#네-가지-시각의-빛)
import { balanceMapDusk, mix, regionLight, sunLight } from '../../lighting.js';
import { dayTimeOf } from '../../sun-path.js';
import { lightShot, sunReach } from '../director.js';
import { landingLight } from '../landing-light.js';
import { skyNow } from '../sky-state.js';
import { weathered } from '../weather-light.js';

/** `time` is a named light (`dawn`, `day`, `dusk`, `night`) whose sun turns to the camera, or a clock `{ day, minute }` whose sun stands where it stands over Seoul. */
export const named = time => typeof time === 'object' ? dayTimeOf(time) : time;

/** 비추는 시각을 혼자 들고 지도·광고·모드의 빛을 맞춘다. `seen`은 지금 그리는 것을 읽는 창이다: 첫 화면(flying)과 하강하며 바뀌는 빛(descent), 모드가 얹은 장면(session), 카메라, 고른 장소, 광고. */
export function mapLight({ renderer, world, ground, gate, seen }, start) {
  let time = start;
  // While the clock runs: whether it has moved since the last picture, and the share of sun on the close view with where it is going.
  let flowing = false, movedAt = 0, sunny = 1, sunnyNext = 1, lookedAt = -Infinity, easedAt = 0;
  // 골목에서 물러나 위에서 보는 모습으로 바뀌는 동안 떠나온 빛.
  let street;
  /** 모드가 얹은 장면의 빛. 해는 서울 하늘의 자리에 둔다. */
  const above = () => typeof time === 'object' ? sunLight(time) : regionLight(time);
  const balanced = profile => { balanceMapDusk(profile); return profile; };
  /** The sun that the edge of a building uncovers or hides changes the opening of the lens over a third of a second, and is looked up four times a second. */
  function easedReach(stage, eye, along, sun) {
    const now = performance.now();
    if (now - lookedAt > 250) { sunnyNext = sunReach(stage, eye, along, sun); lookedAt = now; }
    sunny += (sunnyNext - sunny) * Math.min(1, (now - easedAt) / 330);
    easedAt = now;
    return sunny;
  }
  function profileOf(camera, target, moving) {
    const { flying, descent, session, places } = seen;
    if (flying) return descent ? landingLight(balanced(sunLight(time, { above: true })), descent.landed(), descent.part) : balanced(sunLight(time, { above: true }));
    if (camera.userData.mapAerial) {
      const high = sunLight(time, { above: true }), { mapShare: share } = camera.userData;
      // 하늘을 비추는 그림은 다 바뀐 다음 한 번 그린다.
      return street && share < 1 ? { ...mix(street, high, share), key: street.key } : high;
    }
    if (session) return above();
    if (camera.isPerspectiveCamera) return lightShot(places.space, time, camera.position.toArray(), target.toArray(), places.close?.sun, moving ? easedReach : undefined);
    return typeof time === 'object' ? sunLight(time, { above: true }) : regionLight(time, { above: true });
  }
  function relight(moving = false) {
    const { flying, session, cameras, places, boards } = seen, { camera, target } = flying ?? session ?? cameras;
    if (!moving) street = undefined;
    if (!moving && !flying && !session) world.keepClear(places.close && camera.isPerspectiveCamera ? camera.position : undefined, target);
    const own = profileOf(camera, target, moving);
    if (!flying) balanceMapDusk(own);
    // 날씨는 사본에 얹는다. 모드가 얹은 장면(전투)은 맑다.
    const profile = weathered(own, session ? 'clear' : skyNow());
    profile.flowing = moving;
    if (!moving) { sunny = sunnyNext = profile.lit ?? 1; easedAt = performance.now(); }
    if (world.board) {
      // By day, fill the shaded slopes without the continuous map's distance haze.
      const toward = (value, day) => value + (day - value) * profile.full;
      profile.sky.intensity = toward(profile.sky.intensity, 1.35);
      profile.sky.reflect = toward(profile.sky.reflect, .42);
      profile.sun.intensity = toward(profile.sun.intensity, 5.4);
    }
    if (gate.suspended && renderer.getContext().isContextLost()) return;
    world.light(named(time), profile, ground(target.x, target.z));
    boards.light(profile.glow);
    session?.light(profile);
  }
  return {
    get time() { return time; },
    get flowing() { return flowing; },
    above, relight,
    /** 골목에서 본 빛을 위에서 보는 빛으로 옮긴다. `share` 가 1 이면 다 옮겼다. */
    rise(share) {
      const { cameras: { camera, target }, places } = seen;
      if (!share) street ??= lightShot(places.space, time, camera.position.toArray(), target.toArray(), places.close?.sun, () => sunny);
      relight(share < 1);
      gate.mark();
    },
    /** 하늘에서 탐색으로 내려앉은 자리의 빛. */
    landed: () => balanced(sunLight(time, { above: true })),
    set(next) { time = next; relight(); gate.mark(); },
    /** The clock moved a little: the next picture takes the new light, without opening the shot again. */
    move(next) { time = next; flowing = true; movedAt = performance.now(); },
    flow() {
      // The shadow map, the mirrored sky and the lens catch up for a moment after the clock stops.
      flowing = performance.now() - movedAt < 900;
      relight(true);
      gate.mark();
    },
  };
}
