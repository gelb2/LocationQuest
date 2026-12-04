const receiverUvMeters = '10.';

export function receiveContact(material, controls) {
  material.onBeforeCompile = shader => {
    shader.uniforms.terrainControl = { value: controls.texture };
    shader.uniforms.terrainArea = { value: controls.area };
    shader.fragmentShader = 'uniform sampler2D terrainControl; uniform vec4 terrainArea;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 contactUv = (vMapUv * ${receiverUvMeters} - terrainArea.xy) / terrainArea.zw;
      if (all(greaterThanEqual(contactUv,vec2(0.))) && all(lessThanEqual(contactUv,vec2(1.)))) {
        vec4 groundControl = texture2D(terrainControl, contactUv);
        float contact = groundControl.a * (1.-groundControl.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.55,.60,.57),contact*.63);
      }
    `);
  };
  return material;
}
