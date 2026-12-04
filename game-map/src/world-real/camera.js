import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { detailLayer } from './detail-range.js';

const overviewOffset = new THREE.Vector3(540, 650, 600);
const roofClearance = 3.6;
const closeOffset = new THREE.Vector3(34, 14, 49);

export function mappedCamera(canvas, bounds, { compact, reduced, ground, peak = 0, changed, roofAt = () => -Infinity, facing = () => [] }) {
  const [west, north, east, south] = bounds;
  const center = new THREE.Vector3((west + east) / 2, 0, (north + south) / 2);
  center.y = Math.max(11, ground(center.x, center.z));
  const lower = new THREE.Vector3(west, -3, north);
  const upper = new THREE.Vector3(east, 90 + peak, south);
  const clamped = new THREE.Vector3();
  const overviewTarget = center.clone();
  const span = Math.max(east - west, south - north);
  const overview = new THREE.OrthographicCamera(-1, 1, 1, -1, -3000, 7000);
  const close = new THREE.PerspectiveCamera(47, 1, .8, 9500);
  overview.layers.enable(detailLayer);
  close.layers.enable(detailLayer);
  let streetView;
  const orbit = new OrbitControls(overview, canvas);
  orbit.enableDamping = !reduced;
  orbit.dampingFactor = .125;
  orbit.minZoom = .75;
  orbit.maxZoom = 7;
  orbit.minDistance = 24;
  orbit.maxDistance = 440;
  // A place marked inside a building is seen through that building's own roof.
  function hidden(position, sight = orbit.target) {
    const { x: ownX, y: ownY, z: ownZ } = position;
    if ([[2, 2], [2, -2], [-2, 2], [-2, -2]].some(([dx, dz]) => ownY < roofAt(ownX + dx, ownZ + dz) + roofClearance)) return true;
    let outside = false;
    for (let part = .1; part <= 1; part += .02) {
      const [x, y, z] = ['x', 'y', 'z'].map(key => sight[key] + (position[key] - sight[key]) * part);
      const below = y < roofAt(x, z) + (part > .6 ? roofClearance : 2.4);
      if (below && outside) return true;
      outside ||= !below;
    }
    return false;
  }

  orbit.addEventListener('change', () => {
    clamped.copy(orbit.target).clamp(lower, upper).sub(orbit.target);
    orbit.target.add(clamped);
    orbit.object.position.add(clamped);
    if (orbit.object === overview) overviewTarget.copy(orbit.target);
    if (orbit.object === close && !streetView) {
      const { position } = close;
      const reach = position.clone().sub(orbit.target);
      for (let lift = 0; lift < 26 && hidden(position); lift += 1) position.y += 1;
      if (hidden(position)) {
        for (let part = 1; part > .25; part -= .05) {
          position.copy(orbit.target).addScaledVector(reach, part);
          if (!hidden(position)) break;
        }
      }
      position.y = Math.max(position.y, ground(position.x, position.z) + 3);
    }
    changed();
  });

  function view(camera, target, offset, zoom, street = false) {
    orbit.object = camera;
    orbit.maxPolarAngle = Math.PI * (street ? .63 : camera === close ? .485 : .42);
    orbit.minPolarAngle = Math.PI * .08;
    orbit.target.copy(target);
    camera.position.copy(target).add(offset);
    if (camera === close && !street) {
      const { x, y, z } = camera.position;
      camera.position.y = Math.max(y, ground(x, z) + 7);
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
    view(overview, center, overviewOffset, compact ? 1.12 : 1);
  }

  return {
    get camera() { return orbit.object; },
    update() { orbit.update(); },
    dispose() { orbit.dispose(); },
    reset,
    resize(width, height) {
      const aspect = width / height;
      const size = span * (aspect < 1 ? .56 : .48);
      Object.assign(overview, { left: -size * aspect, right: size * aspect, top: size, bottom: -size });
      close.aspect = aspect;
      close.fov = aspect < 1 ? 57 : 47;
      overview.updateProjectionMatrix();
      close.updateProjectionMatrix();
      changed();
    },
    focus(place, preset) {
      streetView = preset;
      const offset = overview.position.clone().sub(overviewTarget);
      const target = new THREE.Vector3(place.point[0], place.baseY + 2, place.point[1]);
      view(overview, target, offset, Math.max(overview.zoom, compact ? 2.05 : 2.35));
    },
    zoom(factor) {
      const camera = orbit.object;
      const limits = camera === close ? [.8, 2.5] : [orbit.minZoom, orbit.maxZoom];
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, ...limits);
      camera.updateProjectionMatrix();
      changed();
    },
    detailView() {
      if (streetView) {
        const target = new THREE.Vector3(...streetView.target);
        const offset = new THREE.Vector3(...streetView.eye).sub(target);
        view(close, target, offset, 1, true);
      } else {
        // Of all directions, take the one that needs the least extra height to see the place and its sides. The usual one wins a tie.
        const target = orbit.target.clone(), offset = new THREE.Vector3(), probe = new THREE.Vector3();
        let least = Infinity;
        for (const turn of [...facing(target).map(angle => angle - Math.atan2(closeOffset.x, closeOffset.z)), 0, .4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.5, -2.5, Math.PI]) {
          probe.copy(closeOffset).applyAxisAngle(orbit.object.up, turn).add(target);
          let lift = 0;
          while (lift < Math.min(least, 48) && hidden(probe)) {
            probe.y += 2;
            lift += 2;
          }
          // What stands on both sides of the place should be seen as well.
          const side = new THREE.Vector3(probe.z - target.z, 0, target.x - probe.x).setLength(15);
          for (const end of [side, side.clone().negate()]) if (lift < least && hidden(probe, end.add(target))) lift += 5;
          if (lift >= least) continue;
          least = lift;
          offset.copy(probe).sub(target);
          if (!lift) break;
        }
        view(close, target, offset, 1);
      }
    },
  };
}
