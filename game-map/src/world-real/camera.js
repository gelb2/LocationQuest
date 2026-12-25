// 정본: [지도 조작](../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cameraFlight } from './camera/flight.js';
import { clearEye, holdTarget } from './camera/hold.js';
import { besideReach, roofSight } from './camera/roof-sight.js';
import { twoFingerTurn } from './camera/two-fingers.js';
import { detailLayer, skywardLayer } from './detail-range.js';

const overviewOffset = new THREE.Vector3(540, 650, 600);
const closeOffset = new THREE.Vector3(34, 14, 49);
/** How far a close view backs away from what it looks at (m), and how far it leans up and down (parts of a half turn from straight above). */
const farthest = 440, lowest = .485, steepest = .08;

/** `bounds` frames the first view and holds where the camera looks. */
export function mappedCamera(canvas, bounds, { narrow, reduced, ground, peak = 0, changed, roofAt = () => -Infinity, shot, board, azimuth, free = false }) {
  const [west, north, east, south] = bounds;
  const center = new THREE.Vector3((west + east) / 2, 0, (north + south) / 2);
  center.y = Math.max(11, ground(center.x, center.z));
  const lower = new THREE.Vector3(west, -3, north);
  const upper = new THREE.Vector3(east, 90 + peak, south);
  const overviewTarget = center.clone();
  const span = Math.max(east - west, south - north);
  const overview = new THREE.OrthographicCamera(-1, 1, 1, -1, -3000, 7000);
  const close = new THREE.PerspectiveCamera(47, 1, .8, 9500);
  for (const camera of [overview, close]) for (const layer of [detailLayer, skywardLayer]) camera.layers.enable(layer);
  let streetView, lens, handed = false;
  const orbit = new OrbitControls(overview, canvas);
  // As in a map app: one finger or the left button moves the map, the right button turns it, the wheel zooms.
  // Two fingers are handled in camera/two-fingers.js: spread to zoom, turned to turn, moved up or down together to tilt.
  orbit.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  orbit.touches = { ONE: THREE.TOUCH.PAN, TWO: -1 };
  orbit.screenSpacePanning = false;
  orbit.enableDamping = !reduced;
  orbit.dampingFactor = .125;
  orbit.minZoom = .75;
  orbit.maxZoom = 7;
  orbit.minDistance = 6;
  orbit.maxDistance = farthest;
  // A place marked inside a building is seen through that building's own roof.
  const hidden = roofSight(roofAt), forgetFingers = twoFingerTurn(canvas, orbit);
  const hold = holdTarget({ orbit, overview, board, free, ground, lower, upper }), rise = clearEye({ orbit, close, ground, hidden, inside: ({ x, y, z }) => y < roofAt(x, z) });
  const flight = cameraFlight({ orbit, close, reduced, roofAt, changed }), { land } = flight;

  orbit.addEventListener('change', () => {
    hold();
    if (orbit.object === overview) overviewTarget.copy(orbit.target);
    if (orbit.object === close && !streetView) rise();
    changed();
  });

  const usual = () => close.aspect < 1 ? 57 : 47;
  function view(camera, target, offset, zoom, street = false) {
    land();
    camera.userData.mapAerial = false;
    if (handed) {
      handed = false;
      lens = undefined;
      close.fov = usual();
    }
    orbit.object = camera;
    // Beside a tall place the eye looks up at it.
    // The measuring hook's exact view (closeups.mjs) stands where it is told, however steep or far.
    const exact = street === 'exact';
    orbit.maxPolarAngle = Math.PI * (exact ? .98 : street ? .63 : camera !== close ? .42 : offset.length() < besideReach ? .58 : lowest);
    orbit.minPolarAngle = Math.PI * (exact ? .01 : steepest);
    orbit.maxDistance = exact ? 1e5 : farthest;
    orbit.target.copy(target);
    camera.position.copy(target).add(offset);
    if (camera === close && !street) {
      const { x, y, z } = camera.position;
      camera.position.y = Math.max(y, ground(x, z) + (offset.length() < besideReach ? 1.5 : 7));
    } else if (camera === overview) {
      overviewTarget.copy(target);
    }
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    orbit.update();
    changed();
  }

  function reset() {
    streetView = undefined;
    if (board) {
      // Compass bearings run clockwise from north; the local positive Z axis points south.
      const bearing = Number.isFinite(azimuth) ? azimuth % 360 : 210;
      const offset = new THREE.Vector3().setFromSphericalCoords(2600, Math.PI / 2 - .64, THREE.MathUtils.degToRad(180 - bearing));
      return view(overview, board.center, offset, 1);
    }
    view(overview, center, overviewOffset, narrow ? 1.12 : 1);
  }

  return {
    get camera() { return orbit.object; },
    get flying() { return flight.flying; },
    get target() { return orbit.target; },
    update(now) {
      if (flight.flying) flight.advance(now);
      else orbit.update();
    },
    land,
    arrive: flight.arrive,
    /** 전투가 화면을 쥐면 지도의 손가락·마우스 조작을 놓는다. */
    release() { orbit.enabled = false; },
    resume() { orbit.enabled = true; },
    adopt(camera, target, aerial = false) {
      orbit.enabled = true;
      const offset = camera.position.clone().sub(target), { radius, phi } = new THREE.Spherical().setFromVector3(offset);
      view(close, target, offset, 1, 'exact');
      // 이어받은 자리에서 시작하되 탐색의 한계 안에서 움직인다. 이어받은 자리가 한계 밖이면 그 자리까지다.
      orbit.maxDistance = Math.max(farthest, radius);
      orbit.maxPolarAngle = Math.max(Math.PI * lowest, phi);
      orbit.minPolarAngle = Math.min(Math.PI * steepest, phi);
      close.userData.mapAerial = aerial;
      // 전투나 비행에서 이어받은 화각은 다음 구도를 잡을 때까지만 쓴다.
      lens = camera.fov;
      handed = true;
      close.fov = lens;
      close.updateProjectionMatrix();
    },
    dispose() {
      orbit.dispose();
      forgetFingers();
    },
    reset,
    /** A fixed vertical field of view for the close camera (a photograph's lens), or the usual one with no value. */
    lens(degrees) {
      lens = degrees ?? undefined;
      handed = false;
      close.fov = lens ?? usual();
      close.updateProjectionMatrix();
      changed();
    },
    resize(width, height) {
      const aspect = width / height;
      const size = board ? Math.max(1560 / aspect, 1040) : span * (aspect < 1 ? .56 : .48);
      Object.assign(overview, { left: -size * aspect, right: size * aspect, top: size, bottom: -size });
      close.aspect = aspect;
      close.fov = lens ?? usual();
      overview.updateProjectionMatrix();
      close.updateProjectionMatrix();
      changed();
    },
    /** Where the camera stands and looks, to open the map again as it was left. */
    get state() {
      const camera = orbit.object;
      return { close: camera === close, target: orbit.target.toArray(), offset: camera.position.clone().sub(orbit.target).toArray(), zoom: camera.zoom };
    },
    restore({ close: near, target, offset, zoom }) {
      streetView = undefined;
      view(near ? close : overview, new THREE.Vector3(...target), new THREE.Vector3(...offset), zoom);
    },
    /** Looks from above at another neighbourhood, keeping the angle and the enlargement. `region`: a picked region, where reset() returns from now on. */
    moveTo([x, z], region = false) {
      streetView = undefined;
      const offset = overview.position.clone().sub(overviewTarget);
      const target = new THREE.Vector3(x, Math.max(11, ground(x, z)), z);
      if (region) center.copy(target);
      view(overview, target, orbit.object === overview ? offset : overviewOffset, orbit.object === overview ? overview.zoom : narrow ? 1.12 : 1);
    },
    focus(place, preset) {
      streetView = preset;
      const offset = overview.position.clone().sub(overviewTarget);
      const target = new THREE.Vector3(place.point[0], place.baseY + 2, place.point[1]);
      view(overview, target, offset, Math.max(overview.zoom, narrow ? 2.05 : 2.35));
    },
    zoom(factor) {
      land();
      const camera = orbit.object;
      if (camera === close) {
        // 휠과 두 손가락처럼 보는 곳까지의 거리를 바꾼다.
        const away = close.position.clone().sub(orbit.target), far = away.length();
        close.position.copy(orbit.target).addScaledVector(away, THREE.MathUtils.clamp(far / factor, orbit.minDistance, orbit.maxDistance) / far);
        orbit.update();
      } else {
        camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, orbit.minZoom, orbit.maxZoom);
        camera.updateProjectionMatrix();
      }
      changed();
    },
    detailView() {
      if (streetView) {
        const target = new THREE.Vector3(...streetView.target);
        const offset = new THREE.Vector3(...streetView.eye).sub(target);
        view(close, target, offset, 1, streetView.exact ? 'exact' : true);
      } else {
        const found = shot?.(orbit.target), target = found ? new THREE.Vector3(...found.target) : orbit.target.clone();
        const offset = found ? new THREE.Vector3(...found.eye).sub(target) : closeOffset.clone();
        view(close, target, offset, found?.zoom ?? 1);
      }
    },
  };
}
