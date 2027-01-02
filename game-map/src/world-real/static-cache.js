// 정본: [위에서 본 정지 그림](../../../design/RENDERING-STRATEGY-CANON.md#위에서-본-정지-그림)
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// What moves from above: water, shore glints, cars, people. Their groups carry this flag; everything else stands still.
export const movingLayer = 6;
export const markMoving = object => { object.userData.moving = true; return object; };
// After a change of the camera or of what stands in the map, the picture is drawn whole this long before it is kept.
const settle = 1500;
// A kept picture is drawn again this often, so a texture that arrived late shows.
const renew = 4000;

const vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 1., 1.); }';

// The kept picture with the dark seams where things meet: twelve reads of the depth around each pixel, once when it is kept.
const keepShader = `
  varying vec2 at;
  uniform sampler2D picture;
  uniform highp sampler2D depthMap;
  uniform mat4 toWorld;
  uniform vec2 texel, reach;
  vec3 worldAt(vec2 uv) {
    vec4 p = toWorld * vec4(vec3(uv, texture2D(depthMap, uv).r) * 2. - 1., 1.);
    return p.xyz / p.w;
  }
  void main() {
    float depth = texture2D(depthMap, at).r;
    vec4 color = texture2D(picture, at);
    gl_FragDepth = depth;
    if (depth >= 1.) { gl_FragColor = color; return; }
    vec3 hit = worldAt(at);
    vec3 right = worldAt(at + vec2(texel.x, 0.)) - hit, left = hit - worldAt(at - vec2(texel.x, 0.));
    vec3 up = worldAt(at + vec2(0., texel.y)) - hit, down = hit - worldAt(at - vec2(0., texel.y));
    vec3 normal = normalize(cross(dot(right, right) < dot(left, left) ? right : left, dot(up, up) < dot(down, down) ? up : down));
    float taken = 0., span = 2.4;
    for (int i = 0; i < 12; i++) {
      float turn = float(i) * 2.39996 + fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
      vec3 to = worldAt(at + vec2(cos(turn), sin(turn)) * reach * sqrt((float(i) + .5) / 12.)) - hit;
      float near = dot(to, to);
      taken += max(0., dot(to, normal) - .03 * span) / (near + .05 * span) * (1. - smoothstep(span * span, span * span * 4., near));
    }
    gl_FragColor = vec4(color.rgb * clamp(1. - taken * span * .85 / 12., .70, 1.), color.a);
  }`;

const restoreShader = `
  varying vec2 at;
  uniform sampler2D kept;
  uniform highp sampler2D keptDepth;
  void main() {
    gl_FragDepth = texture2D(keptDepth, at).r;
    gl_FragColor = texture2D(kept, at);
  }`;

// A perspective camera this high (m) over what it looks at sees no leaf move: its picture is kept as one from a parallel camera is.
const stillFrom = 200;
// 첫 화면의 카메라(seoulFlight)는 늘 미끄러지므로 둔 그림을 쓸 때가 없다. 바뀐 것이 있는지 장면을 훑지 않는다.
const still = camera => !camera.isPerspectiveCamera || camera.userData.mapHeight > stillFrom && camera.userData.mapShare === undefined && !camera.userData.seoulFlight;
const looking = new THREE.Vector3();
/** Metres that a pixel in the middle of the picture covers. */
function metresPerPixel(camera, { width, height }) {
  if (!camera.isPerspectiveCamera) return (camera.right - camera.left) / camera.zoom / width;
  return 2 * camera.userData.mapHeight / Math.max(.2, -camera.getWorldDirection(looking).y) / camera.projectionMatrix.elements[5] / height;
}

/** From above, the map stands still while the camera does: the still part is drawn once into `kept` with its depth,
 * and each frame puts it back into `picture` and draws only what moves over it, tested against its depth. */
export function makeStaticCache(renderer, picture, enabled = true) {
  const kept = new THREE.WebGLRenderTarget(1, 1, { type: picture.texture.type, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  const value = item => ({ value: item });
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, toneMapped: false });
  const keep = pass(keepShader, { picture: value(picture.texture), depthMap: value(picture.depthTexture), toWorld: value(new THREE.Matrix4()), texel: value(new THREE.Vector2()), reach: value(new THREE.Vector2()) });
  const restore = pass(restoreShader, { kept: value(kept.texture), keptDepth: value(kept.depthTexture) });
  const quad = new FullScreenQuad(), seen = new THREE.Matrix4(), key = new Float64Array(34), last = new Float64Array(34);
  let changedAt = -Infinity, keptAt = -Infinity, valid = false, on = false;
  const moving = [];

  /** What could change the picture: the camera, and the meshes standing in the map and what they draw. */
  function fingerprint(scene, camera) {
    camera.updateMatrixWorld();
    key.set(camera.matrixWorld.elements, 0);
    key.set(camera.projectionMatrix.elements, 16);
    let count = 0, sum = 0;
    moving.length = 0;
    (function walk(object) {
      if (!object.visible) return;
      // Lights stand on every layer, so what moves is lit as when the whole scene is drawn.
      if (object.isLight) object.layers.enable(movingLayer);
      if (object.userData.moving) { moving.push(object); return; }
      if (object.isMesh || object.isPoints || object.isLine) {
        const { geometry, material } = object, range = geometry?.drawRange.count ?? 0;
        // three.js leaves the range of a whole shape endless. An endless sum is NaN, which never equals itself: count what is drawn.
        const drawn = Number.isFinite(range) ? range : geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
        count++;
        sum = (sum * 31 + object.id * 7 + (geometry?.id ?? 0) * 13 + drawn + (object.count ?? 0) * 3
          + (Array.isArray(material) ? material.length : material.id * 5 + material.version)) % 2147483647;
      }
      for (const child of object.children) walk(child);
    })(scene);
    key[32] = count;
    key[33] = sum;
  }

  function draw(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }

  function drawMoving(scene, camera) {
    for (const root of moving) root.traverse(object => object.layers.enable(movingLayer));
    const { mask } = camera.layers, background = scene.background, autoClear = renderer.autoClear;
    camera.layers.set(movingLayer);
    scene.background = null;
    renderer.autoClear = false;
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    camera.layers.mask = mask;
    scene.background = background;
    renderer.autoClear = autoClear;
  }

  return {
    /** Whether the last picture came from the kept one: the air of the corners is then in it already. */
    get on() { return on; },
    invalidate() { valid = false; changedAt = performance.now(); },
    resize() {
      kept.setSize(picture.width, picture.height);
      valid = false;
    },
    /** Draws `scene` into `picture` as `renderer.render` would. */
    render(scene, camera) {
      on = false;
      if (!still(camera) || !enabled) {
        valid = false;
        renderer.setRenderTarget(picture);
        return renderer.render(scene, camera);
      }
      const now = performance.now();
      fingerprint(scene, camera);
      // A camera still easing in by a hundred-thousandth of its size counts as still.
      if (!key.every((item, i) => Math.abs(item - last[i]) <= (i < 32 ? 1e-5 * (1 + Math.abs(last[i])) : 0))) {
        last.set(key);
        valid = false;
        changedAt = now;
      }
      // While the shadow map is to be drawn again, the whole scene casts into it.
      if (now - changedAt < settle || renderer.shadowMap.needsUpdate) {
        renderer.setRenderTarget(picture);
        return renderer.render(scene, camera);
      }
      if (!valid || now - keptAt > renew) {
        for (const root of moving) root.visible = false;
        renderer.setRenderTarget(picture);
        renderer.render(scene, camera);
        for (const root of moving) root.visible = true;
        const u = keep.uniforms, worldPerPixel = metresPerPixel(camera, picture);
        u.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
        u.texel.value.set(1 / picture.width, 1 / picture.height);
        // Seams are looked for 2.4 m around, but never past 40 pixels nor short of 3.
        const pixels = Math.min(40, Math.max(3, 2.4 / worldPerPixel));
        u.reach.value.set(pixels / picture.width, pixels / picture.height);
        draw(keep, kept);
        valid = true;
        keptAt = now;
      }
      draw(restore, picture);
      drawMoving(scene, camera);
      on = true;
    },
    dispose() {
      kept.dispose();
      kept.depthTexture.dispose();
      keep.dispose();
      restore.dispose();
      quad.dispose();
    },
  };
}
