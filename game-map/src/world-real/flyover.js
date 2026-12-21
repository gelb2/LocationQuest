// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { Box3, CatmullRomCurve3, Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { epsg5186 } from '../mapped/tile-index.js';
import { detailLayer, skywardLayer } from './detail-range.js';

export const flightPeriod = 90;
const flightCenter = [126.986, 37.525];
const [east, north] = epsg5186(...flightCenter);
const tau = 2 * Math.PI;
const stops = [
  // 63빌딩, 여의도, 북한산, N서울타워, 성수대교, 롯데월드타워, 잠실대교, 반포대교.
  [[126.965, 37.512], [126.9402, 37.5199, 115]],
  [[126.937, 37.513], [126.925, 37.531, 68]],
  [[126.948, 37.542], [126.979, 37.642, 590]],
  [[126.998, 37.527], [126.9882, 37.5512, 334]],
  [[127.016, 37.510], [127.0352, 37.5383, 23]],
  [[127.082, 37.532], [127.102679, 37.512554, 260]],
  [[127.105, 37.537], [127.0916, 37.5248, 21]],
  [[126.998, 37.527], [126.997, 37.515, 13]],
];
const swayAt = seconds => tau * 6 * seconds / flightPeriod + .91;
const heightAt = seconds => 625 + 275 * Math.cos(swayAt(seconds));
const local = ([lon, lat]) => {
  const [x, n] = epsg5186(lon, lat);
  return new Vector3(x - east, 0, north - n);
};
const route = new CatmullRomCurve3(stops.map(([eye]) => local(eye)), true, 'catmullrom', .46);
const aim = stops.map(([, place], i) => {
  const point = local(place).sub(route.points[i]), height = heightAt(i * flightPeriod / stops.length);
  return [Math.atan2(point.x, point.z), Math.atan2(place[2] - height, Math.hypot(point.x, point.z))];
});
const turnFrom = (angle, from) => from + Math.atan2(Math.sin(angle - from), Math.cos(angle - from));
function glide(a, b, c, d, t) {
  return b + t * (.5 * (c - a) + t * (a - 2.5 * b + 2 * c - .5 * d + t * (.5 * (d - a) + 1.5 * (b - c))));
}
const at = i => aim[(i + aim.length) % aim.length];

export function flightPose(seconds, x, z, eye, target) {
  const cycle = ((seconds % flightPeriod) + flightPeriod) % flightPeriod / flightPeriod;
  const part = cycle * aim.length, i = Math.floor(part), t = part - i;
  const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
  const next = turnFrom(c[0], b[0]);
  const yaw = glide(turnFrom(a[0], b[0]), b[0], next, turnFrom(d[0], next), t);
  const pitch = glide(a[1], b[1], c[1], d[1], t);
  route.getPoint(cycle, eye);
  const eastward = Math.sin(yaw), southward = Math.cos(yaw);
  const side = 48 * Math.sin(swayAt(seconds));
  eye.x += x + side * southward;
  eye.y = heightAt(seconds);
  eye.z += z - side * eastward;
  const reach = 2350 + 90 * Math.cos(swayAt(seconds));
  target.set(eye.x + reach * eastward, eye.y + reach * Math.tan(pitch), eye.z + reach * southward);
}

/** The tiles in the order they first appear. The far layer covers the rest. */
export function flightTiles(flight, frame) {
  const arrivals = new Map(), box = new Box3(), matrix = new Matrix4(), view = new Frustum();
  const { camera, target, at } = flight;
  for (let seconds = 0; seconds < flightPeriod; seconds += 1.5) {
    at(seconds);
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const part of [.45, 1]) {
      const x = camera.position.x + (target.x - camera.position.x) * part;
      const z = camera.position.z + (target.z - camera.position.z) * part;
      // The opening skyline and the summit span several visible squares.
      let count = seconds === 0 || seconds === 34.5 ? 4 : 1;
      for (const { id } of frame.around(x, z, 680)) {
        const [mx, mz] = frame.middle(id), { half } = frame;
        box.min.set(mx - half, -10, mz - half);
        box.max.set(mx + half, 550, mz + half);
        if (!view.intersectsBox(box)) continue;
        if (!arrivals.has(id)) arrivals.set(id, seconds);
        if (--count === 0) break;
      }
    }
  }
  at(0);
  const distance = ([id]) => {
    const [x, z] = frame.middle(id);
    return (x - camera.position.x) ** 2 + (z - camera.position.z) ** 2;
  };
  const ordered = [...arrivals].sort((a, b) => a[1] - b[1] || (a[1] === 0 ? distance(a) - distance(b) : 0));
  const first = Math.min(camera.aspect < 1 ? 4 : 6, ordered.length);
  const subject = frame.at(target.x, target.z);
  const atSubject = ordered.findIndex(([id, seconds]) => id === subject && seconds === 0);
  // The narrow view still opens on the actual landmark.
  if (atSubject >= first) ordered.splice(first - 1, 0, ...ordered.splice(atSubject, 1));
  return { ordered, first };
}

export function makeFlyover(frame) {
  const [x, z] = frame.point(...flightCenter);
  const camera = new PerspectiveCamera(53, 1, 2, 24000), target = new Vector3();
  camera.userData.seoulFlight = true;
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

export const descentMs = 2200;

export function flightDescent(camera, target, end, focus, duration = descentMs) {
  const from = camera.position.clone(), look = target.clone(), fov = camera.fov;
  return elapsed => {
    const part = Math.min(1, elapsed / duration), eased = part * part * (3 - 2 * part);
    camera.position.lerpVectors(from, end.position, eased);
    target.lerpVectors(look, focus, eased);
    camera.fov = fov + (end.fov - fov) * eased;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return part === 1;
  };
}
