// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';
import { copyDepth } from './depth-target.js';
import { shadowAppender } from './shadow-append.js';
import { eyeAway, eyeFurthest, joinEye, mostEyes, seat } from './shadow-seat.js';
import { stageEye } from './stage-pick.js';

/** Turns the shadow camera to the ground of `view`. */
export function fitShadow(shadow, { bias, normalBias, ...box }) {
  Object.assign(shadow.camera, box);
  shadow.camera.updateProjectionMatrix();
  Object.assign(shadow, { bias, normalBias });
}

/** 갈아 끼운 지도의 수에서 눈이 움직여 다시 구운 것(`strode`)을 뺀다. 내려선 뒤의 첫 지도를 다 그렸는지는 지도가 부탁한 것만으로 가린다. */
const steppedMaps = sun => (sun.userData.stepped ?? 0) - (sun.userData.strode ?? 0);

/** 땅에서 보는 눈인가. 위에서 볼 때는 끝을 눈에서 재지 않는다. */
const standing = camera => camera?.isPerspectiveCamera === true && !camera.userData.mapAerial && !camera.userData.flightPreparation;
/** 첫 화면의 하늘에서 내려온 지도는 그림자 지도를 네 조각으로 나눠 그린다. 전투에서는 내려선 뒤 한 장을 다 그릴 때까지만 그렇게 한다.
 * 그 뒤로도 나누면 부술 때마다 네 장씩 다시 그려, 거의 두 장에 한 장꼴로 서 있는 것의 그림자가 나간다. */
export function landingShadow(sun) {
  let landed;
  return { land() { landed = steppedMaps(sun); }, staged: fighting => landed !== undefined && !(fighting && steppedMaps(sun) > landed) };
}

/** Draws the sun's shadow map for a new place of the sun a square at a time, one square a frame, beside the map in use,
 * and puts it in place whole. Until then the map in use keeps the camera it was drawn with: the battle draws its units into it. `side` squares along each edge; `make` makes a shadow map of a size, ready to draw into.
 * 지도마다 기준 눈(shadow-seat.js)을 하나 쥔다. 네 조각은 다음 눈으로 고르고, 쓰고 있는 지도의 눈은 갈아 끼우는 순간에만 바뀐다. 눈이 여유를 넘으면 그 장에 지금 눈을 더하고, 새로 끝 안에 든 칸만 쓰고 있는 지도에 덧붙인다. */
export function shadowSteps(renderer, scene, sun, side, make) {
  const { shadowMap } = renderer, draw = shadowMap.render, { shadow } = sun;
  const square = new THREE.DirectionalLight(), from = new THREE.Vector3();
  // What three.js asks of a light when it places a shadow camera.
  const place = { matrixWorld: new THREE.Matrix4(), target: { matrixWorld: new THREE.Matrix4() } };
  square.castShadow = true;
  let whole, view, at = 0, steps = 0, turn = false, texels;
  /** 눈 때문에 굽는 지도의 범위. 쓰고 있는 지도의 것을 옮겨 적는다. `striding` 은 지금 그런 지도를 굽는지다. */
  const same = { left: 0, right: 0, top: 0, bottom: 0, near: 0, far: 0, bias: 0, normalBias: 0 }, append = shadowAppender(renderer, scene, sun, draw);
  let used = seat(), coming = seat(), striding = false;

  /** 본 화면의 눈을 `from` 에 적는다. 건카메라가 그리는 장에 굽더라도 눈은 본 화면의 것이다. */
  function look(camera) { const { camera: main } = stageEye(); return from.setFromMatrixPosition((standing(main) ? main : camera).matrixWorld); }
  /** 지금 눈이 쓰고 있는 지도의 여유를 넘었는가. 넘었으면 지도에 없는 칸이 끝 안에 들었을 수 있다. */
  const strays = camera => eyeAway(used, look(camera)) > used.room;
  /** 본 화면을 보며 땅에서 움직이는 카메라인가. 건카메라와 재질을 준비하는 카메라는 지도를 바꾸지 않는다. */
  const walks = camera => camera === stageEye().camera && standing(camera) && !camera.userData.seoulFlight;
  /** 새 지도의 `eye` 를 카메라의 자리에 둔다. 더한 눈은 비운다. */
  function sit(eye, camera, reach) {
    eye.on = standing(camera); eye.room = Infinity;
    eye.count = eye.meshes.length = 0;
    eye.east = sun.target.position.x; eye.south = sun.target.position.z; eye.reach = reach;
    if (!eye.on) return;
    look(camera);
    eye.x = from.x; eye.y = from.y; eye.z = from.z;
  }
  /** 반폭 `reach` 로 지금 놓을 지도가 쓰고 있는 지도와 같은 자리인가. */
  const stays = reach => used.east === sun.target.position.x && used.south === sun.target.position.z && used.reach === reach;
  /** 쓰고 있는 지도를 한 번에 다시 굽기 바로 앞이다. 지도의 자리가 그대로이면 기준 눈과 더한 눈도 그대로 둔다. 그래야 그사이 네모만 다시 그리거나 덧붙인 지도와 같은 칸을 고른다. 눈이 여유를 넘었으면 지금 눈도 더한다.
   * 지금 눈에서 가장 큰 칸의 폭(`reach.cell`, 64m)보다 먼 눈이 하나라도 있으면 지금 눈으로 새로 시작한다. 그 눈의 둘레까지 담으면 끝을 그 거리만큼 넘긴다. `room` 은 뺀 칸이 없으면 끝이 없어 이 거리로 쓰지 않는다. */
  function settle(camera) {
    const { right } = shadow.camera, samePlace = used.on && standing(camera) && stays(right);
    if (samePlace && eyeFurthest(used, look(camera)) <= stageEye().rules.reach.cell && (eyeAway(used, from) <= used.room || joinEye(used, from))) { used.room = Infinity; used.meshes.length = 0; }
    else sit(used, camera, right);
    shadow.camera.userData.eye = used.on ? used : undefined;
  }
  /** 지금 눈을 더하고, 끝 안에 새로 든 칸만 덧붙인다. 전투는 유닛 밑에 둔 깊이 사본(`userData.still`, battle/shadow.js)에 그려야 다음 장에도 남는다. 지도를 이 장에 새로 구웠으면 전투가 곧 사본으로 옮기므로 지도에 그린다. */
  function add(baked) {
    if (!joinEye(used, from)) return;
    const { still, recast } = sun.userData, under = !baked && !recast && still?.width === shadow.map.width;
    if (append(under ? still : shadow.map, used, stageEye().camera) && under) sun.userData.added = true;
  }
  function stop() { steps = 0; striding = false; sun.userData.casting = false; }
  function begin(next) {
    view = next;
    size();
    place.target.matrixWorld.makeTranslation(sun.target.position);
    at = 0;
    steps = side * side;
    // 그리는 동안 부서진 것은 갈아 끼운 뒤에 다시 지운다(battle/shadow-patch.js).
    sun.userData.casting = true;
  }
  /** 쓰고 있는 지도와 같은 자리에서 눈만 바꾼 지도를 굽기 시작한다. 해가 그사이 조금 돌았어도 빛의 자리는 쓰고 있는 지도의 것이다. */
  function stride() {
    const { left, right, top, bottom, near, far, position } = shadow.camera;
    same.left = left; same.right = right; same.top = top; same.bottom = bottom; same.near = near; same.far = far;
    same.bias = shadow.bias; same.normalBias = shadow.normalBias;
    place.matrixWorld.makeTranslation(position);
    begin(same);
    striding = true;
  }
  function counted() {
    sun.userData.stepped = (sun.userData.stepped ?? 0) + 1;
    if (striding) sun.userData.strode = (sun.userData.strode ?? 0) + 1;
  }

  function size() {
    if (texels === shadow.map.width) return;
    texels = shadow.map.width;
    whole?.dispose();
    square.shadow.map?.dispose();
    whole = make(texels);
    square.shadow.mapSize.setScalar(texels / side);
    square.shadow.map = make(texels / side);
  }

  function step(camera) {
    const own = square.shadow.camera, x = at % side, y = Math.floor(at / side);
    if (!at) {
      sit(coming, camera, view.right);
      own.userData.eye = coming.on ? coming : undefined;
    }
    const width = (view.right - view.left) / side, height = (view.top - view.bottom) / side;
    Object.assign(own, { left: view.left + width * x, right: view.left + width * (x + 1), bottom: view.bottom + height * y, top: view.bottom + height * (y + 1), near: view.near, far: view.far });
    own.layers.mask = shadow.camera.layers.mask;
    own.updateProjectionMatrix();
    square.matrixWorld.copy(place.matrixWorld);
    square.target.matrixWorld.copy(place.target.matrixWorld);
    shadowMap.needsUpdate = true;
    draw.call(shadowMap, [square], scene, camera);
    copyDepth(renderer, square.shadow.map, whole, x * texels / side, y * texels / side);
    if (++at < steps) return;
    copyDepth(renderer, whole, shadow.map);
    fitShadow(shadow, view);
    shadow.updateMatrices(place);
    const last = used;
    used = coming; coming = last;
    // 물러난 지도의 목록이 떠난 조각의 메시를 붙들지 않게 한다.
    coming.meshes.length = 0; own.userData.eye = undefined;
    shadow.camera.userData.eye = used.on ? used : undefined;
    // The battle keeps its own copy of the map under its units (battle/shadow.js).
    sun.userData.recast = true;
    counted();
    stop();
  }

  // Inside the picture's own call for shadows three.js has its state ready for the casters.
  shadowMap.render = (lights, root, camera) => {
    // 부서진 자리의 네모(battle/shadow.js)는 해가 아닌 제 빛으로 부른다. 쓰고 있는 지도의 눈을 그대로 읽는다.
    if (root !== scene || !lights.includes(sun)) { draw.call(shadowMap, lights, root, camera); return; }
    const walking = walks(camera);
    // 더한 눈의 자리가 다 찼다. 이 장에 한 번 통째로 굽고 새로 센다. 지도가 다른 자리로 옮겨 가며 나눠 굽는 중이면 그것을 기다린다.
    if (walking && !shadowMap.needsUpdate && used.on && used.count === mostEyes && (!steps || stays(view.right)) && strays(camera)) {
      striding = true;
      counted();
      stop();
      shadowMap.needsUpdate = sun.userData.recast = true;
    }
    const baked = shadowMap.needsUpdate;
    if (baked) settle(camera);
    draw.call(shadowMap, lights, root, camera);
    // 위에서 보며 구운 지도에는 눈이 없다. 땅에 내려서면 같은 자리의 지도를 눈에 맞춰 한 번 나눠 굽는다.
    const strides = walking && !steps && used.on === false, squares = strides || turn && steps > 0;
    if (!squares && !(walking && used.on && strays(camera))) return;
    // Making or copying a depth picture leaves no target bound: the picture being drawn takes its own back.
    const target = renderer.getRenderTarget();
    try {
      if (strides) stride();
      if (turn && steps) { turn = false; step(camera); }
      // 조각을 굽는 사이에도 눈은 움직인다. 막 갈아 끼운 지도도 이 장의 눈에 맞춘다.
      if (walking && used.on && strays(camera)) add(baked);
    } finally { renderer.setRenderTarget(target); }
  };

  return {
    get busy() { return steps > 0; },
    /** The sun stands at `position`, looking at its target as it is now, and draws the ground of `next`. */
    start(position, next) {
      place.matrixWorld.makeTranslation(from.copy(position));
      striding = false;
      begin(next);
    },
    /** Lets the next picture draw one square. */
    next() { turn = true; },
    /** The whole map is about to be drawn at once. */
    stop,
    dispose() {
      shadowMap.render = draw;
      shadow.camera.userData.eye = square.shadow.camera.userData.eye = undefined;
      used.meshes.length = coming.meshes.length = 0;
      whole?.dispose();
      square.shadow.dispose();
    },
  };
}
