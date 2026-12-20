import { PerspectiveCamera, Vector3 } from 'three';
import { detailLayer, skywardLayer } from './detail-range.js';

export const flightPeriod = 90;
const center = [126.986, 37.511];

export function flightPose(seconds, x, z, eye, target) {
  const a = Math.PI * 2 * seconds / flightPeriod - Math.PI / 2;
  const dx = 1680 * Math.cos(a), dz = 1050 * Math.cos(2 * a);
  const length = Math.hypot(dx, dz), east = dx / length, south = dz / length;
  const rise = Math.cos(seconds * .42), side = 95 * Math.sin(seconds * .42);
  const along = 330 + 105 * rise;
  x += 1680 * Math.sin(a);
  z += 525 * Math.sin(2 * a);
  eye.set(x - along * east - side * south, 625 + 275 * rise, z - along * south + side * east);
  const ahead = 1130 + 170 * rise;
  target.set(x + ahead * east, 30, z + ahead * south);
}

export function makeFlyover(frame) {
  const [x, z] = frame.point(...center);
  const camera = new PerspectiveCamera(53, 1, 2, 12000), target = new Vector3();
  for (const layer of [detailLayer, skywardLayer]) camera.layers.enable(layer);
  function at(seconds) {
    flightPose(seconds, x, z, camera.position, target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  at(0);
  return {
    camera, target, at,
    resize(width, height) {
      const aspect = width / height, poster = width <= 720 && aspect < 1 ? 540 / 1170 : 1920 / 1080;
      camera.aspect = aspect;
      camera.fov = 360 / Math.PI * Math.atan(Math.tan(53 * Math.PI / 360) * Math.min(1, poster / aspect));
      camera.updateProjectionMatrix();
    },
  };
}
