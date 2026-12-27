// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 게임에서 설 수 있는 카메라와 전차의 자세를 고르게 뽑아, 삼각형마다 화면에 나온 화소를 센다.
import * as T from 'three';
import { canvasOf, clear, draw, project } from './raster.mjs';

const width = 1400, height = 1000;
/** 겨눈 곳에서 한 화소의 크기(m). 맥에서 가장 가까이 볼 때(9m, 1m가 148화소)보다 잘다. */
const grain = .006;
export function dice(seed) { let at = seed * 7919 + 1; return () => (at = Math.imul(at, 1664525) + 1013904223 >>> 0) / 2 ** 32; }

/** 카메라의 자리(전차의 좌표). 보는 곳은 전차의 둘레 높이 1.4~6m, 거리는 9m부터, 내려다보는 각은 0.05~1.49다. 비탈에 선 전차는 카메라를 기울인 것으로 친다. */
export function eyeOf(random) {
  const look = new T.Vector3((random() - .5) * 7, 1.4 + random() * 4.6, (random() - .5) * 8), yaw = random() * 2 * Math.PI, pitch = .05 + random() * (random() < .5 ? .45 : 1.44), away = 9 + random() * (random() < .6 ? 6 : 32);
  const eye = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(away);
  if (random() < .5) eye.applyEuler(new T.Euler((random() - .5) * .36, 0, (random() - .5) * .3));
  eye.add(look);
  eye.y = Math.max(.4, eye.y);
  return eye;
}
/** `parts` 는 [{ position, index, matrix(), base }], `pose(random)` 은 다음 자세다. 삼각형마다 나온 화소의 합을 준다. */
export function watch({ parts, total, views, seed, pose, note }) {
  const canvas = canvasOf(width, height), seen = new Float64Array(total), random = dice(seed), out = new Float64Array(3 * Math.max(...parts.map(({ position }) => position.length))), whole = new T.Matrix4(), up = new T.Vector3(0, 1, 0), aim = new T.Vector3();
  for (let i = 0; i < views; i++) {
    pose(random);
    const eye = eyeOf(random);
    aim.set((random() - .5) * 11, random() * 7, -7 + random() * 19);
    const scale = Math.max(3, eye.distanceTo(aim)) / grain, see = new T.Matrix4().lookAt(eye, aim, up).setPosition(eye).invert();
    see.premultiply(new T.Matrix4().set(scale, 0, -width / 2, 0, 0, scale, -height / 2, 0, 0, 0, 1, 0, 0, 0, -1, 0));
    clear(canvas);
    for (const part of parts) { const at = part.matrix(); if (at) draw(canvas, project(part.shaped?.() ?? part.position, whole.multiplyMatrices(see, at).elements, out), part.index, part.base); }
    for (const id of canvas.ids) if (id >= 0) seen[id]++;
    note?.(i);
  }
  return seen;
}
/** 삼각형이 제 넓이 가운데 화면에 나온 몫. 늘 보이는 바깥 면이 1이다. */
export function shareOf(position, index, t, pixels, views) {
  const [x, y, z] = [0, 1, 2].map(k => new T.Vector3().fromArray(position, index[t * 3 + k] * 3)), area = new T.Triangle(x, y, z).getArea();
  return Math.min(1, pixels / views * grain ** 2 / area / .06);
}
