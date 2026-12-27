// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { PerspectiveCamera, Vector3 } from 'three';
import { detailLayer, detailReach, skywardLayer } from './detail-range.js';
import { sceneSeconds } from './scene-tour.js';

const radians = Math.PI / 180;
/** 내려다보는 카메라의 세로 화각(16:9 화면, 도). */
const overheadFov = 30;

/** 첫 화면이 차례로 내려다보는 구도. `at` 은 화면 가운데의 땅(경도, 위도, 높이 m), `yaw` 는 보는 방향(북 0, 동 90), `pitch` 는 내려다보는 각, `reach` 는 눈에서 그 땅까지의 거리(m)다.
 * 한 구도를 훑는 동안 앞으로 `ahead` m, 오른쪽으로 `right` m 를 고르게 미끄러지고 `turn` 도를 돈다. 지평선이 들지 않는다.
 * 첫 구도의 출발은 시작 그림(public/entry/seoul*.webp)을 찍은 자세와 같다. 로딩이 끝나면 그 그림과 지도를 겹쳐 바꾼다.
 * 여섯 구도에 드는 조각은 모두 로딩에서 짓는 일곱(시청 둘레 여섯과 을지로3가 출발지의 앞길 하나) 안에 있다. 구도를 더하거나 옮기면 scene-tour.test.js 가 그 조각을 다시 센다. */
export const openingScenes = Object.freeze([
  { name: '서울시청과 덕수궁', at: [126.977001, 37.566267, 35], yaw: 32.5, pitch: 36, reach: 850, ahead: 40, right: -130, turn: 5 },
  { name: '경복궁과 삼청동', at: [126.9788, 37.5789, 40], yaw: 25, pitch: 54, reach: 620, ahead: 140, right: 0, turn: 5 },
  { name: '명동', at: [126.9852, 37.5624, 40], yaw: 60, pitch: 50, reach: 660, ahead: 40, right: 130, turn: -5 },
  { name: '청계천과 을지로', at: [126.992, 37.5678, 35], yaw: 290, pitch: 54, reach: 620, ahead: 150, right: 20, turn: 5 },
  { name: '경희궁과 새문안로', at: [126.9707, 37.5707, 45], yaw: 335, pitch: 52, reach: 640, ahead: 40, right: 130, turn: 5 },
  { name: '탑골공원과 익선동', at: [126.99, 37.5728, 35], yaw: 0, pitch: 58, reach: 610, ahead: 40, right: -140, turn: 5 },
]);

/** 구도를 `part`(0~1) 만큼 훑은 때의 눈과 겨눈 땅. `spot` 은 가운데 땅의 자리({ x, y, z })다. */
export function flightPose(scene, part, spot, eye, target) {
  const way = part - .5, base = scene.yaw * radians, yaw = base + scene.turn * radians * way, pitch = scene.pitch * radians;
  const sine = Math.sin(base), cosine = Math.cos(base), back = scene.reach * Math.cos(pitch);
  target.set(spot.x + (sine * scene.ahead + cosine * scene.right) * way, spot.y, spot.z + (sine * scene.right - cosine * scene.ahead) * way);
  eye.set(target.x - Math.sin(yaw) * back, target.y + scene.reach * Math.sin(pitch), target.z + Math.cos(yaw) * back);
}

/** 높은 데서 내려다보는 카메라. 그림은 탐색을 위에서 볼 때와 같다. */
export function overheadCamera() {
  const camera = new PerspectiveCamera(overheadFov, 16 / 9, 2, 24000), target = new Vector3();
  Object.assign(camera.userData, { seoulFlight: true, mapAerial: true });
  for (const layer of [detailLayer, skywardLayer]) camera.layers.enable(layer);
  return {
    camera, target,
    pose(scene, part, spot) {
      flightPose(scene, part, spot, camera.position, target);
      camera.lookAt(target);
      camera.updateMatrixWorld();
    },
    resize(width, height) {
      camera.aspect = width / height;
      // 16:9보다 넓은 화면은 위아래를 줄여 옆으로 더 보이지 않게 한다.
      camera.fov = 2 / radians * Math.atan(Math.tan(overheadFov / 2 * radians) * Math.min(1, 16 / 9 / camera.aspect));
      camera.updateProjectionMatrix();
    },
  };
}

// 건물은 이 높이까지 서 있다고 본다(m). 화면 아래로 벗어난 땅에 선 건물도 지붕은 보인다.
export const standing = 160;
const across = [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1], down = [-1, -.6, -.2, .2, .6, 1];

/** 구도 하나를 훑는 동안 화면에 드는 조각. `pose(part)` 는 카메라를 그때로 옮긴다. */
export function sceneTiles({ camera }, frame, pose) {
  const ids = new Set(), ray = new Vector3();
  for (let part = 0; part <= 1; part += 1 / 8) {
    pose(part);
    for (const right of across) for (const up of down) {
      ray.set(right, up, .5).unproject(camera).sub(camera.position);
      if (ray.y >= 0) throw new Error('첫 화면에 지평선이 듭니다.');
      for (const height of [0, standing]) {
        const far = (height - camera.position.y) / ray.y;
        ids.add(frame.at(camera.position.x + ray.x * far, camera.position.z + ray.z * far));
      }
    }
  }
  return ids;
}

/** 구도들을 훑는 동안 화면에 드는 조각. 첫 구도의 가운데 땅에서 가까운 것부터다. 모두 로딩에서 짓는다. */
export function flightTiles(flight, frame) {
  const { target, at, count, tilesOf } = flight, ids = new Set();
  for (let which = 0; which < count; which++) for (const id of tilesOf(which)) ids.add(id);
  at(0);
  const away = id => { const [x, z] = frame.middle(id); return Math.hypot(x - target.x, z - target.z); };
  return [...ids].sort((a, b) => away(a) - away(b));
}

// 960m 조각의 경계에서 출발하면 거리층이 최대 네 조각에 걸친다.
export function landingArea(frame, { x, z }) {
  return [...new Set([frame.at(x, z), ...frame.around(x, z, detailReach).map(tile => tile.id)])];
}

/** 로딩에서 짓는 조각. 화면에 드는 조각이 먼저고 내려앉을 자리와 작전 출발지가 뒤를 잇는다. */
export const openingTiles = (seen, destinations) => [...new Set([...seen, ...destinations])];

export function makeFlyover(frame, scenes = openingScenes) {
  const overhead = overheadCamera(), { camera, target, resize } = overhead;
  const spots = scenes.map(({ at: [lon, lat, y] }) => { const [x, z] = frame.point(lon, lat); return { x, y, z }; });
  const show = (which, seconds) => overhead.pose(scenes[which], seconds / sceneSeconds, spots[which]);
  /** 첫 구도부터 차례로 다 이어 본 시각(초)의 자세. */
  function at(seconds) {
    const turn = Math.floor(seconds / sceneSeconds);
    show(turn % scenes.length, seconds - turn * sceneSeconds);
  }
  at(0);
  return {
    camera, target, resize, at, show, count: scenes.length,
    /** 지금 화면 크기에서 그 구도에 드는 조각. */
    tilesOf: which => [...sceneTiles(overhead, frame, part => show(which, part * sceneSeconds))],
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

export function flightDescent(camera, target, end, focus) {
  const from = camera.position.clone(), look = target.clone(), fov = camera.fov;
  return elapsed => {
    const part = Math.min(1, elapsed / descentMs), eased = part * part * (3 - 2 * part);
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
