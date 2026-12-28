// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import { Vector3 } from 'three';
import { shadowMap } from '../shared/draw-rules.js';

const forward = new Vector3(), { steps, fight } = shadowMap;
/** 전투 카메라마다의 자리(`fightSeat`). */
const seats = new WeakMap();

/** Centre and half width of the ground that needs shadows. Half widths come in steps so zooming rarely redraws the map. */
export function shadowArea(camera, [west, north, east, south], floor = 6) {
  if (seats.has(camera)) return seats.get(camera).area(camera, floor);
  camera.getWorldDirection(forward);
  const drop = Math.max(.02, -forward.y), height = Math.max(4, camera.position.y - floor);
  const toGround = height / drop;
  let reach, along;
  if (camera.userData.seoulFlight) {
    // 첫 화면은 멀리서 비스듬히 내려다본다. 화면 가운데의 땅을 둘러싸야 위쪽 끝까지 그림자가 든다.
    along = toGround;
    reach = toGround * .7;
  } else if (camera.isPerspectiveCamera) {
    along = Math.min(toGround, 60 + height * 1.4, 260);
    reach = along * 1.05 + height * .5 + 45;
    if (camera.userData.mapAerial) {
      // 위에서 볼 때는 화면 가운데의 땅을 덮는다. 눈 밑을 덮으면 물러날수록 화면 위쪽에 그림자가 없다.
      along = Math.min(toGround, 60 + height * 1.4);
      reach = Math.max(reach, along * Math.tan(camera.fov * Math.PI / 360) * Math.hypot(camera.aspect, 1) * .92);
    }
  } else {
    along = toGround;
    reach = Math.hypot(camera.top, camera.right) / camera.zoom * .92;
  }
  const limit = Math.max(east - west, south - north) * .68;
  return {
    x: Math.min(east, Math.max(west, camera.position.x + forward.x * along)),
    z: Math.min(south, Math.max(north, camera.position.z + forward.z * along)),
    reach: Math.min(limit, steps.find(step => step >= reach) ?? limit),
  };
}

/** 반폭 `need` 를 담는 가장 좁은 단계. */
function stepFor(need) {
  let i = 0;
  while (i < steps.length - 1 && steps[i] < need) i++;
  return steps[i];
}
/** 전투에서 그림자 지도를 놓을 자리와 반폭을 `out` 에 적는다. 지금의 지도 `drawn`({ x, z, reach, since })을 그대로 써도 되면 `out.holds` 가 참이다. `look` 은 카메라가 도는 가운데(전차), `seconds` 는 지도의 시각이다. 전투 중에는 새 객체를 만들지 않는다.
 * 가운데를 전차 쪽에 두므로 카메라를 돌려도 지도가 거의 옮겨 가지 않는다. 낮고 먼 카메라에서 화면 아래쪽 끝의 땅이 지도 밖으로 나가면 그만큼 카메라 쪽으로 당긴다. */
export function fightArea(out, camera, look, floor, drawn, seconds) {
  camera.getWorldDirection(forward);
  const down = -forward.y, height = Math.max(4, camera.position.y - floor), along = Math.min(height / Math.max(.02, down), 60 + height * 1.4, 260), need = along * 1.05 + height * .5 + 45;
  let { reach } = drawn;
  if (reach < need) { reach = stepFor(need); drawn.since = Infinity; }
  else {
    const tight = stepFor(need / (1 - fight.slack));
    if (tight >= reach) drawn.since = Infinity;
    else if (drawn.since === Infinity) drawn.since = seconds;
    else if (seconds - drawn.since >= fight.shrink) { reach = tight; drawn.since = Infinity; }
  }
  // 화면 아래쪽 끝의 땅: 전차에서 카메라 쪽으로 `back`, 그 양옆으로 `side`(m).
  const flat = Math.hypot(forward.x, forward.z) || 1, east = forward.x / flat, south = forward.z / flat, half = camera.fov * Math.PI / 360, lower = Math.asin(Math.min(1, down)) + half, slant = height / Math.max(.02, Math.sin(lower));
  const back = (look.x - camera.position.x) * east + (look.z - camera.position.z) * south - slant * Math.cos(lower), side = slant * Math.sin(half) * camera.aspect;
  const ahead = Math.min(along * fight.ahead, reach * fight.swing, Math.sqrt(Math.max(0, reach * reach - side * side)) - back);
  out.x = look.x + east * ahead; out.z = look.z + south * ahead; out.reach = reach;
  // 화면 아래쪽 끝의 땅이 지금의 지도 밖에 있으면 여유를 줄인다.
  const bare = Math.hypot(look.x - east * back - drawn.x, look.z - south * back - drawn.z, side) > reach;
  out.holds = reach === drawn.reach && Math.hypot(out.x - drawn.x, out.z - drawn.z) < reach * (bare ? fight.bare : fight.roam);
  return out;
}

const spot = () => ({ x: 0, z: 0, reach: 0 });
/** 해 `sun` 의 그림자 지도를 전투에서는 전차 둘레에 둔다. 지도의 걸음마다 `watch` 로 카메라와 전차의 자리, 시각을 받아 두면 그 카메라의 `shadowArea` 가 전투의 자리를 준다.
 * 지도를 그대로 쓰는 동안에는 앞에 준 것을 다시 준다. 받는 쪽(lighting.js)이 그것을 들고 견주므로 새 자리는 다른 칸에 적는다. */
export function fightSeat({ target, shadow }) {
  const drawn = { ...spot(), since: Infinity }, next = { ...spot(), holds: false };
  let areas, used = 0, eye, look, clock = 0;
  function give() { const area = areas[used ^= 1]; area.x = drawn.x; area.z = drawn.z; area.reach = drawn.reach; return area; }
  const seat = { area(camera, floor) {
    if (fightArea(next, camera, look, floor, drawn, clock).holds) return areas[used];
    drawn.x = next.x; drawn.z = next.z; drawn.reach = next.reach;
    return give();
  } };
  /** 전투에 들어왔다. 지금 선 지도의 자리에서 시작하고, 더 좁은 단계로 바로 바꿀 수 있다. */
  function enter(camera) {
    areas = [spot(), spot()];
    drawn.x = target.position.x; drawn.z = target.position.z; drawn.reach = shadow.camera.right; drawn.since = -Infinity;
    give(); seats.set(camera, seat);
  }
  return {
    /** `at` 은 전차의 자리다. 전투가 아니면 비운다. */
    watch(camera, at, seconds) {
      const now = at && camera.isPerspectiveCamera ? camera : undefined;
      look = at; clock = seconds;
      if (now === eye) return;
      if (eye) seats.delete(eye);
      if (now) enter(now);
      eye = now;
    },
  };
}

/** 그림자 지도의 한 텍셀이 이만큼(m) 넓으면 18cm 난간은 줄무늬로도 남지 않는다. 2,048² 지도에서 반폭 280m 부터다. */
const wide = 280, wideTexel = wide * 2 / 2048;
/** 다리 난간처럼 가는 인스턴스 묶음을 그 범위의 해 그림자에서 뺀다. 나눠 그리는 지도의 한 조각은 카메라와 그림이 함께 절반이라 텍셀로 잰다. 셰이더를 준비하는 좁은 카메라에서는 그대로 그린다. */
export function thinInShadow(mesh) {
  let kept = 0;
  mesh.onBeforeShadow = (renderer, object, camera, { left, right }) => {
    kept = mesh.count;
    if (right - left >= wide && right - left >= wideTexel * renderer.getRenderTarget().width) mesh.count = 0;
  };
  mesh.onAfterShadow = () => { mesh.count = kept; };
}

/** The depth a shadow camera spans for a half width, and the bias in that depth for a map `texels` wide. The map holds 16 bits:
 * one step of it stays under a tenth of the bias. */
export function shadowDepth(reach, texels, sunDistance) {
  const near = Math.max(10, sunDistance - reach - 160), far = sunDistance + reach + 160, texel = reach * 2 / texels;
  return { near, far, bias: -texel * 1.1 / (far - near), normalBias: .02 + texel * .7 };
}
