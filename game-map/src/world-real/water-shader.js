export const rapidCount = 20;

export function waterFragment(reflection) {
  return `
      #include <common>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      varying vec3 point;
      varying float shore;
      varying vec2 stream;
      varying vec4 reflectionUv;
      uniform vec3 color,sun,sunColor,skyTop,skyLow,fogColor;
      uniform float timeAt,fogDistance,detailScale;
      uniform vec4 rapids[${rapidCount}];
      uniform sampler2D tDiffuse,detailNormals,bedColor,materialLayers;
      uniform vec3 drawAim;
      uniform float drawEnd;

      vec2 waves(vec2 at, float perPixel) {
        vec2 long_ = texture2D(detailNormals, at / 43.).rg * 2. - 1.;
        vec2 chop = texture2D(detailNormals, mat2(.8,-.6,.6,.8) * at / 13.).rg * 2. - 1.;
        vec2 fine = texture2D(detailNormals, mat2(.5,.87,-.87,.5) * at / 4.1).rg * 2. - 1.;
        return long_ * .11 * (1. - smoothstep(3., 14., perPixel)) + chop * .17 * (1. - smoothstep(.5, 3., perPixel)) + fine * .15 * (1. - smoothstep(.08, .7, perPixel));
      }
      void main(){
        // Past the end of what is drawn the far ground shows the water.
        if (distance(point.xz, drawAim.xz) > drawEnd) discard;
        vec2 position = point.xz, run = normalize(stream + vec2(1e-4));
        vec3 eye = cameraPosition - point;
        float distanceToEye = length(eye) / detailScale;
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
        vec2 slope = mix(waves(one, perPixel), waves(two, perPixel), blend) * (1. + 2.2 * broken) * mix(.55, 1., smoothstep(.2, 6., shore));
        vec3 normal = normalize(vec3(slope.x, 1., slope.y));

        // Streaks of faster and slower water, drawn out along the current.
        float streak = 0.;
        for (int i = -3; i <= 3; i++) streak += texture2D(materialLayers, (position - run * (float(i) * 8. + timeAt * 1.1)) / 71.).r;
        streak = smoothstep(.36, .66, streak / 7.);

        vec3 bounce = reflect(-view, normal);
        float fresnel = .05 + .90 * pow(1. - max(0., dot(view, normal)), 3.4);
        vec3 sky = mix(skyTop, skyLow, 1. - smoothstep(-.03, .50, bounce.y));
        ${reflection?`
          vec2 uv = reflectionUv.xy / reflectionUv.w;
          vec3 mirrored = texture2D(tDiffuse, clamp(uv + slope * vec2(.10,.17), .002, .998)).rgb;
          sky = mix(sky, mirrored, isOrthographic ? .55 : .86);
        `:''}
        sky = pow(max(sky, 0.), vec3(1.25));

        // Gravel shows through at the bank, then green water, then the dark of the channel.
        vec4 basin = texture2D(materialLayers, position / 77.);
        float depth = smoothstep(.0, 11., shore + 2.4 * (basin.r - .5)) * .62 + smoothstep(6., 34., shore) * .38;
        vec3 gravel = texture2D(bedColor, (position + slope * 1.4) / 13.).rgb;
        vec3 bed = mix(vec3(.205,.180,.112), gravel * vec3(.86,.80,.62), .62);
        vec2 net = texture2D(detailNormals, position / 5.1 + timeAt * .03).rg + texture2D(detailNormals, position / 6.7 - timeAt * .026).gr - 1.;
        float sunlight = getShadowMask();
        bed *= .62 + .70 * sunlight * (1. + .55 * smoothstep(.10, .0, abs(net.x + net.y * .4)) * (1. - smoothstep(.05, .5, perPixel)));
        vec3 shallow = color * vec3(1.9,1.22,.74), deep = color * vec3(.72,.54,.46);
        vec3 body = mix(shallow, deep, smoothstep(.30, 1., depth)) * mix(.62, 1.42, streak);
        vec3 water = mix(bed, body, 1. - exp(-depth * 3.6)) * mix(.62, 1., sunlight);
        water = mix(water, sky, clamp(fresnel, 0., .92));

        // Sun: a wide soft sheen and small flashes from single wavelets.
        vec3 middle = normalize(view + sun);
        water += sunColor * sunlight * pow(max(0., dot(normal, middle)), 90.) * 1.3;
        vec2 spot = (position - run * timeAt * .6) / max(perPixel * 2.4, .22), cell = floor(spot);
        float flash = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5);
        flash = smoothstep(.955, 1., flash) * smoothstep(.3, 1., sin(timeAt * 2.6 + flash * 900.));
        flash *= smoothstep(.5, .12, length(spot - cell - .5));
        float path = isOrthographic ? .34 : pow(max(0., dot(normalize(vec3(-view.x, 0., -view.z)), normalize(vec3(sun.x, 0., sun.z)))), 2.) * pow(1. - max(0., view.y), 1.5);
        water += sunColor * sunlight * flash * path * (.35 + .65 * streak) * 9.;

        // Foam: torn white water, and a thin broken line where the water meets the bank.
        float tear = mix(texture2D(materialLayers, one / 9.).r * .55 + texture2D(materialLayers, one / 3.1).g * .45, texture2D(materialLayers, two / 9.).r * .55 + texture2D(materialLayers, two / 3.1).g * .45, blend) * .8 + .18;
        float froth = smoothstep(.80 - .46 * broken, .96 - .26 * broken, tear + .12) * smoothstep(.04, .22, broken);
        froth = max(froth, (1. - smoothstep(.10, 1.5, shore)) * smoothstep(.55, .72, tear) * .5);
        water = mix(water, (sunColor * .62 + skyLow * .34) * mix(.6, 1., sunlight), clamp(froth, 0., .92));

        gl_FragColor = vec4(water, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
}
