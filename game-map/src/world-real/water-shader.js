export const rapidCount = 20;

export const waterSky = `
  vec3 waterSky(float elevation, vec3 top, vec3 low) {
    return pow(max(mix(top, low, 1. - smoothstep(-.03, .50, elevation)), 0.), vec3(1.25));
  }
  vec3 duskSurface(vec3 water, vec3 color, vec3 top, vec3 low, float elevation, float dusk, float depth, bool softDusk, vec4 seen) {
    vec3 sky = waterSky(elevation, top, low);
    vec3 open = mix(color * vec3(.62,.50,.46), mix(sky, seen.rgb, seen.a), .46 + .36 * pow(1. - max(0., elevation), 3.));
    if (softDusk) {
      float horizon = 1. - smoothstep(.10, .59, elevation);
      vec3 evening = mix(pow(max(mix(low, top, smoothstep(.16, .61, elevation)), 0.), vec3(1.25)), seen.rgb, seen.a);
      float gray = dot(evening, vec3(.2126, .7152, .0722));
      vec3 reflected = mix(vec3(gray), evening, .58) * .70;
      open = mix(vec3(.023, .032, .050), reflected, .12 + .76 * horizon);
    }
    return mix(water, open, dusk * smoothstep(.03, .78, depth) * .94);
  }`;

/** Where the riverbed is read: a slow bend of the river keeps the broad patches from repeating at one spacing. Bent per vertex, as the bend is far longer than a triangle. */
export const waterBed = `
  vec2 riverbedAt(vec2 at) {
    return (at + 120. * vec2(sin(dot(at, vec2(.0011, .0037)) + .7), sin(dot(at, vec2(-.0029, .0016)) + 2.1))) / vec2(830., 370.);
  }`;

/** Sandbars and deep channels of the wide river near the eye: x bar, y channel. Read from the broad patches of the material picture. */
const waterRelief = `
  vec2 riverbedRelief(vec2 bed, float shore, float away) {
    float near = deepRiver * (1. - smoothstep(140., 430., away));
    if (near <= 0.) return vec2(0.);
    vec2 patches = textureLod(materialLayers, bed, 3.).rg;
    float middle = smoothstep(18., 40., shore);
    return near * vec2(smoothstep(.54, .66, patches.x) * smoothstep(9., 20., shore) * (1. - .45 * middle), smoothstep(.31, .45, patches.y) * middle);
  }`;

export const waterWaves = `
      float randomAt(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * .1031);
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      float swellAt(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3. - 2. * f);
        return mix(mix(randomAt(i), randomAt(i + vec2(1., 0.)), f.x),
                   mix(randomAt(i + vec2(0., 1.)), randomAt(i + 1.), f.x), f.y);
      }
      vec3 waves(vec2 at, float pixel, float seconds) {
        vec2 drift = vec2(sin(dot(at, vec2(.077,.071)) + .8 * sin(at.x * .14)),
                          sin(dot(at, vec2(-.064,.081)) + .9 * sin(at.y * .16)));
        vec2 broad = mat2(.84, -.54, .54, .84) * (at + drift * 4.) / vec2(13.1, 5.6);
        vec2 chop = mat2(.32, -.95, .95, .32) * (at + drift * 1.3) / vec2(3.9, 1.05);
        broad.x -= seconds * .115;
        chop.y += seconds * .34;
        float reach = 1. - smoothstep(.09, .86, pixel);
        float wide = 1. - smoothstep(.36, 4.8, pixel);
        float a = swellAt(broad) - .5, b = swellAt(chop) - .5;
        vec2 slope = a * wide * vec2(.16, .27) + b * reach * vec2(-.21, .11);
        return vec3(slope, .014 + (1. - reach) * .022);
      }
`;

export const waterAerial = `
  vec3 aerialSurface(vec2 at, vec3 view, vec3 color, vec3 sun, vec3 sunColor, vec3 top, vec3 low, float dusk, float seconds, float depth, bool softDusk, vec2 relief) {
    float pixel = max(length(dFdx(at)), length(dFdy(at)));
    vec3 wave = waves(at, pixel, seconds);
    vec3 normal = normalize(vec3(wave.x * .38, 1., wave.y * .38));
    vec3 bounce = reflect(-view, normal);
    float fresnel = .03 + .92 * pow(1. - max(0., dot(view, normal)), 4.2);
    vec3 deep = color * vec3(.62,.50,.46), shallow = color * vec3(1.65, 1.17, .74);
    vec3 bed = vec3(.18, .148, .091) * (.93 + .7 * wave.y);
    vec3 water = mix(mix(bed, mix(shallow, deep, depth), .55 + .45 * depth - .3 * relief.x), waterSky(bounce.y, top, low), fresnel);
    water = duskSurface(water, color, top, low, bounce.y, dusk, depth, softDusk, vec4(0.));
    water *= 1. + dusk * .25 * relief.x - .2 * relief.y;
    return water + sunColor * pow(max(0., dot(bounce, sun)), 110.) * (.09 + .8 * abs(wave.x));
  }`;

export function waterFragment(reflection) {
  return `
      #include <common>
      #include <clipping_planes_pars_fragment>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      varying vec3 point;
      varying float shore;
      varying vec2 stream;
      varying vec2 bedAt;
      varying vec4 reflectionUv;
      uniform vec3 color,sun,sunColor,skyTop,skyLow,fogColor;
      uniform float timeAt,fogDistance,detailScale,flowing,waterDusk,deepRiver;
      uniform bool softDusk, aerial;
      ${waterSky}
      uniform vec4 rapids[${rapidCount}];
      uniform sampler2D tDiffuse,detailNormals,bedColor,materialLayers;
      uniform vec3 drawAim;
      uniform float drawEnd;

      ${waterRelief}
      ${waterWaves}
      ${waterAerial}
      // One size of wavelet from the picture: slope, and the slope its smaller copies averaged away.
      vec3 layer(vec2 uv) {
        vec3 texel = texture2D(detailNormals, uv).rgb;
        vec2 slope = texel.rg * 2. - 1.;
        return vec3(slope, max(0., texel.b * .5 - dot(slope, slope)));
      }
      // The same picture taken from another place every few metres, so a short tile never lines up into a weave. Blending keeps the strength of the slope.
      vec3 scattered(vec2 uv, float place) {
        vec2 across = dFdx(uv), down = dFdy(uv);
        float at = place * 9., here = floor(at), part = smoothstep(.2, .8, at - here);
        vec3 one = textureGrad(detailNormals, uv + fract(vec2(.7549, .5698) * here), across, down).rgb;
        vec3 two = textureGrad(detailNormals, uv + fract(vec2(.7549, .5698) * (here + 1.)), across, down).rgb;
        vec2 first = one.rg * 2. - 1., second = two.rg * 2. - 1.;
        float keep = inversesqrt(part * part + (1. - part) * (1. - part));
        float bumpy = mix(max(0., one.b * .5 - dot(first, first)), max(0., two.b * .5 - dot(second, second)), part);
        return vec3(mix(first, second, part) * keep, bumpy);
      }
      // Swell of 43 m, ripples of 13 m, and wavelets of 4.1 and 1.3 m, each drifting at its own pace.
      vec3 wavelets(vec2 at, float seconds) {
        at += 3. * vec2(sin(dot(at, vec2(.077,.071)) + .8 * sin(at.x * .14)),
                        sin(dot(at, vec2(-.064,.081)) + .9 * sin(at.y * .16)));
        vec3 a = layer(at / 43. + seconds * vec2(.0049,.0019));
        vec3 b = layer(mat2(.8,-.6,.6,.8) * at / 13. + seconds * vec2(-.0092,.0208));
        vec3 c = scattered(mat2(.5,.87,-.87,.5) * at / 4.1 + seconds * vec2(.061,-.054), textureLod(materialLayers, at / 71., 2.).r);
        // The smallest wavelets bend with the larger ones and come and go in gusts, so their short repeat never lines up into a weave.
        vec2 bent = at + 1.7 * b.xy + .9 * c.xy;
        float place = textureLod(materialLayers, at / 23., 2.).g;
        vec3 d = scattered(mat2(-.28,.96,-.96,-.28) * bent / 1.3 + seconds * vec2(-.146,-.177), place);
        float gust = smoothstep(.38, .62, textureLod(materialLayers, at / 61. + seconds * vec2(.0061,.0033), 2.).r);
        vec4 k = vec4(.12, .26, mix(.30, .46, gust), mix(.10, .36, gust));
        return vec3(a.xy * k.x + b.xy * k.y + c.xy * k.z + d.xy * k.w, dot(vec4(a.z, b.z, c.z, d.z), k * k));
      }
      void main(){
        #include <clipping_planes_fragment>
        // Past the end of what is drawn the far ground shows the water.
        if (distance(point.xz, drawAim.xz) > drawEnd) discard;
        vec2 position = point.xz, run = normalize(stream + vec2(1e-4));
        vec3 eye = cameraPosition - point;
        float perPixel = max(length(dFdx(position)), length(dFdy(position)));
        // The flat map has no distance of its own: a pixel of 1 m reads as 1 km.
        float away = isOrthographic ? perPixel * 1000. : length(eye);
        vec3 view = isOrthographic ? normalize(vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)) : eye / away;
        vec2 relief = riverbedRelief(bedAt, shore, away);
        if (aerial) {
          float depth = mix(.12, 1., smoothstep(1., 13., shore));
          gl_FragColor = vec4(aerialSurface(position, view, color, sun, sunColor, skyTop, skyLow, waterDusk, timeAt, depth, true, relief), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        // White water below every weir, stone row and low crossing. It fades as it runs on.
        float broken = 0.;
        for (int i = 0; i < ${rapidCount}; i++) {
          vec2 a = rapids[i].xy, along = rapids[i].zw - a;
          float part = clamp(dot(position - a, along) / dot(along, along), 0., 1.);
          vec2 away = position - a - along * part;
          float down = dot(away, run), aside = length(away - run * down);
          broken = max(broken, smoothstep(-1.2, .3, down) * exp(-max(0., down) / 7.5) * (1. - smoothstep(.4, 3., aside)));
        }

        // Two overlapping pieces of the shoreline foam advect without stretching.
        float turn = timeAt * .10, first = fract(turn), second = fract(turn + .5), blend = abs(first * 2. - 1.);
        vec2 carried = run * (7. + 12. * broken), one = position - carried * first, two = position + 61. - carried * second;
        vec3 wave = wavelets(position, timeAt);
        // Near the bank the water is calmer.
        float calm = mix(.55, 1., smoothstep(.2, 6., shore)) * (1. + 2.2 * broken);
        vec2 slope = wave.xy * calm;
        float rough = wave.z * calm * calm;
        vec3 normal = normalize(vec3(slope.x, 1., slope.y));

        // Streaks of faster and slower water, drawn out along the current. Carried on without end, they would stretch wherever the current turns,
        // so like the foam two of them run 11 m each and take turns. Blending keeps their strength.
        vec2 paired = vec2(0.);
        for (int i = -1; i <= 1; i++) paired += vec2(texture2D(materialLayers, (position - run * (float(i) * 16. + first * 11.)) / 71.).r,
          texture2D(materialLayers, (position + 61. - run * (float(i) * 16. + second * 11.)) / 71.).r);
        float streak = .5 + (mix(paired.x, paired.y, blend) / 3. - .5) * inversesqrt(blend * blend + (1. - blend) * (1. - blend));
        // A lake's slow water has faint streaks; drawn as strongly as a river's they band the whole lake seen from above.
        streak = mix(.5, smoothstep(.36, .66, streak), flowing);

        vec3 bounce = reflect(-view, normal);
        float facing = max(0., dot(view, normal));
        float fresnel = .03 + .92 * pow(1. - facing, 4.2);
        vec3 sky = mix(skyTop, skyLow, 1. - smoothstep(-.03, .50, bounce.y));
        // What is mirrored, kept for the evening colour.
        vec4 seen = vec4(0.);
        ${reflection?`
          // What stands around is mirrored, moved by the wavelets and drawn out up and down the picture as rippled water does.
          // A steep wavelet looks past what stands on the bank into the sky above it.
          vec2 uv = reflectionUv.xy / reflectionUv.w + slope * vec2(.08, .13);
          float smear = clamp(sqrt(rough) * .12, 0., .04);
          vec3 mirrored = (texture2D(tDiffuse, clamp(uv, .002, .998)).rgb * 2. + texture2D(tDiffuse, clamp(uv + vec2(0., smear), .002, .998)).rgb
            + texture2D(tDiffuse, clamp(uv - vec2(0., smear * .6), .002, .998)).rgb) * .25;
          seen = vec4(pow(max(mirrored, 0.), vec3(1.25)), (isOrthographic ? .55 : .86) * (1. - .7 * smoothstep(.12, .42, length(slope))));
          sky = mix(sky, mirrored, seen.a);
        `:''}
        sky = ${reflection ? 'pow(max(sky, 0.), vec3(1.25))' : 'waterSky(bounce.y, skyTop, skyLow)'};

        // Gravel shows through at the bank, then green water, then the dark of the channel.
        vec4 basin = texture2D(materialLayers, position / 77.);
        float depth = smoothstep(.0, 11., shore + 2.4 * (basin.r - .5)) * .62 + smoothstep(6., 34., shore) * .38;
        // Over a sandbar the water is thinner and its sand and silt show through. The water keeps its own colour.
        float column = depth - .66 * relief.x;
        vec3 gravel = texture2D(bedColor, (position + slope * 1.4) / 13.).rgb;
        vec3 bed = mix(vec3(.205,.180,.112), gravel * vec3(.86,.80,.62), .62);
        vec2 net = texture2D(detailNormals, position / 5.1 + timeAt * .03).rg + texture2D(detailNormals, position / 6.7 - timeAt * .026).gr - 1.;
        float sunlight = getShadowMask();
        bed *= .62 + .70 * sunlight * (1. + .55 * (1. - smoothstep(.0, .10, abs(net.x + net.y * .4))) * (1. - smoothstep(.05, .5, perPixel)));
        // Shallow water over the gravel is clearer and greener; the channel is deep teal.
        vec3 shallow = color * vec3(1.9,1.32,.80), deep = color * vec3(.62,.50,.46);
        vec3 body = mix(shallow, deep, smoothstep(.25, 1., depth)) * mix(.62, 1.42, streak) * (1. - .3 * relief.y);
        vec3 water = mix(bed, body, 1. - exp(-column * 3.6)) * mix(.62, 1., sunlight);
        water = mix(water, sky, clamp(fresnel, 0., .94));
        // The evening colours the water and what it mirrors. Sun, flashes and foam are added on top.
        water = duskSurface(water, color, skyTop, skyLow, bounce.y, waterDusk, depth, softDusk, seen);
        water *= 1. + waterDusk * (.25 * relief.x - .2 * relief.y);
        float glare = softDusk ? mix(1., .45, waterDusk) : 1.;

        // Sun: each wavelet that faces between the eye and the sun flashes; far off, where wavelets are smaller than a pixel,
        // the flashes merge into a wider sheen along the sun's path.
        vec3 middle = normalize(view + sun);
        float lean = max(dot(normal, middle), 1e-3), lean2 = lean * lean, spread = .0018 + rough;
        float lobe = exp((lean2 - 1.) / (lean2 * spread)) / (3.14159 * spread * lean2 * lean2);
        float glance = .02 + .98 * pow(1. - max(0., dot(view, middle)), 5.);
        water += sunColor * sunlight * lobe * glance * max(0., dot(normal, vec3(sun.x, max(sun.y, .1736), sun.z))) / (4. * max(facing, .2)) * .9 * glare;
        // Single wavelets flash and go out, more of them toward the sun. Their cells double in size with distance and hold still between.
        float cellSize = .22 * exp2(floor(log2(max(perPixel * 2.4, .22) / .22)));
        vec2 spot = (position - vec2(.43, .42) * timeAt) / cellSize;
        float chance = randomAt(mod(floor(spot), 289.));
        float flash = smoothstep(.955, 1., chance) * smoothstep(.3, 1., sin(timeAt * 2.6 + chance * 900.))
          * (1. - smoothstep(.12, .5, length(fract(spot) - .5))) * (1. - smoothstep(.5, 2.5, perPixel));
        float path = isOrthographic ? .34
          : pow(max(0., dot(normalize(vec3(-view.x, 1e-5, -view.z)), normalize(vec3(sun.x, 0., sun.z)))), 2.) * pow(1. - max(0., view.y), 1.5);
        water += sunColor * sunlight * flash * (path + min(lobe * .02, 1.)) * (.35 + .65 * streak) * 8. * glare;

        // Foam: torn white water, and a broken line that laps where the water meets the bank.
        float tear = mix(texture2D(materialLayers, one / 9.).r * .55 + texture2D(materialLayers, one / 3.1).g * .45, texture2D(materialLayers, two / 9.).r * .55 + texture2D(materialLayers, two / 3.1).g * .45, blend) * .8 + .18;
        float froth = smoothstep(.80 - .46 * broken, .96 - .26 * broken, tear + .12) * smoothstep(.04, .22, broken);
        float lap = shore - .18 * sin(timeAt * 1.15 + dot(position, vec2(.31, .17))) - .2;
        float lace = texture2D(materialLayers, one / 1.7).g * .5 + texture2D(materialLayers, two / 1.1).r * .5;
        froth = max(froth, (1. - smoothstep(.05, .7, lap)) * smoothstep(-.2, .05, lap) * smoothstep(.34, .58, lace * .6 + tear * .4) * .72);
        water = mix(water, (sunColor * .62 + skyLow * .34) * mix(.6, 1., sunlight), clamp(froth, 0., .92));

        gl_FragColor = vec4(water, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
}
