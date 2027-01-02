import * as THREE from 'three';
import { seasonUniform } from './season.js';
import { groundTextureSpan } from './ground-surface.js';
import { plainEnds } from './plain-land.js';
import { pavingColors } from './street-surface.js';
import { reliefLamps, reliefShader, reliefSun, useRelief } from './relief.js';

/** 평면도의 값 .5 를 길의 경계로 자른다. 경계의 폭은 화면에서 약 2화소다. */
export const roadEdge = `float soft = clamp(perPixel / mix(farTexel, planTexel, fine) * .45, .03, .5);
        vec3 way = smoothstep(vec3(.5 - soft), vec3(.5 + soft), plan);`;

/** 먼 칸(`plain`)의 길 경계. `run` 은 화소 하나에 평면도의 값이 바뀌는 폭(`fwidth`)이다. 값이 뚜렷이 바뀌는 자리만 폭을 좁히고, 넓히지 않는다.
 * 값이 거의 그대로인 자리(화소보다 가는 길의 옅은 평지)는 `roadEdge` 의 폭이라 사라지지 않는다. */
export const firmEdge = `if (plain > 0.) {
          vec3 firm = min(vec3(soft), mix(vec3(.5), clamp(run * .9, .03, .5), smoothstep(vec3(.02), vec3(.10), run)));
          firm = mix(vec3(soft), firm, plain);
          way = smoothstep(vec3(.5) - firm, vec3(.5) + firm, plan);
        }`;

/** `near` holds uniforms for the fine plan and `far` for the coarse plan of the whole extent, so either can change after the first picture.
 * `bounds` 는 평면도 밖의 화소를, `waterCut` 은 물 자리의 땅을 버리는 명령(discard)을 넣는다. 둘 다 끄면 명령이 없는 셰이더다.
 * `plain` 은 모든 화소가 `plainFrom`(ground-surface.js) 보다 먼 칸의 재질이다. 가까운 땅도 화소마다 서서히 옮겨 가(plain-land.js) 칸마다 재질이 바뀌어도 금이 서지 않는다. 읽을 까닭이 없는 그림을 읽는 줄이 셰이더에서 빠진다. */
export function composeTerrain(material, near, detail, turf, { wet, bank = false, far, waterY = { value: 0 }, shift = { value: new THREE.Vector2() }, bounds = true, waterCut = true, plain = false }) {
  material.userData.extraTextures = [detail, ...Object.values(turf)];
  const key = (bank ? 'gyeongan-bank-surface' : 'gyeongan-ground-surface') + (bounds ? '' : '|inside') + (bank || waterCut ? '' : '|dry') + (plain ? '|plain' : '');
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    useRelief(near);
    shader.uniforms.terrainRelief = near.relief;
    shader.uniforms.reliefArea = near.reliefArea;
    shader.uniforms.reliefSun = reliefSun;
    shader.uniforms.reliefLamps = reliefLamps;
    shader.uniforms.terrainControl = near.texture;
    shader.uniforms.terrainArea = near.area;
    shader.uniforms.terrainPaved = near.paved;
    shader.uniforms.streetPlan = near.plan;
    shader.uniforms.planTexel = near.planTexel;
    shader.uniforms.waterLevel = waterY;
    shader.uniforms.tileShift = shift;
    shader.uniforms.farControl = far.texture;
    shader.uniforms.farArea = far.area;
    shader.uniforms.farPaved = far.paved;
    shader.uniforms.farPlan = far.plan;
    shader.uniforms.farTexel = far.planTexel;
    shader.uniforms.terrainDetail = { value: detail };
    shader.uniforms.plainEnds = plainEnds;
    shader.uniforms.rain = wet;
    shader.uniforms.season = seasonUniform;
    shader.uniforms.turfColor = { value: turf.map };
    shader.uniforms.turfNormal = { value: turf.normalMap };
    shader.uniforms.turfRoughness = { value: turf.roughnessMap };
    const bankVarying = bank ? 'varying float moistureAtBank;\n' : '';
    shader.vertexShader = bankVarying + (bank ? 'attribute float bankMoisture;\n' : 'varying float terrainHeight;\nuniform float waterLevel;\n') + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n' + (bank ? 'moistureAtBank = bankMoisture;' : 'terrainHeight = position.y - waterLevel;'),
    );
    shader.fragmentShader = `
      uniform sampler2D terrainControl, terrainDetail, terrainPaved, streetPlan, farControl, farPaved, farPlan;
      uniform float planTexel, farTexel, rain;
      uniform vec2 plainEnds;
      uniform vec4 terrainArea, farArea, reliefArea;
      uniform vec2 tileShift, reliefSun;
      uniform float reliefLamps;
      uniform sampler2D terrainRelief;
      uniform float season;
      uniform sampler2D turfColor, turfNormal, turfRoughness;
      ${bank ? bankVarying : 'varying float terrainHeight;'}
      ${pavingColors}
      // The fine plan and the coarse one overlap only in a band; elsewhere one of them is read. wider blurs like a mip bias.
      vec4 planned(sampler2D coarse, sampler2D close, vec2 coarseUv, vec2 closeUv, vec4 coarseStep, vec4 closeStep, float fine, float wider) {
        vec4 value = vec4(0.);
        if (fine < 1.) value += (1. - fine) * textureGrad(coarse, coarseUv, coarseStep.xy * wider, coarseStep.zw * wider);
        if (fine > 0.) value += fine * textureGrad(close, closeUv, closeStep.xy * wider, closeStep.zw * wider);
        return value;
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        // A tile's plan is in its own metres; its grain is in the city's, so neighbours meet without a seam.
        vec2 local = vMapUv * ${groundTextureSpan.toFixed(1)}, meters = local + tileShift;
        vec2 controlUv = (local - terrainArea.xy) / terrainArea.zw, farUv = (local - farArea.xy) / farArea.zw;
        ${reliefShader}
        ${bounds ? `// 변에 걸친 화소는 가운데가 삼각형 밖이라 좌표가 한 화소까지 넘친다. 여기서 버리면 조각 사이로 배경이 비쳐 흰 줄이 선다.
        vec2 spill = fwidth(farUv);
        if (any(lessThan(farUv, -spill)) || any(greaterThan(farUv, 1. + spill))) discard;` : ''}
        // The fine plan near the region fades into the coarse one over its last few metres.
        vec2 inside = min(controlUv, 1. - controlUv) * terrainArea.zw;
        float fine = smoothstep(0., 12., min(inside.x, inside.y));
        // Pictures that a covered or bare spot would hide are not read. Their steps are taken here, outside every branch.
        vec2 across = dFdx(meters), down = dFdy(meters);
        vec4 farStep = vec4(across, down) / farArea.zwzw, nearStep = vec4(across, down) / terrainArea.zwzw;
        vec4 layer = planned(farControl, terrainControl, farUv, controlUv, farStep, nearStep, fine, 1.);
        vec4 yard = planned(farPaved, terrainPaved, farUv, controlUv, farStep, nearStep, fine, 1.);
        float paved = yard.r;
        ${!bank && waterCut ? 'if (layer.r > .68 && terrainHeight > .02) discard;' : ''}

        // 1이면 먼 땅이다. 위에서 곧게 내려다보는 지도는 늘 가까운 땅이다.
        ${plain ? 'const float plain = 1.;' : `float plain = isOrthographic ? 0. : smoothstep(plainEnds.x, plainEnds.y, dot(vViewPosition, vViewPosition));`}
        vec4 coverage = texture2D(terrainDetail, meters / 134.);
        vec4 terrainPatch = texture2D(terrainDetail, mat2(.83,-.54,.54,.83) * meters / 35. + coverage.rg * .14);
        // 가까운 땅만 읽는 그림은 기울기를 갈라지기 전에 재고, 먼 땅은 그 그림의 평균을 쓴다.
        vec2 grainAt = meters / 9.1 + terrainPatch.rb * .13, grainAcross = dFdx(grainAt), grainDown = dFdy(grainAt);
        vec4 fineGrain = vec4(.486, .264, .499, .520);
        if (plain < 1.) fineGrain = mix(textureGrad(terrainDetail, grainAt, grainAcross, grainDown), fineGrain, plain);
        float landDistance = isOrthographic ? length(across) * 310. : vViewPosition.z;
        float perPixel = max(length(across), length(down)), lines = 1. - smoothstep(.03, .22, perPixel), close = lines * (1. - plain);
        // Streets lie over the plots. Their edges come from the plan, half a texel wide.
        vec3 plan = planned(farPlan, streetPlan, farUv, controlUv, farStep, nearStep, fine, 1.).rgb;
        vec3 near = plan;
        if (plain < 1.) near = mix(planned(farPlan, streetPlan, farUv, controlUv, farStep, nearStep, fine, 4.5948).rgb, near, plain);
        ${roadEdge}
        vec3 run = fwidth(plan);
        ${firmEdge}
        float closeDetail = 1. - smoothstep(85.,350.,landDistance);
        float green = smoothstep(.17,.83,layer.b + .30*(1.-layer.b) * smoothstep(.34,.62,coverage.b*.55+terrainPatch.r*.45) + (coverage.b-.5)*.42 + (terrainPatch.b-.5)*.38);
        paved = smoothstep(.36,.60,paved + (terrainPatch.r-.5)*.34 + (fineGrain.r-.5)*.10);
        green *= 1. - paved*.94;
        float stones = smoothstep(.26,.75,terrainPatch.g * .54 + fineGrain.g * .36 + coverage.r * .2);
        float wet = smoothstep(.03,.88,layer.g) * (.72 + .28 * terrainPatch.r);
        ${bank ? `
          float shorelinePatch = terrainPatch.r * .65 + fineGrain.r * .35;
          float locallyWet = smoothstep(.27, .92, moistureAtBank * (.66 + .55 * shorelinePatch));
          wet = mix(wet, 1., locallyWet * .52);
          green *= 1. - locallyWet * .78;
        ` : ''}

        vec2 turfUv = meters / 2.5 + coverage.rb * .13;
        vec4 turfStep = vec4(dFdx(turfUv), dFdy(turfUv));
        float bladeNear = (1. - smoothstep(.006, .05, perPixel)) * (1. - plain);
        float mountain = smoothstep(.946, .971, layer.b);
        bool open = way.r < 1.;
        vec3 asphalt = vec3(0.), albedo = vec3(0.);
        if (way.r > 0. || way.b > 0. || paved > 0. && yard.g > .86) asphalt = asphaltColor(terrainDetail, meters, across, down, yard.b, close, lines);
        float contact = layer.a * (1.-layer.r);
        if (open) {
          vec3 groundPhoto = textureGrad(map, meters / ${groundTextureSpan.toFixed(1)}, across / ${groundTextureSpan.toFixed(1)}, down / ${groundTextureSpan.toFixed(1)}).rgb;
          vec3 groundLight = mix(vec3(dot(groundPhoto, vec3(.35,.55,.10))), groundPhoto, .30 * (1.-paved));
          vec3 soil = mix(vec3(.140,.122,.098), vec3(.335,.297,.232), coverage.r*.64+terrainPatch.r*.36);
          vec3 gravel = mix(vec3(.201,.187,.146), vec3(.548,.475,.337),fineGrain.g);
          vec3 dampSilt = mix(vec3(.044,.040,.029),vec3(.161,.122,.064),coverage.r*.49+fineGrain.r*.51);
          albedo = mix(soil,gravel,stones * .67);
          if (green > 0.) {
            vec3 grassColor = vec3(.1563, .1192, .0487);
            float clumps = .469;
            if (plain < 1.) {
              grassColor = mix(textureGrad(turfColor, turfUv, turfStep.xy, turfStep.zw).rgb, grassColor, plain);
              clumps = mix(smoothstep(.25, .75, textureGrad(terrainDetail, meters / 5.3, across / 5.3, down / 5.3).r), clumps, plain);
            }
            float turfPatch = smoothstep(.28,.72,terrainPatch.b*.46+coverage.b*.54);
            // Mown lawns and pitches read a light yellow-green against the darker woods.
            vec3 grassTint = mix(vec3(.150,.285,.075),vec3(.300,.460,.130),turfPatch);
            vec3 grass = mix(grassColor * vec3(.72,1.35,.80), grassTint, .52-.30*closeDetail);
            // Patches of straw and darker clumps a few metres across; close up, blades with shade between them, in tufts.
            float straw = smoothstep(.56, .86, terrainPatch.g * .50 + coverage.g * .25 + fineGrain.b * .40);
            grass = mix(grass, vec3(.31, .27, .13), straw * .42);
            grass *= .80 + .34 * clumps;
            if (bladeNear > 0.) {
              const mat2 lean = mat2(.8,-.6,.6,.8), sway = mat2(.5,.87,-.87,.5);
              float tufts = textureGrad(terrainDetail, meters / 2.3, across / 2.3, down / 2.3).b;
              float blades = textureGrad(terrainDetail, lean * meters / .61, lean * across / .61, lean * down / .61).r * .55
                + textureGrad(terrainDetail, sway * meters / .23, sway * across / .23, sway * down / .23).g * .45;
              float lit = smoothstep(.28, .82, blades * .72 + tufts * .42);
              grass *= mix(1., mix(.40, 1.30, lit), bladeNear * .92);
              grass = mix(grass, grass * vec3(1.16, 1.08, .64), bladeNear * smoothstep(.70, .95, lit) * .55);
            }
            // Fresh green in spring, straw in autumn, dormant brown in winter (season.js).
            grass = season < .5 ? grass * vec3(1.08, 1.10, .92) : season > 2.5 ? mix(grass, vec3(.20, .17, .11), .72) : season > 1.5 ? mix(grass, vec3(.30, .24, .11), .45) : grass;
            // Cut grass catches more light than the forest floor. Keep winter cover.
            // Preserve the gaps between trees and bring out their shaded understory.
            float understory = smoothstep(.978, .997, layer.b);
            float shade = mountain * (1. - smoothstep(1.7, 2.95, season));
            float opening = smoothstep(.41, .78, terrainPatch.g * .58 + coverage.r * .42 + reliefFacing * .36);
            grass *= mix(vec3(1.), mix(vec3(.50, .72, .56), vec3(.26, .44, .35), understory) +
              opening * vec3(.48, .46, .28), shade);
            float lawn = yard.a * (1. - smoothstep(1.5, 2.8, season));
            grass *= mix(vec3(1.), vec3(1.11, 1.38, .94), lawn);
            albedo = mix(albedo,grass,green * (.80+.20*fineGrain.b));
          }
          // Every plot has its own floor: poured slabs or asphalt.
          vec2 slab = abs(fract(meters / 4.2) - .5);
          float joint = smoothstep(.486,.496,max(slab.x,slab.y)) * (1. - smoothstep(.10,.5,perPixel));
          vec3 poured = mix(vec3(.300,.290,.268), vec3(.235,.230,.220), terrainPatch.r) * (1. - .17*joint);
          vec3 pavement = mix(poured, asphalt * 2.6 / (1. + yard.b), smoothstep(.86,.88,yard.g));
          pavement *= (.90 + .20*yard.g) * (.88 + .14*fineGrain.g + .10*coverage.r);
          albedo = mix(albedo,pavement,paved);
          albedo = mix(albedo,dampSilt,wet*.83);
          albedo *= mix(vec3(.91),groundLight*1.60+vec3(.43),(.59*closeDetail+.20)*(1.-green*.68));
          vec3 contactDust = mix(mix(gravel, dampSilt, .26+.44*wet), pavement * .82, paved);
          albedo = mix(albedo,contactDust,smoothstep(.02,.42,contact)*.43);
          albedo *= mix(vec3(1.),vec3(.32,.38,.33),contact*.74);
        }
        float sharp = 1. - smoothstep(.10, .34, perPixel);
        vec3 carriage = asphalt * (1. - .16 * (1. - smoothstep(.55,.98,near.r)));
        // 먼 칸은 거리에 지워지지 않는 큰 잡음으로 차도의 얼룩을 남긴다. 평균은 그대로라 원에 금이 서지 않는다.
        carriage *= 1. + plain * ((terrainPatch.r - .486) * .24 + (coverage.b - .499) * .18);
        // At a distance a path narrower than one pixel still covers part of it.
        way.g = mix(way.g, max(way.g, plan.g), max(yard.a, mountain) * (1. - sharp));
        float kerb = smoothstep(.30,.35,plan.r) * (1. - smoothstep(.47,.5,plan.r)) * smoothstep(.2,.4,plan.g) * max(sharp, plain * smoothstep(.02,.08,run.r) * (1. - smoothstep(.25,.7,run.r)));
        albedo = mix(albedo, carriage * vec3(2.7,1.12,.92) * mix(1., .50, yard.b), way.b * (1.-way.r));
        if (open && way.g > 0.) {
          vec3 walk = paverColor(terrainDetail, meters, across, down, close);
          // A footway through a wood is a trail of packed earth.
          walk = mix(walk, vec3(.36, .31, .23) * (.86 + .26 * fineGrain.r), smoothstep(.84, .92, layer.b));
          walk = mix(walk, vec3(.65,.58,.46) * (.90 + .18 * fineGrain.r), yard.a * (.83 - .50 * close));
          albedo = mix(albedo, walk, way.g);
        }
        albedo = mix(albedo, mix(vec3(.46,.45,.42), vec3(.36,.35,.33), fineGrain.g), kerb);
        albedo = mix(albedo, carriage, way.r);
        float street = max(way.r, max(way.g, way.b));
        // Snow lies on the ground in winter. Carriageways are cleared and keep a grey slush in their edges; footways keep patches.
        if (season > 2.5) {
          float snowUp = smoothstep(.45, .86, inverseTransformDirection(normalize(vNormal), viewMatrix).y + (terrainPatch.g - .5) * .24);
          float cleared = way.r * .9 + way.b * (1. - way.r) * .78 + way.g * .45;
          albedo = mix(albedo, vec3(.38, .395, .415) * (.94 + .1 * fineGrain.b), snowUp * (1. - cleared) * .94);
          albedo = mix(albedo, albedo * vec3(.92, .95, 1.), cleared);
        }
        contact *= street;
        albedo *= mix(vec3(1.),vec3(.52,.54,.55),contact*.80);
        // Rain darkens every paved surface and stands in its hollows.
        // Puddles stand in about a seventh of the hollows however wet it is; the wetness only darkens.
        float hard = max(street, paved), pooled = rain * hard * smoothstep(.62, .74, coverage.g * .24 + terrainPatch.b * .40 + fineGrain.r * .36);
        float damp = rain * hard;
        albedo *= (1. - .36 * damp - .16 * pooled) * mix(vec3(1.), vec3(.88, .97, 1.12), damp);
        // Grass and earth turned to the sun read brighter, those turned away darker, as the slope of the hill shows from afar.
        albedo *= 1. + reliefFacing * mix(.22, .78, green);
        // Pale stone in the parks has dark divider courses. Fade the courses
        // before they become narrower than a pixel and keep the snow continuous.
        float parkWalk = max(yard.a, .62 * mountain) * way.g * (1. - way.r) * (1. - way.b) * (1. - step(2.5, season));
        vec2 course = abs(fract(meters / 6.) - .5);
        float seam = smoothstep(.445, .49, max(course.x, course.y)) * (1. - smoothstep(.18, 1.65, perPixel));
        float lightLimit = .40 + parkWalk * (.29 - .18 * seam - .08 * (1. - smoothstep(.5, .93, near.g)));
        // All other paving and asphalt retain their 40% limit.
        vec3 surface = albedo * 2.18;
        surface *= mix(1., min(1., lightLimit / max(dot(surface, vec3(.2126, .7152, .0722)), .001)), max(street, paved));
        diffuseColor.rgb *= surface;
        // After dark the street lamps light the ground around them, warm.
        totalEmissiveRadiance += diffuseColor.rgb * vec3(.59, .384, .198) * lampPool * 3.;
      #endif
    `);
    // The film pass mirrors the scene where this alpha is low.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      gl_FragColor.a = 1. - damp * mix(.10, .80, pooled);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      green *= 1. - street;
      float turfRough = .938;
      if (green > 0. && plain < 1.) turfRough = mix(textureGrad(turfRoughness, turfUv, turfStep.xy, turfStep.zw).r, turfRough, plain);
      if (green > 0.) roughnessFactor = mix(roughnessFactor, turfRough, green*.78);
      roughnessFactor = mix(roughnessFactor, .90 - .12*fineGrain.r, max(street, paved));
      roughnessFactor = mix(roughnessFactor, .51 + .21 * terrainPatch.r, wet * .78);
      roughnessFactor = mix(roughnessFactor, mix(.50, .20, pooled), damp);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec2 bumpAt = (vNormalMapUv - vMapUv) + meters / ${groundTextureSpan.toFixed(1)}, bumpAcross = dFdx(bumpAt), bumpDown = dFdy(bumpAt);
      if (plain < 1.) {
      vec3 groundNormal = textureGrad(normalMap, bumpAt, bumpAcross, bumpDown).xyz * 2.-1.;
      vec3 surfaceNormal = groundNormal;
      if (green > 0.) {
        vec3 greenNormal = textureGrad(turfNormal, turfUv, turfStep.xy, turfStep.zw).xyz * 2.-1.;
        // Close up the blades tilt the turf's normal more, at a finer scale too.
        if (bladeNear > 0.) greenNormal.xy = greenNormal.xy * (1. + 1.6 * bladeNear) + (textureGrad(turfNormal, meters / .9, across / .9, down / .9).xy * 2. - 1.) * 1.4 * bladeNear;
        surfaceNormal = mix(groundNormal,greenNormal,green);
      }
      surfaceNormal.xy *= normalScale * (1.-.27*wet) * (1. - .72*max(street, paved)) * (1. - .95 * pooled) * (1. - plain);
      normal = normalize(tbn * surfaceNormal);
      }
    `).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= reliefOpen;\n reflectedLight.directDiffuse *= .64 + .36 * reliefOpen;\n reflectedLight.indirectSpecular *= 1. - damp;\n float flare = max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g);\n reflectedLight.directSpecular *= min(1., mix(.30, .95, pooled) / max(flare, .001));');
  };
}
