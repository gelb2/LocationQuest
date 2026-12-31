// 정본: [적 표시](../../../design/BATTLE-CANON.md#적-표시)
// 적 방향 화살표와 조준 상자. 화면 크기의 투명 캔버스를 따로 겹치지 않고 게임 화면을 다 그린 뒤 같은 화면에 한 번에 그린다.
// 좌표와 굵기는 화면(CSS) 단위다. 자리는 읽을 때 한 번 잡고 전투마다 다시 쓴다.
import * as T from 'three';

const most = 900, stride = 12, line = 0, clipped = 1, filled = 2, shade = 3, boxMost = 6;
const data = new Float32Array(most * stride);
const buffer = new T.InstancedInterleavedBuffer(data, stride).setUsage(T.DynamicDrawUsage);
const range = { start: 0, count: 0 }, size = new T.Vector2(), camera = new T.Camera();
const boxes = Array.from({ length: boxMost }, () => new T.Vector4());
const geometry = new T.InstancedBufferGeometry();
geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
geometry.setIndex([0, 1, 2, 0, 2, 3]);
['ab', 'cd', 'tint'].forEach((name, i) => geometry.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, i * 4)));
geometry.instanceCount = 0;
// 화면을 칠하는 판이다. 자기 카메라의 그림을 다 덮는 구를 둔다.
geometry.boundingSphere = new T.Sphere(new T.Vector3(), 2);
const material = new T.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide,
  uniforms: { view: { value: new T.Vector2(1, 1) }, dot: { value: 1 }, boxes: { value: boxes }, nBoxes: { value: 0 } },
  vertexShader: `attribute vec4 ab; attribute vec4 cd; attribute vec4 tint; uniform vec2 view; uniform float dot;
varying vec2 at; flat varying vec4 vab; flat varying vec4 vcd; flat varying vec4 vtint;
void main() {
  float pad = cd.z + dot;
  vec2 low = min(min(ab.xy, ab.zw), cd.xy) - pad, high = max(max(ab.xy, ab.zw), cd.xy) + pad;
  at = mix(low, high, position.xy);
  vab = ab; vcd = cd; vtint = tint;
  gl_Position = vec4(at.x / view.x * 2. - 1., 1. - at.y / view.y * 2., 0., 1.);
}`,
  // 선은 끝이 둥근 토막, 화살표는 속을 채우고 가장자리에 어두운 선을 두른 세모다.
  fragmentShader: `uniform float dot; uniform vec4 boxes[${boxMost}]; uniform int nBoxes;
varying vec2 at; flat varying vec4 vab; flat varying vec4 vcd; flat varying vec4 vtint;
float from(vec2 a, vec2 b) { vec2 way = b - a, own = at - a; return length(own - way * clamp(own.x * way.x + own.y * way.y, 0., max(way.x * way.x + way.y * way.y, 1e-6)) / max(way.x * way.x + way.y * way.y, 1e-6)); }
float side(vec2 a, vec2 b) { return (b.x - a.x) * (at.y - a.y) - (b.y - a.y) * (at.x - a.x); }
void main() {
  float d = min(from(vab.xy, vab.zw), from(vab.zw, vcd.xy));
  vec3 color = vtint.rgb;
  if (vcd.w > 2.5) {
    // 글자가 놓이는 위아래의 그늘. 표시는 그늘 위에 그린다.
    float y = at.y / vab.w;
    gl_FragColor = vec4(color, y < .09 ? mix(.878, .4, y / .09) : y < .28 ? mix(.4, 0., (y - .09) / .19) : max(0., (y - .76) / .24) * .761);
    return;
  }
  if (vcd.w > 1.5) {
    d = min(d, from(vcd.xy, vab.xy));
    float a = side(vab.xy, vab.zw), b = side(vab.zw, vcd.xy), c = side(vcd.xy, vab.xy);
    if (min(a, min(b, c)) >= 0. || max(a, max(b, c)) <= 0.) d = -d;
    color = mix(color, vec3(.055, .071, .078), clamp(.5 + (d + vcd.z) / dot, 0., 1.));
  } else if (vcd.w > .5) {
    for (int i = 0; i < ${boxMost}; i++) { if (i >= nBoxes) break; vec4 box = boxes[i]; if (at.x > box.x && at.x < box.z && at.y > box.y && at.y < box.w) discard; }
  }
  float cover = clamp(.5 + (vcd.z - d) / dot, 0., 1.) * vtint.a;
  if (cover <= 0.) discard;
  gl_FragColor = vec4(color, cover);
}`,
});
const mesh = new T.Mesh(geometry, material);

let n = 0, red = 1, green = 1, blue = 1, alpha = 1, half = 1, mode = line, scale = 1, x0 = 0, y0 = 0, x1 = 0, y1 = 0, corner = 0, ready = false;
function put(ax, ay, bx, by, cx, cy, kind) {
  if (n === most) return;
  const i = n++ * stride;
  data[i] = ax * scale; data[i + 1] = ay * scale; data[i + 2] = bx * scale; data[i + 3] = by * scale;
  data[i + 4] = cx * scale; data[i + 5] = cy * scale; data[i + 6] = half * scale; data[i + 7] = kind;
  data[i + 8] = red; data[i + 9] = green; data[i + 10] = blue; data[i + 11] = alpha;
}
export const ink = {
  mesh, data, get count() { return n; },
  begin(width, height) {
    n = 0; material.uniforms.view.value.set(width, height);
    this.pen('#0a0d0c', 0);
    put(0, 0, width, height, 0, 0, shade);
  },
  /** 글자 창 뒤로 지나가는 선은 그 부분을 비운다. */
  clip(rects) {
    let i = 0;
    for (const box of rects) if (i < boxMost) boxes[i++].set(box.left, box.top, box.right, box.bottom);
    material.uniforms.nBoxes.value = i;
  },
  /** `width`는 선의 굵기, `units`는 좌표 한 칸의 화면 크기다. 색은 `#rrggbb`. */
  pen(color, width, opacity = 1, units = 1) {
    const value = parseInt(color.slice(1), 16);
    red = (value >> 16) / 255; green = (value >> 8 & 255) / 255; blue = (value & 255) / 255;
    alpha = opacity; half = width / 2; scale = units; mode = clipped;
  },
  bend(ax, ay, bx, by, cx, cy) { put(ax, ay, bx, by, cx, cy, mode); },
  moveTo(x, y) { x0 = x; y0 = y; },
  lineTo(x, y) { put(x0, y0, x, y, x, y, mode); x0 = x; y0 = y; },
  draw(renderer) {
    // 화면에 처음 그릴 때는 빈 토막 하나를 그려 로딩 화면 뒤에서 셰이더를 준비한다. 버퍼에 그린 셰이더는 색 공간이 달라 화면에 쓰지 못한다.
    if (!n && ready) return;
    renderer.getDrawingBufferSize(size);
    material.uniforms.dot.value = material.uniforms.view.value.x / size.x;
    geometry.instanceCount = Math.max(1, n);
    range.count = geometry.instanceCount * stride;
    buffer.updateRanges.length = 0; buffer.updateRanges.push(range);
    buffer.needsUpdate = true;
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(mesh, camera);
    renderer.autoClear = clear;
    ready ||= renderer.getRenderTarget() === null;
  },
  hide() { n = 0; },
  dispose() { n = 0; ready = false; geometry.dispose(); material.dispose(); },
};
/** 세 점을 받아 속을 채운 세모 하나를 적는다. */
export const wedge = {
  moveTo(x, y) { x0 = x; y0 = y; corner = 0; },
  lineTo(x, y) { if (corner++) put(x0, y0, x1, y1, x, y, filled); else { x1 = x; y1 = y; } },
  closePath() {},
};
