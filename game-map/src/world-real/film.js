import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { drawReach, hazeFrom } from './draw-reach.js';
import { touch } from './picture-size.js';
import { seenSun } from '../lighting.js';
import { skyGradient } from './sky.js';
import { makeStaticCache } from './static-cache.js';
import { measurePixels } from './thin-parts.js';

// Sixteen shades in a square of four by four. The last pass averages just such a square, so no grain is left.
const ordered = `
  float ordered() {
    ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
    int high = cell.x ^ cell.y;
    return (float(((high & 1) << 3) | ((cell.y & 1) << 2) | ((high & 2)) | ((cell.y & 2) >> 1)) + .5) / 16.;
  }`;
const vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 1., 1.); }';

// Air between the camera and what it sees: mist that lies on the ground, the sunlight the mist catches between the shadows,
// and the light lost in corners. Drawn small and spread by the last pass.
const airShader = `${ordered}
  varying vec2 at;
  uniform highp sampler2D depthMap;
  uniform highp sampler2DShadow shadowMap;
  uniform sampler2D detail, river;
  uniform mat4 shadowMatrix, toWorld;
  uniform vec3 eye;
  uniform vec4 mist, area;
  uniform vec2 texel;
  uniform float seconds, reach, spread, riverMist;
  uniform bool overview;
  uniform int steps, corners;

  vec3 worldAt(vec2 uv) {
    vec4 p = toWorld * vec4(vec3(uv, texture2D(depthMap, uv).r) * 2. - 1., 1.);
    return p.xyz / p.w;
  }
  float density(vec3 p) {
    float up = exp(-max(0., p.y - mist.z) / mist.y);
    float wisp = texture2D(detail, p.xz / 173. + vec2(seconds * .0035, p.y * .004)).r * .7 + texture2D(detail, p.xz / 61. - seconds * .006).g * .5;
    float water = texture2D(river, (p.xz - area.xy) / area.zw).r * exp(-max(0., p.y - mist.w) / 7.);
    return mist.x * up * (.25 + 1.5 * wisp) + riverMist * water * wisp;
  }
  void main() {
    vec3 hit = worldAt(at), ray = hit - eye;
    float away = overview ? 0. : length(ray), grain = ordered();

    // Corners: how much of the half sphere over the surface is taken by what stands near it.
    vec3 right = worldAt(at + vec2(texel.x, 0.)) - hit, left = hit - worldAt(at - vec2(texel.x, 0.));
    vec3 up = worldAt(at + vec2(0., texel.y)) - hit, down = hit - worldAt(at - vec2(0., texel.y));
    vec3 normal = normalize(cross(dot(right, right) < dot(left, left) ? right : left, dot(up, up) < dot(down, down) ? up : down));
    float span = overview ? 7. : 1.5 + away * .012, taken = 0.;
    vec2 circle = vec2(texel.x / texel.y, 1.) * clamp(span * spread / (overview ? 1. : max(away, 1.)), texel.y * 3., .12);
    for (int i = 0; i < corners; i++) {
      float turn = (float(i) + grain) * 2.39996, wide = sqrt((float(i) + .5) / float(corners));
      vec3 to = worldAt(at + vec2(cos(turn), sin(turn)) * circle * wide) - hit;
      float near = dot(to, to);
      taken += max(0., dot(to, normal) - .02 * span) / (near + .04 * span) * smoothstep(span * span * 4., span * span, near);
    }
    float open = clamp(1. - taken * span * .75 / float(corners), 0., 1.);

    float depth = 0., caught = 0.;
    if (!overview) {
      vec3 dir = ray / away;
      float end = min(away, reach), from = 0.;
      for (int i = 0; i < steps; i++) {
        // Steps grow with distance.
        float part = (float(i) + 1.) / float(steps), to = end * part * part, width = to - from;
        vec3 p = eye + dir * mix(from, to, grain);
        from = to;
        vec4 place = shadowMatrix * vec4(p, 1.);
        vec2 edge = min(place.xy, 1. - place.xy);
        float lit = mix(1., texture(shadowMap, vec3(place.xy, place.z - .0006)), smoothstep(0., .06, min(edge.x, edge.y)));
        float slice = density(p) * width;
        depth += slice;
        caught += exp(-depth) * slice * lit;
      }
      if (away > end) {
        float low = eye.y + dir.y * end - mist.z, high = low + dir.y * (min(away, 2500.) - end), fall = high - low;
        low = max(low, 0.); high = max(high, 0.);
        float rest = mist.x * (min(away, 2500.) - end) * (abs(fall) < 1. ? exp(-low / mist.y) : mist.y * abs(exp(-low / mist.y) - exp(-high / mist.y)) / abs(fall));
        caught += exp(-depth) * (1. - exp(-rest));
        depth += rest;
      }
    }
    gl_FragColor = vec4(caught, depth, open, away);
  }`;

// What wet paving mirrors. The ground writes into alpha how little it mirrors, and its surface counts as level.
const mirrorShader = `${ordered}
  varying vec2 at;
  uniform highp sampler2D depthMap;
  uniform sampler2D picture, detail;
  uniform mat4 toWorld, toScreen;
  uniform vec3 eye, hazeColor, skyTop, sun, sunMist;
  uniform bool overview;
  // How far a point lies behind what the picture shows there.
  float past(vec3 p, out vec2 uv) {
    vec4 spot = toScreen * vec4(p, 1.);
    uv = spot.xy / spot.w * .5 + .5;
    vec4 q = toWorld * vec4(vec3(uv, texture2D(depthMap, uv).r) * 2. - 1., 1.);
    return distance(p, eye) - distance(q.xyz / q.w, eye);
  }
  void main() {
    vec4 ground = texture2D(picture, at);
    gl_FragColor = vec4(0.);
    if (overview || ground.a > .97) return;
    vec4 p = toWorld * vec4(vec3(at, texture2D(depthMap, at).r) * 2. - 1., 1.);
    vec3 hit = p.xyz / p.w, view = normalize(hit - eye);
    float grain = ordered();
    vec2 tilt = (texture2D(detail, hit.xz / 5.3).rg + texture2D(detail, hit.zx / 1.9).gb - .95) * mix(.010, .035, smoothstep(8., 40., distance(hit, eye)));
    vec3 way = reflect(view, normalize(vec3(tilt.x, 1., tilt.y)));
    way.y = abs(way.y);
    vec3 found = mix(hazeColor, skyTop, smoothstep(.0, .6, way.y));
    found += sunMist * .45 * pow(max(0., dot(way, sun)), 5.);
    float from = .25;
    vec2 uv;
    for (int i = 0; i < STEPS; i++) {
      float part = (float(i) + grain) / float(STEPS), reach = .25 + 95. * part * part;
      float behind = past(hit + way * reach, uv);
      if (uv.x < 0. || uv.x > 1. || uv.y > 1.) break;
      if (behind > 0. && behind < .8 + (reach - from) * 1.6) {
        for (int j = 0; j < 5; j++) {
          float middle = (from + reach) * .5;
          if (past(hit + way * middle, uv) > 0.) reach = middle;
          else from = middle;
        }
        found = mix(found, min(texture2D(picture, uv).rgb, vec3(6.)), smoothstep(0., .06, min(min(uv.x, 1. - uv.x), 1. - uv.y)));
        break;
      }
      from = reach;
    }
    float facing = max(0., -view.y);
    gl_FragColor = vec4(found * (.05 + .95 * pow(1. - facing, 4.2)), 1.);
  }`;

const filmShader = `
  varying vec2 at;
  uniform highp sampler2D depthMap;
  uniform sampler2D picture, air, mirror, glow;
  uniform mat4 toWorld;
  uniform vec3 eye, sun, sunMist, mistColor, hazeColor;
  uniform vec2 airTexel, reach;
  uniform vec3 aim, forward;
  uniform float hazeFar, airClear, airFar, glowAmount, farEnd, ridgeEnd, overviewCorners;
  uniform bool overview, mirrors;
  #ifdef BOARD
    uniform vec4 boardBase;
  #endif

  #ifdef EDGES
  // Without multisampling this softens the steps along edges.
  vec3 tame(vec2 uv) {
    vec3 color = texture2D(picture, uv).rgb;
    return color / (1. + max(color.r, max(color.g, color.b)));
  }
  vec3 smoothEdges(vec2 uv, vec2 texel) {
    const vec3 eyes = vec3(.299, .587, .114);
    float nw = dot(tame(uv - texel), eyes), se = dot(tame(uv + texel), eyes), m = dot(tame(uv), eyes);
    float ne = dot(tame(uv + vec2(texel.x, -texel.y)), eyes), sw = dot(tame(uv + vec2(-texel.x, texel.y)), eyes);
    vec2 way = vec2(sw + se - nw - ne, nw + sw - ne - se);
    way = clamp(way / (min(abs(way.x), abs(way.y)) + max((nw + ne + sw + se) * .03, .008)), -6., 6.) * texel;
    vec3 near = .5 * (tame(uv - way / 6.) + tame(uv + way / 6.)), wide = near * .5 + .25 * (tame(uv - way * .5) + tame(uv + way * .5));
    float light = dot(wide, eyes), low = min(m, min(min(nw, ne), min(sw, se))), high = max(m, max(max(nw, ne), max(sw, se)));
    vec3 color = light < low || light > high ? near : wide;
    return color / max(.02, 1. - max(color.r, max(color.g, color.b)));
  }
  #endif

  void main() {
    vec4 color = texture2D(picture, at);
    #ifdef EDGES
      color.rgb = smoothEdges(at, 1. / vec2(textureSize(picture, 0)));
    #endif
    float depth = texture2D(depthMap, at).r;
    vec4 p = toWorld * vec4(vec3(at, depth) * 2. - 1., 1.);
    vec3 hit = p.xyz / p.w, ray = hit - eye;
    float away = overview ? 0. : length(ray);

    vec3 total = vec3(0.);
    float weights = 0.;
    vec2 middle = round(at / airTexel);
    for (int i = 0; i < 4; i++) {
      vec4 near = texture2D(air, (middle + vec2(i & 1, i >> 1) * 2. - 1.) * airTexel);
      float weight = 1. / (.02 + abs(near.a - away) / (1. + away * .05));
      total += near.rgb * weight;
      weights += weight;
    }
    total /= weights;
    vec3 scene = color.rgb * mix(1., total.b, depth < 1. ? (overview ? overviewCorners : 1.) : 0.);

    float wet = 1. - min(color.a, 1.);
    if (mirrors && wet > .02) {
      vec4 seen = vec4(0.);
      for (int i = 0; i < 4; i++) seen += texture2D(mirror, (middle + vec2(i & 1, i >> 1) * 2. - 1.) * airTexel);
      scene += seen.rgb / max(seen.a, 1.) * wet;
    }
    #ifdef BOARD
    if (depth == 1.) {
      vec2 floorAt = hit.xz + forward.xz * (boardBase.y - hit.y) / forward.y;
      vec2 edge = abs(floorAt - boardBase.xz - vec2(8., 4.)) - boardBase.w;
      float d = length(max(edge, 0.)) + min(max(edge.x, edge.y), 0.);
      float shade = .28 * exp(-max(0., d) / 42.) + .34 * exp(-max(0., d) / 10.);
      vec3 paper = mix(vec3(.94,.94,.91), vec3(.74,.82,.85), smoothstep(.15,1.2,at.y));
      gl_FragColor = vec4(paper * (1. - shade - .12 * dot(at - .5, at - .5)), 1.);
      return;
    }
    // Keep detail in the dark end of the tone curve on the unclouded board.
    scene += vec3(.085, .10, .125) * sqrt(max(scene, 0.)) * (1. - smoothstep(vec3(.08), vec3(.38), scene));
    #else
    // The air thickens with distance from where the camera looks and hides all of the ground at the end of what is drawn.
    // Nothing is drawn past it, so the ground there is the haze itself; above the horizon the sky stays.
    // What stands between the eye and the aim, and airDepth.clear metres past it, keeps its colour; from there each building further off is paler.
    float fromAim = length(hit.xz - aim.xz), depthAir = 1. - exp(overview ? -pow(fromAim / hazeFar, 1.35) : -pow(max(0., away - airClear) / airFar, 1.1));
    float haze = max(depthAir, smoothstep(reach.x, reach.y, fromAim));
    // A face cut at the end of what is drawn reads deeper than it is. From above, its depth would move it towards the middle,
    // so the point where the sight line meets the ground where the camera looks counts too.
    if (overview) haze = max(haze, smoothstep(reach.x, reach.y, length(hit.xz + forward.xz * (aim.y - hit.y) / forward.y - aim.xz)));
    // From above with the far ground past the tiles, the air thickens towards the far side of the picture as towards a horizon,
    // and covers the ground only where the far ground ends.
    // The air of a map seen from above stays thin, as over a model on a table: at most 45% over the far side of the picture.
    if (overview && farEnd > 0.) haze = max(.45 * (1. - exp(-pow(max(0., dot(hit - aim, forward) + 200.) / (hazeFar * 1.6), 1.5))), smoothstep(farEnd * .75, farEnd, fromAim));
    // On the ground with the ridges drawn, what stands above the horizon thins its haze as the air near the ground is thickest:
    // the ridges past the end read as a pale silhouette and fade out where the ring ends. Ground at the horizon keeps the haze it had.
    if (!overview && ridgeEnd > 0.) {
      float lift = smoothstep(-.005, .035, ray.y / max(away, 1.));
      float high = max(1. - exp(-pow(fromAim / (hazeFar * 4.), 1.2)), smoothstep(ridgeEnd * .85, ridgeEnd, away));
      // A tower's top is as pale as its foot. Only the ridges past what is drawn keep the thinner air.
      high = max(high, depthAir * clamp(3.5 - 2.5 * fromAim / reach.y, 0., 1.));
      haze = mix(haze, high, lift);
    }
    if (depth == 1.) haze = overview || ray.y < 0. ? 1. : 0.;
    if (overview) {
      scene = mix(scene, hazeColor, haze);
    } else {
      float aim = dot(ray / away, sun), forward = max(0., aim);
      vec3 far = hazeColor * (.90 + .35 * pow(forward, 3.)) + sunMist * .10 * pow(forward, 8.);
      scene = mix(scene, far, haze);
      float through = exp(-total.g);
      float phase = .14 + .80 * pow(.5 + .5 * aim, 3.5) + 1.9 * pow(forward, 12.);
      scene = scene * through + mistColor * (1. - through) + sunMist * phase * total.r;
    }
    #endif
    // Four soft reads of each smaller copy hide its squares.
    vec3 spread = vec3(0.);
    for (int level = 0; level < 4; level++) {
      vec2 soft = .6 / vec2(textureSize(glow, level));
      for (int i = 0; i < 4; i++) spread += textureLod(glow, at + (vec2(i & 1, i >> 1) * 2. - 1.) * soft, float(level)).rgb;
    }
    scene += spread * glowAmount * .25;
    vec2 side = at - .5;
    if (!overview) scene *= 1. - .34 * smoothstep(.16, .62, dot(side, side) * 1.15);
    gl_FragColor = vec4(scene, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  }`;

const flightShader = `
  varying vec2 at;
  uniform sampler2D picture, depthMap, glow;
  uniform mat4 toWorld;
  uniform vec3 eye, hazeColor, horizon, zenith, sun, sunColor;
  uniform float flight;
  ${skyGradient}
  void main() {
    vec3 color = texture2D(picture, at).rgb;
    float depth = texture2D(depthMap, at).r;
    if (depth < 1.) {
      vec4 p = toWorld * vec4(vec3(at, depth) * 2. - 1., 1.);
      vec3 ray = p.xyz / p.w - eye;
      float away = length(ray);
      vec3 sky = openSky(ray / away, horizon, zenith, sun, sunColor, flight);
      float haze = 1. - exp(-max(0., away - 1300.) / 7600.);
      color = mix(color, mix(hazeColor, sky, smoothstep(4500., 19000., away)), haze);
      color = mix(color, sky, smoothstep(16000., 23500., away));
    }
    color += textureLod(glow, at, 1.5).rgb * .12;
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const shrinkShader = `
  varying vec2 at;
  uniform sampler2D source;
  uniform vec2 texel;
  void main() {
    vec3 sum = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec3 part = min(texture2D(source, at + (vec2(i & 1, i >> 1) * 2. - 1.) * texel).rgb, vec3(12.));
      float bright = max(part.r, max(part.g, part.b));
      sum += part * max(0., bright - 1.) / max(bright, .001);
    }
    gl_FragColor = vec4(sum * .25, 1.);
  }`;

/** 땅에서 볼 때 공기가 쌓이는 거리. 보는 지점을 `clear`(m) 지난 곳부터 옅어지고, 빛마다 정한 공기 거리의 `far`배에서 셋 중 둘이 공기색이 된다. */
const airDepth = { clear: 60, far: .39 };

// 정본: [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
/** Draws the scene in full range, then adds air, glow and the final colours in one pass. */
/** The ground the mist lies on, `seconds` later: it follows the ground under the look within about a second, so a drive over a hill does not pump the mist.
 * After a leap to another place it is there at once. */
export function settleMist(floor, ground, seconds) {
  return Math.abs(ground - floor) > 40 ? ground : floor + (ground - floor) * (1 - Math.exp(-2.5 * Math.min(.1, Math.max(0, seconds))));
}

export function makeFilm(renderer, { board, sun, detail, river, riverArea, keep = false }) {
  const type = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some(name => renderer.extensions.has(name)) ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const samples = touch ? 0 : 4, picture = new THREE.WebGLRenderTarget(1, 1, { type, samples, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  const small = () => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
  const explore = [small(), small()], combat = [small(), small()], glow = small();
  let [air, mirror] = explore, combatReady = false, primed;
  glow.texture.generateMipmaps = true;
  glow.texture.minFilter = THREE.LinearMipmapNearestFilter;
  const value = item => ({ value: item });
  const shared = { depthMap: value(picture.depthTexture), toWorld: value(new THREE.Matrix4()), eye: value(new THREE.Vector3()), overview: value(false), hazeColor: value(new THREE.Color()), toScreen: value(new THREE.Matrix4()),
    sun: value(new THREE.Vector3()), sunMist: value(new THREE.Color()) };
  const pass = (fragmentShader, uniforms, options) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...options });
  const airPass = pass(airShader, {
    ...shared, shadowMap: value(null), shadowMatrix: value(sun.shadow.matrix), detail: value(detail), river: value(river),
    mist: value(new THREE.Vector4()), area: value(riverArea), texel: value(new THREE.Vector2()),
    seconds: value(0), reach: value(230), spread: value(1), riverMist: value(0), steps: value(20), corners: value(12),
  });
  const mirrorPass = pass(mirrorShader, { ...shared, picture: value(picture.texture), detail: value(detail), skyTop: value(new THREE.Color()) }, { defines: { STEPS: 22 } });
  const filmPass = pass(filmShader, {
    ...shared, picture: value(picture.texture), air: value(air.texture), glow: value(glow.texture),
    mistColor: value(new THREE.Color()), mirror: value(mirror.texture),
    airTexel: value(new THREE.Vector2()), aim: value(new THREE.Vector3()), forward: value(new THREE.Vector3(0, -1, 0)), reach: value(new THREE.Vector2(drawReach * hazeFrom, drawReach)), hazeFar: value(1500), airClear: value(0), airFar: value(1500), glowAmount: value(.1), farEnd: value(0), ridgeEnd: value(0), mirrors: value(false), overviewCorners: value(.45),
  }, { toneMapped: true });
  // 휴대폰과 태블릿은 화소마다 네 번 찍는 다듬기 대신 마지막 그림에서 가장자리를 다듬는다.
  if (!picture.samples) filmPass.defines.EDGES = 1;
  if (board) {
    filmPass.defines.BOARD = 1;
    filmPass.uniforms.boardBase = value(board.base);
  }
  const flightPass = pass(flightShader, {
    ...shared, picture: value(picture.texture), glow: value(glow.texture), horizon: value(new THREE.Color()), zenith: value(new THREE.Color()), sunColor: value(new THREE.Color()), flight: value(1),
  }, { toneMapped: true });
  const shrink = pass(shrinkShader, { source: value(picture.texture), texel: value(new THREE.Vector2()) });
  // Measuring tools compare models without the air and the final grade: the picture as drawn, tone-mapped only.
  const rawPass = pass('varying vec2 at; uniform sampler2D picture; void main() { gl_FragColor = texture2D(picture, at);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', { picture: value(picture.texture) }, { toneMapped: true });
  const ends = { above: drawReach, street: drawReach };
  let laid = false, settledAt = 0;
  let wet = false, plain = false, part = 2, raw = false, over;
  const quad = new FullScreenQuad(), size = new THREE.Vector2();
  // From above, the still part of the map is drawn once while the camera stays; it brings the air of its corners.
  const cache = makeStaticCache(renderer, picture, keep);

  function draw(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }
  /** 공기와 반사를 얹어 화면에 옮긴다. `above` 는 위에서 보는 모습이다. */
  function finish(above, camera, output) {
    shared.overview.value = above;
    const end = above ? ends.above : ends.street;
    filmPass.uniforms.reach.value.set(end * hazeFrom, end);
    if (!cache.on) draw(airPass, air);
    const mirrored = filmPass.uniforms.mirrors.value = wet && !plain && !above;
    if (mirrored) {
      shared.toScreen.value.copy(shared.toWorld.value).invert();
      draw(mirrorPass, mirror);
    }
    draw(filmPass, output);
  }
  /** 앞서 옮긴 화면 위에 `share` 만큼 덮어 그린다. 섞는 방식만 바꾸므로 셰이더를 다시 엮지 않는다. */
  function cover(share, work) {
    const { autoClear } = renderer;
    Object.assign(filmPass, { blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: share });
    renderer.autoClear = false;
    try { work(); } finally { renderer.autoClear = autoClear; filmPass.blending = THREE.NormalBlending; }
  }
  function fitCombat() {
    const divisor = Math.max(4, part);
    const width = Math.ceil(size.x / divisor), height = Math.ceil(size.y / divisor);
    if (combat[0].width !== width || combat[0].height !== height) combatReady = false;
    for (const target of combat) target.setSize(width, height);
  }
  return {
    picture,
    /** Steps of the frame budget: no wet mirrors, then half the air at a third of the size, then no multisampling. `on` false takes a step back. */
    lower(step, on = true) {
      if (step === 'mirror') plain = on;
      if (step === 'air') {
        part = on ? 3 : 2;
        airPass.uniforms.steps.value = on ? 10 : 20;
        airPass.uniforms.corners.value = on ? 6 : 12;
      }
      if (step === 'samples' && samples && picture.samples !== (on ? 0 : samples)) {
        picture.samples = on ? 0 : samples;
        picture.dispose();
        cache.invalidate();
        // 엮어 둔 두 벌은 재질이 함께 들고 있어 되돌릴 때 다시 엮지 않는다.
        if (on) filmPass.defines.EDGES = 1; else delete filmPass.defines.EDGES;
        filmPass.needsUpdate = true;
      }
    },
    resize(battle) {
      renderer.getDrawingBufferSize(size);
      picture.setSize(size.x, size.y);
      measurePixels(size.y);
      cache.resize();
      for (const target of explore) target.setSize(Math.ceil(size.x / part), Math.ceil(size.y / part));
      fitCombat();
      [air, mirror] = battle ? combat : explore;
      filmPass.uniforms.air.value = air.texture;
      filmPass.uniforms.mirror.value = mirror.texture;
      glow.setSize(Math.max(16, size.x >> 2), Math.max(16, size.y >> 2));
      airPass.uniforms.texel.value.set(1 / air.width, 1 / air.height);
      shrink.uniforms.texel.value.set(1 / size.x, 1 / size.y);
      filmPass.uniforms.airTexel.value.set(1 / air.width, 1 / air.height);
    },
    light(profile, floor, waterY) {
      const { air: own } = profile, a = airPass.uniforms, f = filmPass.uniforms;
      // While the light flows the mist keeps the ground it has: `settle` moves it.
      if (!profile.flowing || !laid) a.mist.value.set(own.density, own.height, floor, waterY);
      else a.mist.value.set(own.density, own.height, a.mist.value.z, waterY);
      laid = true;
      a.riverMist.value = own.river;
      f.sun.value.set(...seenSun(profile)).normalize();
      f.sunMist.value.set(profile.sun.color).multiplyScalar(own.sun);
      f.mistColor.value.set(own.color);
      shared.hazeColor.value.set(profile.fog);
      flightPass.uniforms.horizon.value.set(profile.sky.horizon ?? profile.fog);
      flightPass.uniforms.zenith.value.set(profile.sky.gradient[0]);
      flightPass.uniforms.sunColor.value.set(profile.sun.color);
      flightPass.uniforms.flight.value = profile.sky.flight ?? 0;
      shared.sun.value.copy(f.sun.value);
      mirrorPass.uniforms.skyTop.value.set(profile.sky.gradient[0]);
      wet = own.wet > .05;
      f.hazeFar.value = own.far;
      f.glowAmount.value = own.glow;
      cache.invalidate();
    },
    /** Where the river lies: `cover` is 1 over it, on the ground of `area` (corner and size). Its mist rises there. */
    river(cover, area) {
      airPass.uniforms.river.value = cover;
      airPass.uniforms.area.value.copy(area);
      cache.invalidate();
    },
    /** Lets the mist follow the ground under the look as the camera moves. `at` is the clock of the picture in seconds. */
    settle(ground, at) {
      const { mist } = airPass.uniforms;
      mist.value.z = settleMist(mist.value.z, ground, at - settledAt);
      settledAt = at;
    },
    /** 위에서 보는 모습과 땅에서 보는 모습(`street`)이 안개로 덮는 끝. 바뀌는 동안에는 두 모습을 함께 그린다. */
    reach(end, street = end) { ends.above = end; ends.street = street; },
    /** `false` shows the picture without air, mirrors, glow and grade. */
    post(on) { raw = !on; },
    /** 다 그린 화면 위에 덧그릴 것. 전투의 적 표시와 조준 상자가 쓴다. */
    over(next) { over = next; },
    warmTarget() { return new THREE.WebGLRenderTarget(1, 1, { type, samples: picture.samples }); },
    /** How far the far ground reaches from where the camera looks, or 0 when it is not drawn. */
    far(end, ridges = 0) { filmPass.uniforms.farEnd.value = end; filmPass.uniforms.ridgeEnd.value = ridges; },
    prepareExplore() {
      // The opening canvas is still detached. Prime the ground view's actual targets and screen program here.
      airPass.uniforms.shadowMap.value = sun.shadow.map.depthTexture;
      draw(airPass, air);
      draw(mirrorPass, mirror);
      draw(filmPass, null);
    },
    /** 비행 없이 바로 연 지도에서 젖은 길의 반사를 한 번 그려 둔다. 첫 그림이 마른 시각이면 길이 젖은 시각으로 바뀔 때 셰이더를 새로 엮었다. */
    prepareMirror() {
      const before = renderer.getRenderTarget();
      try { draw(mirrorPass, mirror); } finally { renderer.setRenderTarget(before); }
    },
    /** 전투의 첫 그림이 처음 쓰는 화면 셰이더와 버퍼를 준비한다. 비행 그림은 `over`를 그리지 않아서 여기서 한 번 그린다. */
    // 착지할 때 탐색용 버퍼를 반납하고 다시 만들지 않도록 전투 크기로 미리 그린다.
    prepareBattle() {
      renderer.getDrawingBufferSize(size);
      fitCombat();
      if (combatReady && primed === over) return;
      const before = renderer.getRenderTarget(), texel = airPass.uniforms.texel.value;
      try {
        texel.set(1 / combat[0].width, 1 / combat[0].height);
        airPass.uniforms.shadowMap.value = sun.shadow.map.depthTexture;
        draw(airPass, combat[0]);
        draw(mirrorPass, combat[1]);
        combatReady = true;
        renderer.setRenderTarget(null);
        over?.(renderer);
        primed = over;
      } finally {
        texel.set(1 / air.width, 1 / air.height);
        renderer.setRenderTarget(before);
      }
    },
    render(scene, camera, seconds, target, output = null) {
      filmPass.uniforms.aim.value.copy(target);
      filmPass.uniforms.airClear.value = camera.position.distanceTo(target) + airDepth.clear;
      filmPass.uniforms.airFar.value = filmPass.uniforms.hazeFar.value * airDepth.far;
      camera.getWorldDirection(filmPass.uniforms.forward.value);
      cache.render(scene, camera);
      if (raw) return draw(rawPass, output);
      camera.updateMatrixWorld();
      shared.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      shared.eye.value.copy(camera.position);
      if (camera.userData.seoulFlight) {
        draw(shrink, glow);
        return draw(flightPass, output);
      }
      const above = !camera.isPerspectiveCamera || camera.userData.mapAerial === true, { mapShare: share } = camera.userData;
      airPass.uniforms.seconds.value = seconds;
      airPass.uniforms.spread.value = camera.projectionMatrix.elements[5] / 2;
      airPass.uniforms.shadowMap.value = sun.shadow.map.depthTexture;
      filmPass.uniforms.overviewCorners.value = cache.on ? 0 : .45;
      draw(shrink, glow);
      finish(above && share === undefined, camera, output);
      if (above && share !== undefined) cover(share, () => finish(true, camera, output));
      over?.(renderer);
    },
    dispose() {
      for (const target of [picture, ...explore, ...combat, glow]) target.dispose();
      picture.depthTexture.dispose();
      for (const material of [airPass, mirrorPass, filmPass, flightPass, shrink, rawPass]) material.dispose();
      cache.dispose();
      quad.dispose();
    },
  };
}
