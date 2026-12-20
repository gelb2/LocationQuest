export const rapidCount = 20;

export const waterSky = `
  vec3 waterSky(float elevation, vec3 top, vec3 low) {
    return pow(max(mix(top, low, 1. - smoothstep(-.03, .50, elevation)), 0.), vec3(1.25));
  }
  vec3 duskSurface(vec3 water, vec3 color, vec3 top, vec3 low, float elevation, float dusk, float depth, bool softDusk) {
    vec3 sky = waterSky(elevation, top, low);
    vec3 open = mix(color * vec3(.62,.50,.46), sky, .46 + .36 * pow(1. - max(0., elevation), 3.));
    if (softDusk) {
      float horizon = 1. - smoothstep(.10, .59, elevation);
      vec3 evening = pow(max(mix(low, top, smoothstep(.16, .61, elevation)), 0.), vec3(1.25));
      float gray = dot(evening, vec3(.2126, .7152, .0722));
      vec3 reflected = mix(vec3(gray), evening, .58) * .70;
      open = mix(vec3(.023, .032, .050), reflected, .12 + .76 * horizon);
    }
    return mix(water, open, dusk * smoothstep(.03, .78, depth) * .94);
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
      varying vec4 reflectionUv;
      uniform vec3 color,sun,sunColor,skyTop,skyLow,fogColor;
      uniform float timeAt,fogDistance,detailScale,flowing,waterDusk;
      uniform bool softDusk;
      ${waterSky}
      uniform vec4 rapids[${rapidCount}];
      uniform sampler2D tDiffuse,detailNormals,bedColor,materialLayers;
      uniform vec3 drawAim;
      uniform float drawEnd;

      // One size of wavelet: its slope, and the slope the texture's smaller copies averaged away in this pixel.
      vec3 layer(vec2 uv) {
        vec3 t = texture2D(detailNormals, uv).rgb;
        vec2 s = t.rg * 2. - 1.;
        return vec3(s, max(0., t.b * .5 - dot(s, s)));
      }
      // Swells of 43 m, chop of 13 m and wavelets of 4.1 m and 1.3 m. What a pixel cannot hold roughens the water instead of vanishing.
      vec3 waves(vec2 at) {
        vec3 a = layer(at / 43.), b = layer(mat2(.8,-.6,.6,.8) * at / 13.), c = layer(mat2(.5,.87,-.87,.5) * at / 4.1), d = layer(mat2(-.28,.96,-.96,-.28) * at / 1.3);
        const vec4 k = vec4(.12, .26, .44, .38);
        return vec3(a.xy * k.x + b.xy * k.y + c.xy * k.z + d.xy * k.w, dot(vec4(a.z, b.z, c.z, d.z), k * k));
      }
      void main(){
        #include <clipping_planes_fragment>
        // Past the end of what is drawn the far ground shows the water.
        if (distance(point.xz, drawAim.xz) > drawEnd) discard;
        vec2 position = point.xz, run = normalize(stream + vec2(1e-4));
        vec3 eye = cameraPosition - point;
        vec3 view = isOrthographic ? normalize(vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)) : normalize(eye);
        float perPixel = max(length(dFdx(position)), length(dFdy(position)));

        // White water below every weir, stone row and low crossing. It fades as it runs on.
        float broken = 0.;
        for (int i = 0; i < ${rapidCount}; i++) {
          vec2 a = rapids[i].xy, along = rapids[i].zw - a;
          float part = clamp(dot(position - a, along) / dot(along, along), 0., 1.);
          vec2 away = position - a - along * part;
          float down = dot(away, run), aside = length(away - run * down);
          broken = max(broken, smoothstep(-1.2, .3, down) * exp(-max(0., down) / 7.5) * smoothstep(3., .4, aside));
        }

        // The surface is carried downstream in two overlapping turns, so it never stretches.
        float turn = timeAt * .10, first = fract(turn), second = fract(turn + .5), blend = abs(first * 2. - 1.);
        vec2 carried = run * (7. + 12. * broken), one = position - carried * first, two = position + 61. - carried * second;
        vec3 wave = mix(waves(one), waves(two), blend);
        // Near the bank the water is calmer.
        float calm = mix(.55, 1., smoothstep(.2, 6., shore)) * (1. + 2.2 * broken);
        vec2 slope = wave.xy * calm;
        float rough = wave.z * calm * calm;
        vec3 normal = normalize(vec3(slope.x, 1., slope.y));

        // Streaks of faster and slower water, drawn out along the current.
        float streak = 0.;
        for (int i = -3; i <= 3; i++) streak += texture2D(materialLayers, (position - run * (float(i) * 8. + timeAt * 1.1)) / 71.).r;
        // A lake's slow water has faint streaks; drawn as strongly as a river's they band the whole lake seen from above.
        streak = mix(.5, smoothstep(.36, .66, streak / 7.), flowing);

        vec3 bounce = reflect(-view, normal);
        float facing = max(0., dot(view, normal));
        float fresnel = .03 + .92 * pow(1. - facing, 4.2);
        vec3 sky = mix(skyTop, skyLow, 1. - smoothstep(-.03, .50, bounce.y));
        ${reflection?`
          // What stands around is mirrored, moved by the wavelets and drawn out up and down the picture as rippled water does.
          // A steep wavelet looks past what stands on the bank into the sky above it.
          vec2 uv = reflectionUv.xy / reflectionUv.w + slope * vec2(.08, .13);
          float smear = clamp(sqrt(rough) * .12, 0., .04);
          vec3 mirrored = (texture2D(tDiffuse, clamp(uv, .002, .998)).rgb * 2. + texture2D(tDiffuse, clamp(uv + vec2(0., smear), .002, .998)).rgb
            + texture2D(tDiffuse, clamp(uv - vec2(0., smear * .6), .002, .998)).rgb) * .25;
          sky = mix(sky, mirrored, (isOrthographic ? .55 : .86) * (1. - .7 * smoothstep(.12, .42, length(slope))));
        `:''}
        sky = ${reflection ? 'pow(max(sky, 0.), vec3(1.25))' : 'waterSky(bounce.y, skyTop, skyLow)'};

        // Gravel shows through at the bank, then green water, then the dark of the channel.
        vec4 basin = texture2D(materialLayers, position / 77.);
        float depth = smoothstep(.0, 11., shore + 2.4 * (basin.r - .5)) * .62 + smoothstep(6., 34., shore) * .38;
        vec3 gravel = texture2D(bedColor, (position + slope * 1.4) / 13.).rgb;
        vec3 bed = mix(vec3(.205,.180,.112), gravel * vec3(.86,.80,.62), .62);
        vec2 net = texture2D(detailNormals, position / 5.1 + timeAt * .03).rg + texture2D(detailNormals, position / 6.7 - timeAt * .026).gr - 1.;
        float sunlight = getShadowMask();
        bed *= .62 + .70 * sunlight * (1. + .55 * smoothstep(.10, .0, abs(net.x + net.y * .4)) * (1. - smoothstep(.05, .5, perPixel)));
        // Shallow water over the gravel is clearer and greener; the channel is deep teal.
        vec3 shallow = color * vec3(1.9,1.32,.80), deep = color * vec3(.62,.50,.46);
        vec3 body = mix(shallow, deep, smoothstep(.25, 1., depth)) * mix(.62, 1.42, streak);
        vec3 water = mix(bed, body, 1. - exp(-depth * 3.6)) * mix(.62, 1., sunlight);
        water = mix(water, sky, clamp(fresnel, 0., .94));

        // Sun: each wavelet that faces between the eye and the sun flashes; far off, where wavelets are smaller than a pixel,
        // the flashes merge into a wider sheen along the sun's path.
        vec3 middle = normalize(view + sun);
        float lean = max(dot(normal, middle), 1e-3), lean2 = lean * lean, spread = .0018 + rough;
        float lobe = exp((lean2 - 1.) / (lean2 * spread)) / (3.14159 * spread * lean2 * lean2);
        float glance = .02 + .98 * pow(1. - max(0., dot(view, middle)), 5.);
        water += sunColor * sunlight * lobe * glance * max(0., dot(normal, sun)) / (4. * max(facing, .2)) * .9;
        // Single wavelets flash, most of all towards the sun.
        vec2 spot = (position - run * timeAt * .6) / max(perPixel * 2.4, .22), cell = floor(spot);
        float flash = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5);
        flash = smoothstep(.955, 1., flash) * smoothstep(.3, 1., sin(timeAt * 2.6 + flash * 900.)) * smoothstep(.5, .12, length(spot - cell - .5));
        float path = isOrthographic ? .34 : pow(max(0., dot(normalize(vec3(-view.x, 0., -view.z)), normalize(vec3(sun.x, 0., sun.z)))), 2.) * pow(1. - max(0., view.y), 1.5);
        float shimmer = softDusk ? mix(1., .45, waterDusk) : 1.;
        water += sunColor * sunlight * flash * (path + min(lobe * .02, 1.)) * (.35 + .65 * streak) * 8. * shimmer;

        // Foam: torn white water, and a broken line that laps where the water meets the bank.
        float tear = mix(texture2D(materialLayers, one / 9.).r * .55 + texture2D(materialLayers, one / 3.1).g * .45, texture2D(materialLayers, two / 9.).r * .55 + texture2D(materialLayers, two / 3.1).g * .45, blend) * .8 + .18;
        float froth = smoothstep(.80 - .46 * broken, .96 - .26 * broken, tear + .12) * smoothstep(.04, .22, broken);
        float lap = shore - .18 * sin(timeAt * 1.15 + dot(position, vec2(.31, .17))) - .2;
        float lace = texture2D(materialLayers, one / 1.7).g * .5 + texture2D(materialLayers, two / 1.1).r * .5;
        froth = max(froth, (1. - smoothstep(.05, .7, lap)) * smoothstep(-.2, .05, lap) * smoothstep(.34, .58, lace * .6 + tear * .4) * .72);
        water = mix(water, (sunColor * .62 + skyLow * .34) * mix(.6, 1., sunlight), clamp(froth, 0., .92));

        gl_FragColor = vec4(duskSurface(water, color, skyTop, skyLow, view.y, waterDusk, depth, softDusk), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
}
