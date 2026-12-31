import { mirrorBand } from './mirror-choice.js';

export const rapidCount = 20;
// 조각 한 변 960m를 거울과 같은 120m 칸으로 나눈다. 한강의 수심 변화는 물가에서 34m까지다.
export const bankSteps = 8, fullDepth = 34;
// 서울 657개 물 조각에서 한 조각에 이웃과 겹치는 구간은 최대 26개다(-14_6).
export const cutCount = 32;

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

/** Sandbars and deep channels of the wide river, away from the banks: x bar, y channel. Read from the broad patches of the material picture. */
export const waterRelief = `
  vec2 riverbedRelief(vec2 at, float offshore) {
    vec2 patches = textureLod(materialLayers, at / vec2(830., 370.), 3.).rg;
    return offshore * vec2(smoothstep(.54, .66, patches.x), smoothstep(.31, .45, patches.y));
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

/** 해를 비추는 물결. 가까운 물과 먼 물이 같은 자리에서 같은 때에 반짝인다. */
const waterFlash = `
  // Each wavelet that faces between the eye and the sun flashes. The middle is the direction halfway between them.
  float sunLobe(vec3 normal, vec3 middle, float rough) {
    float lean = max(dot(normal, middle), 1e-3), lean2 = lean * lean, spread = .0018 + rough;
    return exp((lean2 - 1.) / (lean2 * spread)) / (3.14159 * spread * lean2 * lean2);
  }
  // Single wavelets flash and go out. Their cells double in size with distance and hold still between.
  float waveletFlash(vec2 at, float pixel, float seconds) {
    float cellSize = .22 * exp2(floor(log2(max(pixel * 2.4, .22) / .22)));
    vec2 spot = (at - vec2(.43, .42) * seconds) / cellSize;
    float chance = randomAt(mod(floor(spot), 289.));
    return smoothstep(.955, 1., chance) * smoothstep(.3, 1., sin(seconds * 2.6 + chance * 900.))
      * (1. - smoothstep(.12, .5, length(fract(spot) - .5))) * (1. - smoothstep(.5, 2.5, pixel));
  }
  // How bright a flash is: more along the sun's path and on the faster water.
  float flashLight(float path, float lobe, float streak) { return (path + min(lobe * .02, 1.)) * (.35 + .65 * streak) * 8.; }`;

/** 멀리서 본 강물. `high` 가 1이면(높이 물러난 자유모드) 모래톱과 깊은 골, 물결의 반짝임을 가까운 강물과 같은 셈으로 그리고,
 * 가까운 강물이 거울에서 읽는 하늘가의 색 `haze` 를 비춘다. 0이면 모래톱의 밝기만 바꾼다. */
export const waterAerial = `${waterFlash}
  // Seen from high above, flashes lie over the whole river and do not follow the sun's path.
  const float highPath = .34;
  vec3 aerialSurface(vec2 at, vec3 view, vec3 color, vec3 sun, vec3 sunColor, vec3 top, vec3 low, vec3 haze, float dusk, float seconds, float depth, bool softDusk, vec2 relief, float high) {
    float pixel = max(length(dFdx(at)), length(dFdy(at)));
    vec3 wave = waves(at, pixel, seconds);
    vec3 normal = normalize(vec3(wave.x * .38, 1., wave.y * .38));
    vec3 bounce = reflect(-view, normal);
    float fresnel = .03 + .92 * pow(1. - max(0., dot(view, normal)), 4.2);
    vec3 deep = color * vec3(.62,.50,.46), shallow = color * mix(vec3(1.65, 1.17, .74), vec3(1.9, 1.32, .80), high);
    vec3 bed = vec3(.18, .148, .091) * (.93 + .7 * wave.y);
    float column = depth - .66 * high * relief.x;
    vec4 seen = vec4(pow(haze, vec3(1.25)), .86 * high);
    vec3 body = mix(shallow, deep, mix(depth, smoothstep(.25, 1., column), high)) * (1. - .3 * high * relief.y);
    vec3 water = mix(mix(bed, body, mix(.55 + .45 * depth, 1. - exp(-column * 3.6), high)), mix(waterSky(bounce.y, top, low), seen.rgb, seen.a), fresnel);
    water = duskSurface(water, color, top, low, bounce.y, dusk, depth, softDusk, seen);
    water *= 1. + mix(1., dusk, high) * (.25 * relief.x - .2 * relief.y);
    if (high > 0.) water += sunColor * high * waveletFlash(at, pixel, seconds) * flashLight(highPath, sunLobe(normal, normalize(view + sun), wave.z), .5) * (softDusk ? mix(1., .45, dusk) : 1.);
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
      varying vec4 reflectionUv;
      uniform vec3 color,sun,sunColor,skyTop,skyLow,fogColor;
      uniform float timeAt,fogDistance,detailScale,flowing,waterDusk,deepRiver,channel;
      uniform vec3 bankGrid;
      uniform vec4 bankWidths[${bankSteps * bankSteps / 4}];
      uniform vec4 bankCuts[${cutCount}];
      uniform ivec4 cutEnds;
      uniform vec3 mirrorFit; // the height the mirror lies at, how much of it shows, and whether water off that height loses it
      uniform bool softDusk, aerial;
      uniform float high; // 0 on the ground and in battle; 1 when free exploration looks from high above
      ${waterSky}
      uniform vec4 rapids[${rapidCount}];
      uniform sampler2D tDiffuse,detailNormals,bedColor,materialLayers;
      uniform vec3 drawAim;
      uniform float drawEnd;
      uniform float plainFrom; // metres from the eye where the smallest ripples read one place of the picture instead of two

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
      vec3 scattered(vec2 uv, float place, float plain) {
        vec2 across = dFdx(uv), down = dFdy(uv);
        float at = place * 9., here = floor(at), part = plain > 0. ? step(.5, at - here) : smoothstep(.2, .8, at - here);
        // Where only one of the two places counts, the other is not read. The colour is the same.
        vec3 one, two;
        if (part < 1.) one = textureGrad(detailNormals, uv + fract(vec2(.7549, .5698) * here), across, down).rgb;
        if (part > 0.) two = textureGrad(detailNormals, uv + fract(vec2(.7549, .5698) * (here + 1.)), across, down).rgb;
        else two = one;
        if (part >= 1.) one = two;
        vec2 first = one.rg * 2. - 1., second = two.rg * 2. - 1.;
        float keep = inversesqrt(part * part + (1. - part) * (1. - part));
        float bumpy = mix(max(0., one.b * .5 - dot(first, first)), max(0., two.b * .5 - dot(second, second)), part);
        return vec3(mix(first, second, part) * keep, bumpy);
      }
      vec4 foam(vec2 at, float size, vec2 across, vec2 down) { return textureGrad(materialLayers, at / size, across / size, down / size); }
      // Swell of 43 m, ripples of 13 m, and wavelets of 4.1 and 1.3 m, each drifting at its own pace.
      vec3 wavelets(vec2 at, float seconds) {
        at += 3. * vec2(sin(dot(at, vec2(.077,.071)) + .8 * sin(at.x * .14)),
                        sin(dot(at, vec2(-.064,.081)) + .9 * sin(at.y * .16)));
        vec3 a = layer(at / 43. + seconds * vec2(.0049,.0019));
        vec3 b = layer(mat2(.8,-.6,.6,.8) * at / 13. + seconds * vec2(-.0092,.0208));
        vec3 c = scattered(mat2(.5,.87,-.87,.5) * at / 4.1 + seconds * vec2(.061,-.054), textureLod(materialLayers, at / 71., 2.).r, 0.);
        // The smallest wavelets bend with the larger ones and come and go in gusts, so their short repeat never lines up into a weave.
        vec2 bent = at + 1.7 * b.xy + .9 * c.xy;
        float place = textureLod(materialLayers, at / 23., 2.).g;
        vec3 d = scattered(mat2(-.28,.96,-.96,-.28) * bent / 1.3 + seconds * vec2(-.146,-.177), place, step(plainFrom, distance(point, cameraPosition)));
        float gust = smoothstep(.38, .62, textureLod(materialLayers, at / 61. + seconds * vec2(.0061,.0033), 2.).r);
        vec4 k = vec4(.12, .26, mix(.30, .46, gust), mix(.10, .36, gust));
        return vec3(a.xy * k.x + b.xy * k.y + c.xy * k.z + d.xy * k.w, dot(vec4(a.z, b.z, c.z, d.z), k * k));
      }
      float widthAt(int x, int y) {
        int i = y * ${bankSteps} + x;
        return bankWidths[i / 4][i % 4];
      }
      // 네 칸의 반폭을 이은 뒤 한강의 물가 거리로 환산한다. 포말은 실제 거리인 shore를 쓴다.
      float riverDistance(vec2 at, inout vec2 flow, inout float strength) {
        if (channel == 0. || bankGrid.z == 0.) return shore;
        vec2 local = at - bankGrid.xy;
        vec2 p = clamp(local * bankGrid.z + ${(bankSteps - 1) * .5}, 0., ${bankSteps - 1}.);
        ivec2 lo = ivec2(p), hi = min(lo + 1, ${bankSteps - 1});
        vec2 f = fract(p);
        float width = mix(mix(widthAt(lo.x, lo.y), widthAt(hi.x, lo.y), f.x),
                          mix(widthAt(lo.x, hi.y), widthAt(hi.x, hi.y), f.x), f.y);
        float bank = width > 0. ? shore * (${fullDepth}. / width) : shore;
        // 조각 경계에서는 양쪽이 같은 단면을 쓴다. 수면을 나눈 한 변(8m) 안에서 안쪽 값으로 잇는다.
        float away = ${bankSteps / 2}. / bankGrid.z - max(abs(local.x), abs(local.y));
        if (away >= 8. || cutEnds.w == 0) return bank;
        bool vertical = abs(local.x) > abs(local.y);
        int side = vertical ? (local.x < 0. ? 0 : 2) : (local.y < 0. ? 1 : 3);
        float t = vertical ? local.y : local.x;
        ivec4 starts = ivec4(0, cutEnds.xyz);
        for (int i = starts[side]; i < cutEnds[side]; i++) {
          vec4 cut = bankCuts[i];
          float inset = min(t - cut.x, cut.y - t);
          if (inset < 0.) continue;
          float weight = 1. - smoothstep(.0, clamp(inset, .05, 8.), away);
          if (dot(cut.zw, cut.zw) > 0.) {
            flow = mix(flow, cut.zw, weight);
            strength = mix(strength, 1., weight);
          }
          return mix(bank, inset * max(1., ${fullDepth * 2}. / (cut.y - cut.x)), weight);
        }
        return bank;
      }
      void main(){
        #include <clipping_planes_fragment>
        // Past the end of what is drawn the far ground shows the water.
        if (distance(point.xz, drawAim.xz) > drawEnd) discard;
        vec2 position = point.xz;
        vec3 eye = cameraPosition - point;
        vec3 view = isOrthographic ? normalize(vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)) : normalize(eye);
        // 자유모드에서 높이 물러나면 보는 곳에서 멀어질수록 far-han.js 의 먼 강물과 같은 물이 된다. 지은 조각이 끝나는 자리에서 물이 갈라지지 않는다.
        float aloft = aerial ? 1. : deepRiver * high * smoothstep(420., 780., distance(position, drawAim.xz));
        vec3 distant = vec3(0.);
        if (aerial || deepRiver * high > 0.) {
          float depth = mix(.12, 1., mix(smoothstep(1., 13., shore), 1., channel));
          vec2 relief = deepRiver > 0. ? deepRiver * riverbedRelief(position, smoothstep(14., 34., shore)) : vec2(0.);
          distant = aerialSurface(position, view, color, sun, sunColor, skyTop, skyLow, fogColor, waterDusk, timeAt, depth, aerial || softDusk, relief, high);
        }
        if (aloft >= 1.) {
          gl_FragColor = vec4(distant, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float perPixel = max(length(dFdx(position)), length(dFdy(position)));
        // 한 메시 안에서도 흐름선이 닿는 하천에만 강의 물살을 쓴다.
        float strength = channel > 0. && dot(stream, stream) > 0. ? 1. : flowing;
        vec2 flow = stream;
        float bank = riverDistance(position, flow, strength);
        vec2 run = normalize(flow + vec2(1e-4));

        // White water below every weir, stone row and low crossing. It fades as it runs on.
        float broken = 0.;
        for (int i = 0; i < ${rapidCount}; i++) {
          vec2 a = rapids[i].xy, along = rapids[i].zw - a;
          // 보와 징검다리를 다 읽은 뒤 남는 칸은 두 끝이 같다.
          float span = dot(along, along);
          if (span == 0.) break;
          float part = clamp(dot(position - a, along) / span, 0., 1.);
          vec2 away = position - a - along * part;
          float down = dot(away, run), aside = length(away - run * down);
          broken = max(broken, smoothstep(-1.2, .3, down) * exp(-max(0., down) / 7.5) * (1. - smoothstep(.4, 3., aside)));
        }

        // Two overlapping pieces of the shoreline foam advect without stretching.
        float turn = timeAt * .10, first = fract(turn), second = fract(turn + .5), blend = abs(first * 2. - 1.);
        vec2 carried = run * (7. + 12. * broken), one = position - carried * first, two = position + 61. - carried * second;
        vec3 wave = wavelets(position - run * timeAt * .055, timeAt);
        // 좁은 물도 가운데서는 강의 네 겹 물결을 온전히 받는다. 물결의 위치와 속도는 실제 미터를 쓴다.
        float calm = mix(.55, 1., smoothstep(.2, 6., bank)) * (1. + 2.2 * broken);
        vec2 slope = wave.xy * calm;
        float rough = wave.z * calm * calm;
        vec3 normal = normalize(vec3(slope.x, 1., slope.y));

        // Streaks of faster and slower water, drawn out along the current.
        float streak = 0.;
        for (int i = -3; i <= 3; i++) streak += texture2D(materialLayers, (position - run * (float(i) * 8. + timeAt * 1.1)) / 71.).r;
        // A lake's slow water has faint streaks; drawn as strongly as a river's they band the whole lake seen from above.
        // The picture of the streaks repeats every 71 m: from high above they line up into bands across the river, so they fade with the height of the eye.
        streak = mix(.5, smoothstep(.36, .66, streak / 7.), strength * (1. - .8 * (isOrthographic ? smoothstep(.2, .7, perPixel) : smoothstep(180., 600., eye.y))));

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
          seen = vec4(pow(max(mirrored, 0.), vec3(1.25)), (isOrthographic ? .55 : .86) * (1. - .7 * smoothstep(.12, .42, length(slope)))
            * mirrorFit.y * (1. - mirrorFit.z * smoothstep(${mirrorBand}, 3., abs(point.y - mirrorFit.x))));
          sky = mix(sky, mirrored, seen.a);
        `:''}
        sky = ${reflection ? 'pow(max(sky, 0.), vec3(1.25))' : 'waterSky(bounce.y, skyTop, skyLow)'};

        // Gravel shows through at the bank and fades towards the middle.
        vec4 basin = texture2D(materialLayers, position / 77.);
        float depth = smoothstep(.0, 11., bank + 2.4 * (basin.r - .5)) * .62 + smoothstep(6., 34., bank) * .38;
        vec2 relief = deepRiver > 0. ? deepRiver * riverbedRelief(position, smoothstep(14., 34., shore)) : vec2(0.);
        // Over a sandbar the water is thinner: the bed and the green of the shallows show.
        float column = depth - .66 * relief.x;
        vec3 gravel = texture2D(bedColor, (position + slope * 1.4) / 13.).rgb;
        vec3 bed = mix(vec3(.205,.180,.112), gravel * vec3(.86,.80,.62), .62);
        // 물 밑의 빛 그물은 한 화소가 50cm 를 넘으면 아래 식에서 0이 된다. 그때는 그림을 읽지 않는다.
        vec2 net = vec2(0.), across = dFdx(position), down = dFdy(position);
        if (perPixel < .5) net = textureGrad(detailNormals, position / 5.1 + timeAt * .03, across / 5.1, down / 5.1).rg + textureGrad(detailNormals, position / 6.7 - timeAt * .026, across / 6.7, down / 6.7).gr - 1.;
        float sunlight = getShadowMask();
        bed *= .62 + .70 * sunlight * (1. + .55 * (1. - smoothstep(.0, .10, abs(net.x + net.y * .4))) * (1. - smoothstep(.05, .5, perPixel)));
        // 서울 하천은 깊이를 바꾸지 않고 자갈의 밝기와 무늬를 얕은 물의 푸른빛에 비춘다.
        vec3 blue = vec3(.74,1.02,1.34);
        bed = mix(bed, dot(bed, vec3(.2126,.7152,.0722)) * blue, channel);
        vec3 shallow = color * mix(vec3(1.9,1.32,.80), blue, channel), deep = color * mix(vec3(.62,.50,.46), vec3(.44,.50,.64), channel);
        vec3 body = mix(shallow, deep, smoothstep(.25, 1., column)) * mix(.62, 1.42, streak) * (1. - .3 * relief.y);
        vec3 water = mix(bed, body, 1. - exp(-column * 3.6)) * mix(.62, 1., sunlight);
        water = mix(water, sky, clamp(fresnel, 0., .94));
        // The evening colours the water and what it mirrors. Sun, flashes and foam are added on top.
        water = duskSurface(water, color, skyTop, skyLow, bounce.y, waterDusk, depth, softDusk, seen);
        water *= 1. + waterDusk * (.25 * relief.x - .2 * relief.y);
        float glare = softDusk ? mix(1., .45, waterDusk) : 1.;

        // Sun: far off, where wavelets are smaller than a pixel, their flashes merge into a wider sheen along the sun's path.
        vec3 middle = normalize(view + sun);
        float lobe = sunLobe(normal, middle, rough);
        float glance = .02 + .98 * pow(1. - max(0., dot(view, middle)), 5.);
        water += sunColor * sunlight * lobe * glance * max(0., dot(normal, vec3(sun.x, max(sun.y, .1736), sun.z))) / (4. * max(facing, .2)) * .9 * glare;
        // Single wavelets flash, more of them toward the sun.
        float path = isOrthographic ? highPath
          : pow(max(0., dot(normalize(vec3(-view.x, 1e-5, -view.z)), normalize(vec3(sun.x, 0., sun.z)))), 2.) * pow(1. - max(0., view.y), 1.5);
        if (high > 0.) path = mix(path, highPath, high);
        water += sunColor * sunlight * waveletFlash(position, perPixel, timeAt) * flashLight(path, lobe, streak) * glare;

        // Foam: torn white water, and a broken line that laps where the water meets the bank.
        float lap = shore - .18 * sin(timeAt * 1.15 + dot(position, vec2(.31, .17))) - .2, froth = 0.;
        // 여울도 물가도 아닌 화소의 포말은 아래 식에서 0이다. 그때는 그림을 읽지 않는다. 갈라지기 전의 변화량으로 읽어 물가의 결은 그대로다.
        vec2 oneAcross = dFdx(one), oneDown = dFdy(one), twoAcross = dFdx(two), twoDown = dFdy(two);
        if (broken > .04 || lap > -.2 && lap < .7) {
          float tear = mix(foam(one, 9., oneAcross, oneDown).r * .55 + foam(one, 3.1, oneAcross, oneDown).g * .45, foam(two, 9., twoAcross, twoDown).r * .55 + foam(two, 3.1, twoAcross, twoDown).g * .45, blend) * .8 + .18;
          froth = smoothstep(.80 - .46 * broken, .96 - .26 * broken, tear + .12) * smoothstep(.04, .22, broken);
          float lace = foam(one, 1.7, oneAcross, oneDown).g * .5 + foam(two, 1.1, twoAcross, twoDown).r * .5;
          froth = max(froth, (1. - smoothstep(.05, .7, lap)) * smoothstep(-.2, .05, lap) * smoothstep(.34, .58, lace * .6 + tear * .4) * .72);
        }
        water = mix(water, (sunColor * .62 + skyLow * .34) * mix(.6, 1., sunlight), clamp(froth, 0., .92));

        gl_FragColor = vec4(mix(water, distant, aloft), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
}
