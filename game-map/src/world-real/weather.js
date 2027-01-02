import * as THREE from 'three';
import { onSeason, seasonUniform } from './season.js';
import { onSky, skyNow } from './sky-state.js';
import { markMoving } from './static-cache.js';

/**
 * What falls through the air around the eye: cherry petals in spring, leaves in autumn, snow in winter; nothing in summer.
 * In rain it is streaks of rain, and snow in winter.
 * One draw of points in a box that moves with the eye; each point falls and drifts in the shader, and only the list of columns in view is written when it changes.
 * The counts of petals and leaves are those of the reference diorama's air (176, 86); the flakes, sizes and colours are display estimates.
 * Seen from above the box around the eye would be one clump in the middle of the picture, so there the points fall over the whole picture instead.
 */
const kinds = [
  { count: 176, size: .09, fall: .55, drift: 1.1, color: '#f3c9d5' },
  null,
  { count: 86, size: .14, fall: .9, drift: .9, color: '#c7712f' },
  { count: 1600, size: .085, fall: 1.1, drift: .35, color: '#eef2f7' },
  // 비. `streak` 는 점에서 남기는 가는 줄의 폭(점 크기에 견준 몫)이다.
  { count: 1600, size: .34, fall: 9, drift: .05, color: '#b7c6d6', streak: .07 },
];
const rain = 4;
/** 지금 공중에 내리는 것의 번호. 비가 오면 겨울에는 눈이, 다른 철에는 비가 내린다. */
const falling = () => skyNow() === 'rain' && seasonUniform.value !== 3 ? rain : seasonUniform.value;
const picture = new THREE.Vector2();
const box = 60, most = Math.max(...kinds.filter(Boolean).map(kind => kind.count));
/** The box is `grid` by `grid` columns on the ground, each `column` m wide. */
const grid = 8, column = box / grid;

/** The first `count` points in the order of their columns, and where each column starts. */
function columnsOf(seeds, count) {
  const at = i => Math.floor(seeds[i * 3] * grid) * grid + Math.floor(seeds[i * 3 + 2] * grid), order = Array.from({ length: count }, (_, i) => i).sort((a, b) => at(a) - at(b) || a - b), starts = new Uint16Array(grid * grid + 1);
  for (const i of order) starts[at(i) + 1]++;
  for (let i = 0; i < grid * grid; i++) starts[i + 1] += starts[i];
  return { order: Uint16Array.from(order), starts };
}
/** Where a stretch of `width` m that starts at `low` falls in the box around the eye. One that crosses the edge comes back on the other side. */
function wrapped(low, width, into) {
  const from = low + box / 2 - Math.floor((low + box / 2) / box) * box - box / 2, to = from + width;
  into[0] = from; into[1] = Math.min(to, box / 2); into[2] = -box / 2; into[3] = to - box;
  return to > box / 2 ? 2 : 1;
}

export function makeWeather() {
  const seeds = new Float32Array(most * 3);
  for (let i = 0; i < most; i++) {
    // A fixed spread of points (golden ratio steps), so the air looks the same each time the map opens.
    seeds.set([(i * .6180339) % 1, (i * .7548777) % 1, (i * .5698403) % 1], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(most), 1).setUsage(THREE.DynamicDrawUsage));
  // The points stay inside the box around the eye.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), box / 2 * Math.sqrt(3) + 1);
  const air = { eye: { value: new THREE.Vector3() }, seconds: { value: 0 }, fall: { value: 1 }, drift: { value: 1 }, streak: { value: 0 }, near: { value: 0 }, sharp: { value: 1 }, wide: { value: 1 } };
  const material = new THREE.PointsMaterial({ size: 1, sizeAttenuation: true, alphaTest: .5, fog: false });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, air);
    shader.vertexShader = 'uniform vec3 eye; uniform float seconds, fall, drift, near, sharp, wide, streak; varying float thin;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      // Each point keeps its place in a ${box} m box that wraps around the eye.
      vec3 drop = position * ${box}. + vec3(sin(seconds * .7 + position.y * 40.) * drift, -seconds * fall * (.7 + .6 * position.z), cos(seconds * .5 + position.x * 30.) * drift);
      vec3 transformed = eye + mod(drop - eye + ${box / 2}., ${box}.) - ${box / 2}.;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      if (near < .5) {
        // Over the whole picture: near flakes are larger and faster than far ones.
        float close = .25 + .75 * position.z * position.z;
        vec2 at = vec2(position.x + (sin(seconds * (.35 + .3 * position.y) + position.y * 40.) * .02 * drift + seconds * .008) / wide * close, position.y - seconds * fall * .055 * close);
        gl_Position = vec4(fract(at) * 2.1 - 1.05, -.98, 1.);
        gl_PointSize = (1.4 + 2.8 * close) * sharp * (streak > 0. ? 3. : 1.);
      }
      // 빗줄기는 화면에서 0.75px 아래로 가늘어지지 않는다.
      thin = max(streak, .75 / max(gl_PointSize, 1.));`);
    shader.fragmentShader = 'uniform float streak; varying float thin;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (streak > 0. ? abs(gl_PointCoord.x - .5) > thin * .5 : length(gl_PointCoord - .5) > .5) discard;`);
  };
  const points = new THREE.Points(geometry, material);
  points.name = 'Season air';
  const columns = kinds.map(kind => kind && columnsOf(seeds, kind.count)), index = geometry.index, space = new THREE.Box3(), sideways = new Float64Array(4), deep = new Float64Array(4);
  let shown, worn, high = false;
  /** Sends only the points of the columns inside the picture. Seen from above every point is in it. */
  points.intersectsFrustum = frustum => {
    if (!shown) return false;
    const { order, starts } = shown, { elements } = points.matrixWorld, { x, y, z } = air.eye.value, slack = air.drift.value + .2, width = column + slack * 2, left = elements[12] + x, back = elements[14] + z;
    let n = 0, other = false;
    space.min.y = elements[13] + y - box / 2 - .2; space.max.y = elements[13] + y + box / 2 + .2;
    for (let a = 0; a < grid; a++) for (let c = 0, across = wrapped(a * column - slack - x, width, sideways); c < grid; c++) {
      const cell = a * grid + c, end = starts[cell + 1];
      if (starts[cell] === end) continue;
      let seen = high;
      for (let i = 0, along = seen ? 0 : wrapped(c * column - slack - z, width, deep); i < across && !seen; i++) for (let j = 0; j < along && !seen; j++) {
        space.min.x = left + sideways[i * 2]; space.max.x = left + sideways[i * 2 + 1];
        space.min.z = back + deep[j * 2]; space.max.z = back + deep[j * 2 + 1];
        seen = frustum.intersectsBox(space);
      }
      if (seen) for (let k = starts[cell]; k < end; k++, n++) if (index.array[n] !== order[k]) { index.array[n] = order[k]; other = true; }
    }
    if (other) index.needsUpdate = true;
    geometry.setDrawRange(0, n);
    return n > 0;
  };
  markMoving(points);
  // The camera of this very drawing decides, whatever the last update said.
  points.onBeforeRender = (renderer, scene, camera) => { air.near.value = camera.isPerspectiveCamera && !camera.userData.mapHigh ? 1 : 0; air.sharp.value = renderer.getPixelRatio(); renderer.getSize(picture); air.wide.value = Math.max(.4, picture.x / Math.max(1, picture.y)); material.uniformsNeedUpdate = true; };
  const dress = () => {
    worn = falling();
    const kind = kinds[worn];
    points.visible = Boolean(kind);
    // Nothing to draw in summer, even where another part of the map turns hidden objects back on.
    shown = columns[worn];
    geometry.setDrawRange(0, 0);
    if (!kind) return;
    material.size = kind.size;
    material.color.set(kind.color);
    air.fall.value = kind.fall;
    air.drift.value = kind.drift;
    air.streak.value = kind.streak ?? 0;
  };
  dress();
  const stops = [onSeason(dress), onSky(dress)];
  return {
    points,
    /** The eye in the coordinates of the points' parent, and whether the map is seen from above. */
    update(eye, seconds, above = false) {
      high = above;
      geometry.boundingSphere.center.copy(air.eye.value.copy(eye));
      air.seconds.value = seconds;
      // 전투에 들고 나면 날씨가 알림 없이 바뀐다.
      if (falling() !== worn) dress();
      // 움직임 줄이기(시각 0)에서는 멈춘 빗줄기를 걸지 않는다.
      points.visible = Boolean(kinds[worn]) && (worn !== rain || seconds !== 0);
    },
    dispose() {
      for (const stop of stops) stop();
      geometry.dispose();
      material.dispose();
    },
  };
}
