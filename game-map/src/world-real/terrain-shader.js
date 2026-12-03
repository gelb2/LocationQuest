import { groundTextureSpan } from './ground-surface.js';

export function composeTerrain(material, controls, detail, turf, { bank = false } = {}) {
  material.userData.extraTextures = [controls.texture, detail, ...Object.values(turf)];
  material.customProgramCacheKey = () => bank ? 'gyeongan-bank-surface' : 'gyeongan-ground-surface';
  material.onBeforeCompile = shader => {
    shader.uniforms.terrainControl = { value: controls.texture };
    shader.uniforms.terrainArea = { value: controls.area };
    shader.uniforms.terrainDetail = { value: detail };
    shader.uniforms.turfColor = { value: turf.map };
    shader.uniforms.turfNormal = { value: turf.normalMap };
    shader.uniforms.turfRoughness = { value: turf.roughnessMap };
    const bankVarying = bank ? 'varying float moistureAtBank;\n' : '';
    shader.vertexShader = bankVarying + (bank ? 'attribute float bankMoisture;\n' : 'varying float terrainHeight;\n') + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n' + (bank ? 'moistureAtBank = bankMoisture;' : 'terrainHeight = position.y;'),
    );
    shader.fragmentShader = `
      uniform sampler2D terrainControl, terrainDetail;
      uniform vec4 terrainArea;
      uniform sampler2D turfColor, turfNormal, turfRoughness;
      ${bank ? bankVarying : 'varying float terrainHeight;'}
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec2 meters = vMapUv * ${groundTextureSpan.toFixed(1)};
        vec2 controlUv = (meters - terrainArea.xy) / terrainArea.zw;
        vec4 layer = vec4(0.);
        if (all(greaterThanEqual(controlUv,vec2(0.))) && all(lessThanEqual(controlUv,vec2(1.)))) {
          layer = texture2D(terrainControl,controlUv);
        }
        ${bank ? '' : 'if (layer.r > .68 && terrainHeight > .02) discard;'}

        vec4 coverage = texture2D(terrainDetail, meters / 134.);
        vec4 terrainPatch = texture2D(terrainDetail, mat2(.83,-.54,.54,.83) * meters / 35. + coverage.rg * .14);
        vec4 fineGrain = texture2D(terrainDetail, meters / 9.1 + terrainPatch.rb * .13);
        float landDistance = isOrthographic ? length(dFdx(meters)) * 310. : vViewPosition.z;
        float closeDetail = 1. - smoothstep(85.,350.,landDistance);
        float green = smoothstep(.17,.83,layer.b + (coverage.b-.5)*.42 + (terrainPatch.b-.5)*.38);
        float stones = smoothstep(.26,.75,terrainPatch.g * .54 + fineGrain.g * .36 + coverage.r * .2);
        float wet = smoothstep(.03,.88,layer.g) * (.72 + .28 * terrainPatch.r);
        ${bank ? `
          float shorelinePatch = terrainPatch.r * .65 + fineGrain.r * .35;
          float locallyWet = smoothstep(.27, .92, moistureAtBank * (.66 + .55 * shorelinePatch));
          wet = mix(wet, 1., locallyWet * .52);
          green *= 1. - locallyWet * .78;
        ` : ''}

        vec3 groundLight = texture2D(map, vMapUv).rgb;
        vec3 soil = mix(vec3(.130,.100,.063), vec3(.372,.282,.158), coverage.r*.64+terrainPatch.r*.36);
        vec3 gravel = mix(vec3(.201,.187,.146), vec3(.548,.475,.337),fineGrain.g);
        vec2 turfUv = meters / 2.5 + coverage.rb * .13;
        vec3 grassColor = texture2D(turfColor,turfUv).rgb;
        float turfPatch = smoothstep(.28,.72,terrainPatch.b*.46+coverage.b*.54);
        vec3 grassTint = mix(vec3(.16,.27,.105),vec3(.39,.49,.22),turfPatch);
        vec3 grass = mix(grassColor * vec3(.78,1.02,.51), grassTint, .36-.14*closeDetail);
        vec3 dampSilt = mix(vec3(.044,.040,.029),vec3(.161,.122,.064),coverage.r*.49+fineGrain.r*.51);
        vec3 albedo = mix(soil,gravel,stones * .67);
        albedo = mix(albedo,grass,green * (.80+.20*fineGrain.b));
        albedo = mix(albedo,dampSilt,wet*.83);
        albedo *= mix(vec3(.91),groundLight*1.60+vec3(.43),(.59*closeDetail+.20)*(1.-green*.68));
        float contact = layer.a * (1.-layer.r);
        vec3 contactDust = mix(gravel, dampSilt, .26+.44*wet);
        albedo = mix(albedo,contactDust,smoothstep(.02,.42,contact)*.43);
        albedo *= mix(vec3(1.),vec3(.32,.38,.33),contact*.74);
        diffuseColor.rgb *= albedo * 2.18;
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, texture2D(turfRoughness,turfUv).r, green*.78);
      roughnessFactor = mix(roughnessFactor, .51 + .21 * terrainPatch.r, wet * .78);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 groundNormal = texture2D(normalMap,vNormalMapUv).xyz * 2.-1.;
      vec3 greenNormal = texture2D(turfNormal,turfUv).xyz * 2.-1.;
      vec3 surfaceNormal = mix(groundNormal,greenNormal,green);
      surfaceNormal.xy *= normalScale * (1.-.27*wet);
      normal = normalize(tbn * surfaceNormal);
    `);
  };
}
