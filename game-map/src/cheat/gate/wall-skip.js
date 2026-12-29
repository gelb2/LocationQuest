// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 외벽 셰이더(world-real/factory/facade-skin.js)에서 답이 0이 곱해져 사라지는 셈과 그림 읽기를 하지 않는다. 화소 차이는 따로 잰다.
// 창이 아닌 화소에서도 창 안의 높이와 방 번호는 남긴다. 창 다섯 칸 가운데 한 칸 반(`kind < .3`)은 그 값으로 벽의 밝기까지 바꾸기 때문이다.
import { facadeGrid } from '../../mapped/facade-grid.js';
import { stageKind } from '../../world-real/stage-paint.js';
import { rewrite } from './repaint.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:wall-skip');
const size = `${facadeGrid.size}.`;
const pairs = [
  // 갈림길 안에서 화면 미분을 하면 값이 정해지지 않는다. 앞에서 한 번씩 재어 끝까지 다시 쓴다.
  ['vec2 recess(vec2 uv, vec3 eye,', 'vec3 eyeAcross, eyeDown; vec2 bayAcross, bayDown;\n  vec2 recess(vec2 uv, vec3 eye,'],
  ['vec3 view = normalize(eye), across = dFdx(-eye), down = dFdy(-eye);', 'vec3 view = normalize(eye), across = -eyeAcross, down = -eyeDown;'],
  ['vec2 uvx = dFdx(uv), uvy = dFdy(uv);', 'vec2 uvx = bayAcross, uvy = bayDown;'],
  ['vec3 paneSide = vec3(0.);', `vec3 paneSide = vec3(0.);
      eyeAcross = dFdx(vViewPosition); eyeDown = dFdy(vViewPosition); bayAcross = dFdx(uvBay); bayDown = dFdy(uvBay);
      float perWall = max(length(dFdx(wallAt)), length(dFdy(wallAt)));`],
  // 유리의 네모에 네 화소가 모두 닿지 않고 방 번호도 벽의 밝기를 바꾸지 않으면, 유리가 들어간 깊이를 셈하지 않는다. 칸의 가장자리와 칸이 없는 자리는 이웃이 다른 창일 수 있어 셈한다.
  ['vec2 recessed = openWindows > .5 && aptBlank < .5 ? recess(', `float tenant = paneNoise(windowCell + wallKey), kind = fract(tenant * 5.7);
      vec2 windowSpot = floor(windowPixel / vec2(25., 42.)), windowIn = windowPixel - windowSpot * vec2(25., 42.), windowNear = 2. * ${size} * (abs(bayAcross) + abs(bayDown)) + .01;
      bool windowFar = kind >= .3 && windowSpot.x < ${facadeGrid.columns}. && windowSpot.y < ${facadeGrid.rows}. && all(greaterThan(windowIn, windowNear)) && all(lessThan(windowIn, vec2(25., 42.) - windowNear))
        && (any(lessThan(windowIn, windowCorner[windowKind] - windowNear)) || any(greaterThan(windowIn, windowCorner[windowKind] + windowSpan[windowKind] + windowNear)));
      if (windowFar) { paneAt = vec2(.5); paneEdge = vec2(0.); roomShift = vec2(0.); }
      vec2 recessed = openWindows > .5 && aptBlank < .5 && !windowFar ? recess(`],
  ['dFdx(uvBay), dFdy(uvBay))', 'bayAcross, bayDown)'],
  ['smoothstep(.04, .12, max(length(dFdx(wallAt)), length(dFdy(wallAt))))', 'smoothstep(.04, .12, perWall)'],
  ['vec4 fc = textureGrad(finishColor, vec3(finAt, layer), dFdx(finAt), dFdy(finAt)), fd = textureGrad(finishData, vec3(finAt, layer), dFdx(finAt), dFdy(finAt));', 'vec2 finRight = dFdx(finAt), finBelow = dFdy(finAt);\n      vec4 fc = textureGrad(finishColor, vec3(finAt, layer), finRight, finBelow), fd = textureGrad(finishData, vec3(finAt, layer), finRight, finBelow);'],
  ['float tenant = paneNoise(windowCell + wallKey);\n', '\n'],
  ['float kind = fract(tenant * 5.7), fold = ', 'float fold = '],
  // 커튼과 방은 유리에만 있다.
  ['vec3 cloth = shade < .3 ? ', 'vec3 cloth = vec3(0.);\n      if (pane > 0.) cloth = shade < .3 ? '],
  ['float metres = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));', 'float metres = max(length(eyeAcross), length(eyeDown));'],
  ['else if (kind < .5) { cover = ', 'else if (pane <= 0.) { }\n      else if (kind < .5) { cover = '],
  ['float perWall = max(length(dFdx(wallAt)), length(dFdy(wallAt))), nearWall = ', 'float nearWall = '],
  ['smoothstep(.34, 1.0, max(length(dFdx(wallAt)), length(dFdy(wallAt))))', 'smoothstep(.34, 1.0, perWall)'],
];
// 다음 둘은 먼 벽 스위치(far-walls.js)를 함께 켜면 이미 다른 글이다. 그때는 그대로 둔다.
const bump = [
  ['dFdx(finAt) + vec2(.04, 0.), dFdy(finAt) + vec2(0., .04)', 'finRight + vec2(.04, 0.), finBelow + vec2(0., .04)'],
  ['vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(finAt), st1 = dFdy(finAt);', 'vec3 q0 = -eyeAcross, q1 = -eyeDown; vec2 st0 = finRight, st1 = finBelow;'],
];
const read = (name, at) => `textureGrad(wallDetail, ${name}, dFdx(${name}), dFdy(${name}))`.replace(/dFd([xy])\((\w+)\)/g, (_, axis) => name + (axis === 'x' ? 'Right' : 'Below')) + (at ?? '');
const spot = (name, at) => `vec2 ${name} = ${at}, ${name}Right = dFdx(${name}), ${name}Below = dFdy(${name});`;
/** 창 안에서는 벽의 때와 얼룩이, 멀리서는 결과 닳은 모서리가 0이 곱해진다. */
const reads = [
  ['vec4 blot = texture2D(wallDetail, wallAt / vec2(13., 9.) + vRim.z * 7.), run = ', `float wall = 1. - clamp(pane + paneEdge.y + aGlass, 0., 1.), wallClose = wall * nearWall;
      ${spot('blotAt', 'wallAt / vec2(13., 9.) + vRim.z * 7.')}
      vec4 blot = vec4(0.);
      if (wall > 0.) blot = ${read('blotAt')};
      vec4 run = `],
  ['float drip = smoothstep(.40, .74, run.r), wall = 1. - clamp(pane + paneEdge.y + aGlass, 0., 1.);', 'float drip = smoothstep(.40, .74, run.r);'],
  ['float worn = wall * smoothstep(.20, .02, min(min(wallAt.x, vRim.x), vRim.y * 1.4)) * smoothstep(.42, .60, texture2D(wallDetail, wallAt / 1.9).r) * nearWall;', `${spot('chipAt', 'wallAt / 1.9')}
      float worn = wall * smoothstep(.20, .02, min(min(wallAt.x, vRim.x), vRim.y * 1.4));
      if (worn * nearWall > 0.) worn = worn * smoothstep(.42, .60, ${read('chipAt', '.r')}) * nearWall; else worn = 0.;`],
  ['vec4 stain = texture2D(wallDetail, wallAt / vec2(31., 23.) + vRim.z * 5.);', `${spot('stainAt', 'wallAt / vec2(31., 23.) + vRim.z * 5.')}
      vec4 stain = vec4(0.);
      if (wall > 0.) stain = ${read('stainAt')};`],
  ['float grain = texture2D(wallDetail, wallAt / .55).r;', `${spot('grainAt', 'wallAt / .55')}
      float grain = 0.;
      if (wallClose > 0.) grain = ${read('grainAt', '.r')};`],
];
export const wallSkip = {
  // 먼 두 단계도 원본의 userData를 공유한다. 같은 재질의 남은 벽은 묶음마다 단계를 따로 확인한다.
  takes: material => Boolean(material.isMeshStandardMaterial && material.userData.skinned && stageKind(material) === 'wall'),
  accepts: (object, group) => !object?.sheaves && !group?.stage,
  edit(text) {
    const next = rewrite(text, pairs);
    if (next === undefined) return undefined;
    if (next.includes('float wallFar = ') && next.includes('wallFlat = wallFar *')) return next;
    const flat = rewrite(next, bump);
    return flat === undefined ? undefined : rewrite(flat, reads);
  },
};
