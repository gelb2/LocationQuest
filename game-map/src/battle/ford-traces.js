// 정본: [도하](../../../design/BATTLE-CANON.md#도하)
import * as T from 'three';
import { stages, view } from '../render/effect-view.js';
import { dampLife } from './ford.js';

export const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export const noise = `
  float hash(vec2 p) {
    p = fract(p * vec2(.1031, .11369));
    p += dot(p, p.yx + 19.19);
    return fract((p.x + p.y) * p.x);
  }
  float grain(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(cell), hash(cell + vec2(1., 0.)), f.x),
               mix(hash(cell + vec2(0., 1.)), hash(cell + 1.), f.x), f.y);
  }
`;

export const depth = `
  uniform sampler2D bottom;
  uniform vec2 maskOrigin;
  float wetness(vec2 world) {
    vec2 uv = (world - maskOrigin) / 48.;
    if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return 0.;
    float deep = texture2D(bottom, uv).r * 3. - 1.;
    // A .75 m texel can read from 1.06 m away diagonally. The bank caps depth at .38 m per metre.
    return smoothstep(.41, .88, deep);
  }
`;

/** 값 넷을 옮기고 달라졌는지 답한다. */
function put(list, to, from, at) {
  let other = false;
  for (let i = 0; i < 4; i++) if (list[to + i] !== from[at + i]) { list[to + i] = from[at + i]; other = true; }
  return other;
}

export function traces(uniforms, dry) {
  const count = dry ? 64 : 24;
  const quad = new T.PlaneGeometry(1, 1), geo = new T.InstancedBufferGeometry().copy(quad);
  quad.dispose();
  const stamps = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
  const shapes = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('stamp', stamps); geo.setAttribute('shape', shapes);
  for (let i = 0; i < count; i++) stamps.setW(i, -100);
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms,
    polygonOffset: dry, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `
      attribute vec4 stamp, shape;
      uniform float time, share;
      varying vec2 point, world;
      varying float age;
      void main() {
        age = (time - stamp.w) / ${dry ? dampLife.toFixed(1) : 'shape.w'};
        if (stamp.w < 0. || age >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        point = position.xy * 2.;
        float c = cos(shape.x), s = sin(shape.x);
        vec2 local = position.xy * share * ${dry ? 'vec2(2.05, 3.3)' : 'vec2(6. + 4. * age, 4.5 + 2.4 * age)'};
        world = stamp.xz + vec2(c * local.x + s * local.y, -s * local.x + c * local.y);
        float y = stamp.y ${dry ? '+ dot(local, shape.yz)' : ''};
        gl_Position = projectionMatrix * viewMatrix * vec4(world.x, y, world.y, 1.);
      }
    `,
    fragmentShader: `
      uniform vec3 foamColor;
      varying vec2 point, world;
      varying float age;
      ${noise}
      ${dry ? '' : depth}
      void main() {
        float t = grain(world * 2.4), fine = grain(world * 6.7);
        ${dry ? `
          float mask = (1. - smoothstep(.64, 1., abs(point.x))) * (1. - smoothstep(.55, 1., abs(point.y)));
          float cleat = .64 + .36 * smoothstep(.02, .13, abs(fract(point.y * 5.) - .5));
          gl_FragColor = vec4(vec3(.090, .058, .032), mask * cleat * (.3 + .43 * t) * (1. - age));
        ` : `
          float mask = 1. - smoothstep(.12, .94, dot(point * vec2(.85, 1.), point * vec2(.85, 1.)) + .2 * t);
          float foam = smoothstep(.59, .86, t * .68 + fine * .32) * (1. - age);
          gl_FragColor = vec4(mix(vec3(.30, .22, .10), foamColor, foam * .64),
                              wetness(world) * mask * pow(1. - age, 1.5) * (.22 + .44 * foam));
        `}
        if (gl_FragColor.a < .01) discard;
        ${finish}
      }
    `,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = dry ? 'Ford tracks' : 'Ford wake'; mesh.visible = false; mesh.renderOrder = dry ? 7 : 8;
  // 자국은 줄(값 8개)로 적어 두고, 아직 남은 것 가운데 그 그림에 드는 줄만 적은 차례 그대로 모아 보낸다. 자국 하나는 가운데에서 `half` 안에 있다.
  const width = 8, rows = new Float32Array(count * width), half = dry ? 2 : 7;
  let at = 0, until = 0, now = 0;
  geo.instanceCount = 1;
  mesh.intersectsFrustum = from => {
    if (view.rehearsing) return true;
    let sent = 0, other = false;
    for (let k = 0; k < rows.length; k += width) {
      const x = rows[k], y = rows[k + 1], z = rows[k + 2];
      if (now >= rows[k + 3] + rows[k + 7] || !view.drawn(from, x - half, y - half, z - half, x + half, y + half, z + half, stages.splash.end, 0)) continue;
      if (put(stamps.array, sent * 4, rows, k)) other = true;
      if (put(shapes.array, sent * 4, rows, k + 4)) other = true;
      sent++;
    }
    if (other) stamps.needsUpdate = shapes.needsUpdate = true;
    geo.instanceCount = sent;
    return sent > 0;
  };
  return {
    mesh,
    add(x, y, z, time, yaw, gradeX, gradeZ, life) {
      const k = at * width;
      rows[k] = x; rows[k + 1] = y; rows[k + 2] = z; rows[k + 3] = time;
      rows[k + 4] = yaw; rows[k + 5] = gradeX; rows[k + 6] = gradeZ; rows[k + 7] = life;
      at = (at + 1) % count;
      until = Math.max(until, time + life);
    },
    draw(time) { now = time; mesh.visible = time < until; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
