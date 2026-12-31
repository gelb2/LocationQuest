import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile } from './compile.mjs';
import { pictureOf, runtime } from './runtime.mjs';

const film = readFileSync(new URL('../../game-map/src/world-real/film.js', import.meta.url), 'utf8');
const finish = film.split('const filmShader = `')[1].split('`;')[0];

test('가장자리의 가운데 색과 반사에 쓰는 알파는 같고 가운데 읽기 한 번이 빠진다', () => {
  const edges = finish.split('#ifdef EDGES')[1].split('#endif')[0];
  const color = finish.match(/vec4 color = texture2D\(picture, at\);\s+#ifdef EDGES\s+(color.rgb = smoothEdges\(.+;)/)[1];
  assert.match(color, /smoothEdges\(at, 1\. \/ vec2\(textureSize\(picture, 0\)\), color\.rgb\)/);
  const oldEdges = edges.replace(', vec3 mid)', ')')
    .replace('mid = mid / (1. + max(mid.r, max(mid.g, mid.b)));', '')
    .replace('m = dot(mid, eyes);', 'm = dot(tame(uv), eyes);');
  const wrap = (code, args) => `uniform sampler2D picture; uniform vec2 at, texel;
    ${code}
    void main() { vec4 color = texture2D(picture, at); color.rgb = smoothEdges(${args}); result = color; }`;
  let reads = 0;
  const shader = code => compile(code, { result: 'vec4' }).run({
    ...runtime, read(map, at, lod) { reads++; return map.sample(at, lod); },
  });
  const before = shader(wrap(oldEdges, 'at, texel')), after = shader(wrap(edges, 'at, texel, color.rgb'));
  const width = 17, height = 13, picture = pictureOf({ image: {
    width, height, data: Float32Array.from({ length: width * height * 4 }, (_, i) => i % 4 === 3 ? (i % 127) / 127 : (i * 739 % 991) / 155),
  } });
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const values = { picture, at: [(x + .5) / width, (y + .5) / height], texel: [1 / width, 1 / height] };
    reads = 0;
    before(values);
    const expected = values.result;
    assert.equal(reads, 10);
    reads = 0;
    after(values);
    assert.equal(reads, 9);
    assert.deepEqual(values.result, expected);
  }
});

test('하늘과 지면의 안개 값은 같고 하늘은 거리와 능선의 거듭제곱을 건너뛴다', () => {
  const haze = finish.match(/float haze;[^]*?\n    }(?=\n    if \(overview\) \{\n      scene = mix)/)[0];
  const before = `
    float fromAim = length(hit.xz - aim.xz), depthAir = 1. - exp(overview ? -pow(fromAim / hazeFar, 1.35) : -pow(max(0., away - airClear) / airFar, 1.1));
    float haze = max(depthAir, smoothstep(reach.x, reach.y, fromAim));
    if (overview) haze = max(haze, smoothstep(reach.x, reach.y, length(hit.xz + forward.xz * (aim.y - hit.y) / forward.y - aim.xz)));
    if (overview && farEnd > 0.) haze = max(.45 * (1. - exp(-pow(max(0., dot(hit - aim, forward) + 200.) / (hazeFar * 1.6), 1.5))), smoothstep(farEnd * .75, farEnd, fromAim));
    if (!overview && ridgeEnd > 0.) {
      float lift = smoothstep(-.005, .035, ray.y / max(away, 1.));
      float high = max(1. - exp(-pow(fromAim / (hazeFar * 4.), 1.2)), smoothstep(ridgeEnd * .85, ridgeEnd, away));
      high = max(high, depthAir * clamp(3.5 - 2.5 * fromAim / reach.y, 0., 1.));
      haze = mix(haze, high, lift);
    }
    if (depth == 1.) haze = overview || ray.y < 0. ? 1. : 0.;
  `;
  let powers = 0;
  const shader = code => compile(`
    uniform bool overview;
    uniform float depth, away, hazeFar, airClear, airFar, farEnd, ridgeEnd;
    uniform vec2 reach;
    uniform vec3 hit, aim, forward, ray;
    void main() { ${code} result = haze; }
  `, { result: 'float' }).run({
    ...runtime, pow(a, b) { powers++; return runtime.pow(a, b); },
  });
  const old = shader(before), next = shader(haze);
  for (const depth of [0, .87, 1 - 2 ** -24, 1]) for (const overview of [false, true]) {
    for (const distance of [.1, 40, 310, 1250]) for (const y of [-100, 0, 200]) for (const farEnd of [0, 800]) for (const ridgeEnd of [0, 1600]) {
      const ray = [distance, y, -distance], values = { depth, overview, ray, hit: ray, away: overview ? 0 : Math.hypot(...ray),
        hazeFar: 400, airClear: 30, airFar: 360, farEnd, ridgeEnd, reach: [250, 800], aim: [15, 4, -20], forward: [.2, -.5, -.6] };
      powers = 0;
      old(values);
      const expected = values.result, expectedPowers = powers;
      powers = 0;
      next(values);
      assert.equal(values.result, expected);
      assert.equal(powers, depth === 1 ? 0 : expectedPowers);
    }
  }
});
