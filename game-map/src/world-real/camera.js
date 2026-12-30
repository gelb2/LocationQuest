// 정본: [지도 조작](../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { approach } from './camera/approach.js';
import { cameraFlight } from './camera/flight.js';
import { handOver } from './camera/hand-over.js';
import { clearEye, holdTarget } from './camera/hold.js';
import { besideReach, roofSight } from './camera/roof-sight.js';
import { twoFingerTurn } from './camera/two-fingers.js';
import { detailHeight, detailLayer, skywardLayer } from './detail-range.js';

import * as baseRule from './camera/base-rule.js';

const staticRule = { ...baseRule, pace: { follow: .055, settle: 400 }, dragSpeed: 9.7, wheelFactor: () => 1, pinchFactor: () => 1 };
const overviewOffset = new THREE.Vector3(540, 650, 600);
const closeOffset = new THREE.Vector3(34, 14, 49);
const { clamp } = THREE.MathUtils;

/** `bounds` frames the first view and holds where the camera looks.
 * A map of tiles (`free`) is seen through one perspective camera from an alley to the whole neighbourhood; a region alone and a board are looked down on through a parallel one.
 * `rising(share)` is called while the look from the ground turns into the look from above. */
export function mappedCamera(canvas, bounds, { narrow, reduced, ground, peak = 0, changed, rising, roofAt = () => -Infinity, shot, board, azimuth, free = false, rule = staticRule }) {
  const { pace, wheelFactor, pinchFactor } = rule;
  const [west, north, east, south] = bounds;
  const center = new THREE.Vector3((west + east) / 2, 0, (north + south) / 2);
  center.y = Math.max(11, ground(center.x, center.z));
  const lower = new THREE.Vector3(west, -3, north);
  const upper = new THREE.Vector3(east, 90 + peak, south);
  const overviewTarget = center.clone();
  const span = Math.max(east - west, south - north), flat = Boolean(board) || !free;
  const overview = new THREE.OrthographicCamera(-1, 1, 1, -1, -3000, 7000);
  const close = new THREE.PerspectiveCamera(rule.lensOf(1), 1, .8, 9500);
  for (const camera of [overview, close]) for (const layer of [detailLayer, skywardLayer]) camera.layers.enable(layer);
  // `above`: 원근 카메라가 위에서 보는 모습(빛, 먼 땅, 안개)으로 그리는지. `handed`: 전투나 비행에서 이어받은 자리인지. `posed`: 정해 둔 자리에 세운 카메라라 지붕을 피해 옮기지 않는지.
  let streetView, lens, above = false, handed = false, posed = false, exact = false;
  /** 땅에서 연 구도의 거리와 기울기 한계. */
  const opened = { from: 0, lean: rule.lowest };
  /** 위에서 마지막으로 본 방향과 배율. 장소나 동네를 옮길 때 지킨다. */
  const over = { away: overviewOffset.clone().normalize(), zoom: 1 };
  const orbit = new OrbitControls(overview);
  // As in a map app: one finger or the left button moves the map, the right button turns it, the wheel zooms.
  // Two fingers are handled in camera/two-fingers.js: spread to zoom, turned to turn, moved up or down together to tilt.
  orbit.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  orbit.touches = { ONE: THREE.TOUCH.PAN, TWO: -1 };
  orbit.screenSpacePanning = false;
  orbit.enableDamping = !reduced;
  orbit.dampingFactor = .125;
  orbit.zoomSpeed = rule.dragSpeed;
  orbit.minZoom = rule.overhead.least;
  orbit.maxZoom = rule.overhead.most;
  orbit.minDistance = rule.nearest;
  orbit.maxDistance = rule.regionFarthest;
  // A place marked inside a building is seen through that building's own roof.
  const hidden = roofSight(roofAt);
  const hold = holdTarget({ orbit, overview, board, free, ground, lower, upper }), rise = clearEye({ orbit, close, ground, hidden, inside: ({ x, y, z }) => y < roofAt(x, z), above: () => above });
  const usual = () => lens ?? rule.lensOf(close.aspect), hand = handOver({ close, reduced, lens: usual, rising, pace });
  // 휠은 OrbitControls 보다 먼저 듣는다. 커서가 가리키는 곳으로 다가가는 휠은 approach.js 가 맡는다.
  const zoom = approach({ canvas, orbit, reduced, zooming: rise.zooming, changed, pace, wheelFactor, surface: (x, z) => { const floor = ground(x, z); return clamp(roofAt(x, z), floor, floor + 260); } });
  orbit.connect(canvas);
  const forgetFingers = twoFingerTurn(canvas, orbit, zoom.by, pinchFactor);
  const flight = cameraFlight({ orbit, close, reduced, roofAt, changed }), { land } = flight;

  const distance = () => close.position.distanceTo(orbit.target);
  /** 지금 거리에서 물러날 수 있는 끝과 눕힐 수 있는 기울기를 맞춘다. */
  function limits() {
    if (orbit.object === overview) {
      orbit.maxPolarAngle = rule.overheadLowest;
      orbit.maxDistance = rule.regionFarthest;
      return;
    }
    if (exact) return;
    const far = distance();
    orbit.maxDistance = hand.far(flat ? rule.regionFarthest : rule.farthest(span, close.aspect));
    orbit.maxPolarAngle = hand.lean(rule.leanBack(opened.lean, flat ? rule.lowest : rule.lowestAt(far, span, close.aspect), opened.from, far));
  }
  /** 눈의 높이에 맞춰 자르는 면을 옮기고, 거리에 따라 그리는 것을 고르는 쪽에 알린다. */
  function measure() {
    const height = close.position.y - orbit.target.y, near = above ? rule.cutBefore(height) : .8;
    if (Math.abs(near - close.near) > close.near * .04 || near === .8 && close.near !== .8) {
      close.near = near;
      close.updateProjectionMatrix();
    }
    close.userData.mapHeight = above ? height : 0;
    close.userData.mapHigh = above && height > detailHeight;
  }
  /** 골목에서 이만큼 물러났으면 위에서 보는 모습으로 바꾼다. */
  function climb() {
    const taken = { far: orbit.maxDistance, lean: orbit.maxPolarAngle };
    above = close.userData.mapAerial = true;
    posed = false;
    hand.climb(taken);
  }

  orbit.addEventListener('change', () => {
    hold();
    if (orbit.object === overview) overviewTarget.copy(orbit.target);
    else {
      if (!posed) rise();
      if (!flat && !above && !exact && distance() > rule.climbAt(opened.from)) climb();
      if (above && !handed) { over.away.subVectors(close.position, orbit.target).normalize(); over.zoom = rule.wholeDistance(span, close.aspect) / distance(); }
      measure();
    }
    limits();
    changed();
  });

  /** `kind`: `above` 는 위에서 보는 구도, `street` 는 정해 둔 자리, `exact` 는 재는 도구가 정한 자리, `taken` 은 전투나 비행에서 이어받은 자리다. 없으면 땅에서 본 구도다. `high` 이면 위에서 보는 모습으로 그린다. */
  function view(camera, target, offset, lensZoom, kind, high = kind === 'above') {
    land();
    zoom.stop();
    hand.stop();
    if (above && !high) rise.forget();
    above = high;
    handed = kind === 'taken';
    exact = kind === 'exact';
    posed = exact || kind === 'street';
    camera.userData.mapAerial = above;
    orbit.object = camera;
    // Beside a tall place the eye looks up at it.
    // The measuring hook's exact view (closeups.mjs) stands where it is told, however steep or far.
    const told = exact || handed, away = offset.length();
    opened.from = away;
    opened.lean = above ? 0 : kind === 'street' ? Math.PI * .63 : away < besideReach ? Math.PI * .58 : rule.lowest;
    orbit.minPolarAngle = told ? Math.PI * .01 : rule.steepest;
    orbit.target.copy(target);
    camera.position.copy(target).add(offset);
    if (camera === close && !kind) {
      const { x, y, z } = camera.position;
      camera.position.y = Math.max(y, ground(x, z) + (away < besideReach ? 1.5 : 7));
    } else if (camera === overview) {
      overviewTarget.copy(target);
    }
    camera.zoom = lensZoom;
    if (camera === close) close.fov = usual();
    camera.updateProjectionMatrix();
    if (told) { orbit.maxPolarAngle = Math.PI * .98; orbit.maxDistance = 1e5; } else limits();
    orbit.update();
    if (camera === close) measure();
    changed();
  }

  /** 위에서 `target` 을 `offset` 쪽에서 본다. `enlarged` 는 시점 복귀를 1로 한 배율이다. */
  function fromAbove(target, offset, enlarged) {
    if (flat) return view(overview, target, offset, enlarged);
    view(close, target, offset.clone().setLength(rule.wholeDistance(span, close.aspect) / enlarged), 1, 'above');
  }
  /** 옮겨 갈 때 지킬 방향. 지평선 가까이 눕힌 채로는 옮기지 않는다. */
  function kept() {
    if (flat) return overview.position.clone().sub(overviewTarget);
    const turned = new THREE.Spherical().setFromVector3(over.away);
    turned.phi = Math.min(turned.phi, rule.overheadLowest);
    return new THREE.Vector3().setFromSpherical(turned);
  }
  const overhead = () => flat ? orbit.object === overview : above;

  function reset() {
    streetView = undefined;
    if (board) {
      // Compass bearings run clockwise from north; the local positive Z axis points south.
      const bearing = Number.isFinite(azimuth) ? azimuth % 360 : 210;
      const offset = new THREE.Vector3().setFromSphericalCoords(2600, Math.PI / 2 - .64, THREE.MathUtils.degToRad(180 - bearing));
      return view(overview, board.center, offset, 1);
    }
    fromAbove(center, overviewOffset, narrow ? rule.overhead.narrow : 1);
  }

  return {
    get camera() { return orbit.object; },
    get flying() { return flight.flying; },
    get target() { return orbit.target; },
    /** 위에서 보는 구도인지. */
    get overhead() { return overhead(); },
    update(now) {
      if (flight.flying) return flight.advance(now);
      zoom.step(now);
      if (hand.step(now)) { limits(); changed(); }
      orbit.update();
    },
    land,
    arrive: flight.arrive,
    /** 전투가 화면을 쥐면 지도의 손가락·마우스 조작을 놓는다. */
    release() { orbit.enabled = false; zoom.stop(); },
    resume() { orbit.enabled = true; },
    /** 전투나 비행의 카메라가 서 있던 자리와 보던 방향을 이어받는다. 화각과 한계는 자유모드의 값으로 옮겨 간다. */
    adopt(camera, target, aerial = false) {
      orbit.enabled = true;
      streetView = undefined;
      const offset = camera.position.clone().sub(target), { radius, phi } = new THREE.Spherical().setFromVector3(offset);
      view(close, target, offset, 1, 'taken', aerial);
      close.fov = lens ?? camera.fov;
      orbit.minPolarAngle = Math.min(rule.steepest, phi);
      hand.take({ far: radius, lean: phi });
      measure();
      limits();
    },
    dispose() {
      zoom.dispose();
      orbit.dispose();
      forgetFingers();
    },
    reset,
    /** A fixed vertical field of view for the close camera (a photograph's lens), or the usual one with no value. */
    lens(degrees) {
      lens = degrees ?? undefined;
      hand.stop();
      close.fov = usual();
      close.updateProjectionMatrix();
      changed();
    },
    resize(width, height) {
      const aspect = width / height, scaled = over.zoom;
      const size = board ? Math.max(1560 / aspect, 1040) : rule.halfHeight(span, aspect);
      Object.assign(overview, { left: -size * aspect, right: size * aspect, top: size, bottom: -size });
      const turned = close.aspect < 1 !== aspect < 1;
      close.aspect = aspect;
      if (!hand.busy) close.fov = usual();
      overview.updateProjectionMatrix();
      close.updateProjectionMatrix();
      // 화면을 세우거나 눕히면 화각이 달라진다. 보던 넓이가 그대로 담기게 거리를 옮긴다.
      if (turned && above && !handed) {
        close.position.copy(orbit.target).addScaledVector(over.away, rule.wholeDistance(span, aspect) / scaled);
        limits();
        orbit.update();
      }
      changed();
    },
    /** Where the camera stands and looks, to open the map again as it was left. From above `zoom` is the enlargement, 1 for the whole neighbourhood. */
    get state() {
      const camera = orbit.object, high = overhead();
      return { close: !high, target: orbit.target.toArray(), offset: camera.position.clone().sub(orbit.target).toArray(), zoom: high && !flat ? rule.wholeDistance(span, close.aspect) / distance() : camera.zoom };
    },
    restore({ close: near, target, offset, zoom: enlarged = 1 }) {
      streetView = undefined;
      const aim = new THREE.Vector3(...target), away = new THREE.Vector3(...offset);
      if (near) view(close, aim, away, enlarged);
      else fromAbove(aim, away, enlarged);
    },
    /** The enlargement from above that fits `width` metres across the picture (measuring tools). */
    enlargedFor: width => flat ? (overview.right - overview.left) / width : 2 * rule.halfHeight(span, close.aspect) * close.aspect / width,
    /** Looks from above at another neighbourhood, keeping the angle and the enlargement. `region`: a picked region, where reset() returns from now on. */
    moveTo([x, z], region = false) {
      streetView = undefined;
      const keep = overhead() && !handed, target = new THREE.Vector3(x, Math.max(11, ground(x, z)), z);
      if (region) center.copy(target);
      fromAbove(target, keep ? kept() : overviewOffset, keep ? Math.min(rule.overhead.most, flat ? overview.zoom : over.zoom) : narrow ? rule.overhead.narrow : 1);
    },
    focus(place, preset) {
      const target = new THREE.Vector3(place.point[0], place.baseY + 2, place.point[1]), { place: least, most } = rule.overhead;
      fromAbove(target, kept(), Math.min(most, Math.max(flat ? overview.zoom : over.zoom, narrow ? least.tall : least.wide)));
      streetView = preset;
    },
    /** 화면 가운데로 확대하고 축소한다. */
    zoom(factor) {
      land();
      zoom.by(factor);
    },
    detailView() {
      if (streetView) {
        const target = new THREE.Vector3(...streetView.target);
        const offset = new THREE.Vector3(...streetView.eye).sub(target);
        view(close, target, offset, 1, streetView.exact ? 'exact' : 'street');
      } else {
        const found = shot?.(orbit.target), target = found ? new THREE.Vector3(...found.target) : orbit.target.clone();
        const offset = found ? new THREE.Vector3(...found.eye).sub(target) : closeOffset.clone();
        view(close, target, offset, found?.zoom ?? 1);
      }
    },
  };
}
