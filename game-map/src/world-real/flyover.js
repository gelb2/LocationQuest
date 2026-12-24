// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { Box3, CatmullRomCurve3, Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { epsg5186 } from '../mapped/tile-index.js';
import { detailLayer, detailReach, skywardLayer } from './detail-range.js';

export const flightPeriod = 90;
export const flightLead = 7;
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

// 960m 조각의 경계에서 출발하면 거리층이 최대 네 조각에 걸친다.
export function landingArea(frame, { x, z }) {
  return [...new Set([frame.at(x, z), ...frame.around(x, z, detailReach).map(tile => tile.id)])];
}

// 첫 요청 묶음은 가까운 순서로 유지하고 하강 지점과 작전 출발지를 확보한다.
export function openingTiles({ ordered, first }, destinations, slots) {
  const ids = new Set(ordered.slice(0, first).map(([id]) => id));
  for (const id of destinations) ids.add(id);
  // 비행 첫 프레임의 streamFlight가 즉시 요청할 칸까지 로딩 중에 만든다.
  for (let i = first; i < ordered.length && ids.size < slots; i++) {
    const [id, at] = ordered[i];
    if (at > flightLead) break;
    ids.add(id);
  }
  return [...ids];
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

/** 탐색 화면에서 출발을 준비하면 두 카메라가 기존 슬롯을 나눠 쓴다. */
export function landingTiles(index, visible, destination, slots) {
  const keep = new Set(visible.filter(id => index.tiles[id]));
  const ids = new Set();
  for (const id of destination) {
    if (!index.tiles[id] || (keep.size >= slots && !keep.has(id))) continue;
    keep.add(id);
    ids.add(id);
  }
  return [...ids];
}

/** 준비 화면과 실제 하강에서 같은 높이와 시야각을 쓴다. */
export function exploreLanding(camera, target, focus) {
  const back = camera.position.clone().sub(target).setY(0).normalize();
  const position = focus.clone().addScaledVector(back, 270);
  position.y += 300;
  return { position, fov: camera.aspect < 1 ? 57 : 47 };
}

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

/** 같은 프레임에 여러 조각과 모형이 준비돼도 시간은 한 번만 배정한다. */
export function preparationQueue(budget = 4, frame = requestAnimationFrame, now = () => performance.now(), share = 0) {
  const waiting = [];
  let until = 0, scheduled = false, last = 0;
  function resume() {
    const began = now(), gap = began - last;
    last = began;
    // 한 장을 오래 그리는 기기는 그만큼 더 일한다. 장수만 세면 준비가 몇 배로 길어진다.
    until = began + Math.max(budget, gap < 200 ? gap * share : 0);
    do { waiting.shift()(); } while (waiting.length && now() < until);
    if (waiting.length) frame(resume);
    else scheduled = false;
  }
  return work => new Promise((resolve, reject) => {
    if (!waiting.length && now() < until) return resolve(work());
    waiting.push(() => {
      try { resolve(work()); } catch (error) { reject(error); }
    });
    if (!scheduled) { scheduled = true; frame(resume); }
  });
}

/** 마지막 제출까지 끝나야 다음 화면을 연다. GPU를 기다리는 동안에도 로딩은 그린다.
 *  막을 걷을 때 끊기지 않게 하는 기다림이라, 연결이 살아 있으면 늦어도 실패로 치지 않는다.
 *  새 결과가 없으면 끝나는 준비(`whileLoading`) 안에서는 `waiting`으로 아직 기다리는 중임을 알린다. */
export async function waitForUploads(gl, signal, frame = requestAnimationFrame, waiting) {
  signal?.throwIfAborted();
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) throw new Error('GPU 준비 확인을 시작할 수 없습니다.');
  try {
    gl.flush();
    for (;;) {
      signal?.throwIfAborted();
      if (gl.isContextLost()) throw new Error('GPU 준비 중 그래픽 연결이 끊겼습니다.');
      const state = gl.clientWaitSync(fence, 0, 0);
      if (state === gl.CONDITION_SATISFIED || state === gl.ALREADY_SIGNALED) return;
      if (state !== gl.TIMEOUT_EXPIRED) throw new Error('GPU 준비를 확인하지 못했습니다.');
      waiting?.();
      await new Promise(frame);
    }
  } finally { gl.deleteSync(fence); }
}

/** three가 로그에만 남기는 셰이더 오류도 첫 화면의 실패로 전달한다. */
export async function checkedPreparation(renderer, prepare) {
  const { debug } = renderer, previous = debug.onShaderError;
  let shaderError;
  const failed = (gl, program, vert, frag) => {
    shaderError ??= new Error('지도 3D 재질을 컴파일할 수 없습니다.', {
      cause: [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vert), gl.getShaderInfoLog(frag)]
        .filter(Boolean).join('\n'),
    });
    previous?.(gl, program, vert, frag);
  };
  debug.onShaderError = failed;
  try {
    const result = await prepare();
    if (shaderError) throw shaderError;
    return result;
  } finally {
    if (debug.onShaderError === failed) debug.onShaderError = previous;
  }
}
