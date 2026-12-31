import { CanvasTexture, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Sphere, Vector3 } from 'three';
import { gunTags } from './gun-director.js';
import { stencilWidth, traceStencil } from './stencil.js';

export const signalSize = 128;
const labelRows = [...Object.values(gunTags), 'OFFLINE'];
const vertexShader = `
  varying vec2 at;
  void main() {
    at = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;
const screenMaterial = (uniforms, fragmentShader) => new ShaderMaterial({
  uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
});
const uniform = value => ({ value });

function labelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = signalSize;
  canvas.height = labelRows.length * 12;
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 1; i < labelRows.length; i++) {
    const text = labelRows[i], x = text === 'OFFLINE' ? (signalSize - stencilWidth(text)) / 2 : 4, y = i * 12 + 9;
    ctx.beginPath(); ctx.strokeStyle = '#0f1414';
    traceStencil(ctx, text, x + .7, y + .7); ctx.stroke();
    ctx.beginPath(); ctx.strokeStyle = text === 'OFFLINE' ? '#d8ff57' : '#a2f6a9';
    traceStencil(ctx, text, x, y); ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter;
  return texture;
}

export function gunSignal(picture, signal) {
  const clock = uniform(0), live = uniform(false), focus = uniform(1), air = uniform(false);
  const labels = labelTexture(), row = uniform(0);
  const sensor = screenMaterial({
    picture: uniform(picture.texture), depth: uniform(picture.depthTexture), clock, live, focus, air,
  }, `
    varying vec2 at;
    uniform sampler2D picture, depth;
    uniform float clock, focus;
    uniform bool live, air;
    float hash(vec2 p) {
      p = fract(p * vec2(.1031, .1379));
      p += dot(p, p.yx + 19.19);
      return fract(p.x * p.y);
    }
    void main() {
      vec2 pixel = floor(at * 128.);
      float grain = hash(pixel + clock * vec2(13., 31.));
      float level = .09 + grain * .25 + hash(vec2(pixel.y, clock)) * .08;
      if (live) {
        float brightness = dot(texture2D(picture, at).rgb, vec3(.10, .74, .16));
        level = .085 + .73 * smoothstep(.04, .83, brightness);
        float z = texture2D(depth, at).r;
        float nearTarget = 1. - smoothstep(1.10, 1.45, .2 / (max(1. - z, .0005) * focus));
        float edge = max(texture2D(depth, at + vec2(1./128., 0.)).r,
                         texture2D(depth, at + vec2(0., 1./128.)).r) - z;
        if (air) {
          float exposed = pow(max(brightness, 0.), mix(1., .58, nearTarget));
          level = .10 + .71 * smoothstep(.02, .82, exposed);
        }
        level -= (air ? .105 : .25) * nearTarget * smoothstep(.14, .44, edge / max(1. - z, .0005));
      }
      level += (mod(pixel.y, 3.) < 1. ? -.024 : .005) + (grain - .5) * .049;
      level += (hash(vec2(clock, 37.)) - .5) * .022;
      vec2 edge = at - .5;
      level *= 1. - .30 * dot(edge, edge);
      gl_FragColor = vec4(level * vec3(.78, 1., .80), 1.);
    }`);
  const display = screenMaterial({ image: uniform(signal.texture), labels: uniform(labels), row }, `
    varying vec2 at;
    uniform sampler2D image, labels;
    uniform float row;
    void main() {
      vec3 tone = texture2D(image, at).rgb;
      float y = (1. - at.y) * 128. - (row == ${labelRows.length - 1}. ? 58. : 2.);
      if (row > 0. && y >= 0. && y < 12.) {
        vec4 text = texture2D(labels, vec2(at.x, 1. - (row * 12. + y) / ${labelRows.length * 12}.));
        tone = mix(tone, text.rgb, text.a);
      }
      if (min(min(at.x, 1. - at.x), min(at.y, 1. - at.y)) < .005)
        tone = mix(tone, vec3(.34, .54, .36), .76);
      gl_FragColor = vec4(tone, 1.);
    }`);
  const geometry = new PlaneGeometry(2, 2), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = new Mesh(geometry, sensor), scene = new Scene();
  // 화면을 칠하는 판이다. 자기 카메라의 그림을 다 덮는 구를 둔다.
  geometry.boundingSphere = new Sphere(new Vector3(), 2);
  scene.add(pass);
  return {
    bake(renderer, now, pictureLive, isAir, distance) {
      clock.value = Math.floor(now * 30);
      live.value = pictureLive; focus.value = distance; air.value = isAir;
      pass.material = sensor;
      renderer.setRenderTarget(signal);
      renderer.render(scene, camera);
    },
    draw(renderer, text) {
      row.value = labelRows.indexOf(text);
      pass.material = display;
      renderer.render(scene, camera);
    },
    warm(renderer) {
      renderer.setRenderTarget(signal);
      renderer.compile(scene, camera);
      renderer.initRenderTarget(signal);
      pass.material = display;
      renderer.setRenderTarget(null);
      renderer.compile(scene, camera);
    },
    dispose() { geometry.dispose(); sensor.dispose(); display.dispose(); labels.dispose(); },
  };
}
