import { Vector4 } from 'three';

const segment = ([ax, az], [bx, bz]) => new Vector4(ax, az, bx, bz);

function pavingSides(links) {
  if (links.length !== 2) return [];
  const [[a, b], [c, d]] = links.map(({ hits }) => hits.map(hit => hit.point));
  const distance = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
  const ring = distance(a, c) + distance(b, d) < distance(a, d) + distance(b, c) ? [a, b, d, c] : [a, b, c, d];
  const area = ring.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length];
    return sum + x * nextZ - nextX * z;
  }, 0);
  if (area < 0) ring.reverse();
  return ring.map((point, index) => segment(point, ring[(index + 1) % ring.length]));
}

export function bridgePaving(material, detail, links, rails) {
  const joints = links.map(({ hits: [a, b] }) => segment(a.point, b.point));
  const edges = rails.map(({ start, end }) => segment(start, end));
  const lane = pavingSides(links);
  material.customProgramCacheKey = () => 'songjeong-paving-' + [joints.length, edges.length, lane.length].join('-');
  material.userData.extraTextures = [detail];
  material.onBeforeCompile = shader => {
    shader.uniforms.pavingDetail = { value: detail };
    shader.uniforms.pavingJoints = { value: joints };
    shader.uniforms.pavingRails = { value: edges };
    shader.uniforms.pavingLane = { value: lane };
    shader.vertexShader = 'attribute float pavingMask; varying vec2 pavingPoint; varying float pavingEnabled;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npavingPoint = position.xz; pavingEnabled = pavingMask;',
    );
    shader.fragmentShader = `
      varying vec2 pavingPoint;
      varying float pavingEnabled;
      uniform sampler2D pavingDetail;
      uniform vec4 pavingJoints[${Math.max(joints.length, 1)}];
      uniform vec4 pavingRails[${Math.max(edges.length, 1)}];
      uniform vec4 pavingLane[${Math.max(lane.length, 1)}];

      float pavingDistance(vec2 p, vec4 line) {
        vec2 axis = line.zw - line.xy;
        vec2 offset = p - line.xy;
        return length(offset - axis * clamp(dot(offset, axis) / max(dot(axis, axis), .001), 0., 1.));
      }

      float pavingSide(vec2 p, vec4 line) {
        vec2 axis = line.zw - line.xy;
        vec2 offset = p - line.xy;
        return (axis.x * offset.y - axis.y * offset.x) / max(length(axis), .001);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float damp = 0.;
      float dust = 0.;
      float seam = 0.;
      float asphalt = 0.;
      vec4 patches = vec4(0.);
      vec4 grit = vec4(0.);
      if (pavingEnabled > .5) {
      float railDistance = 30.;
      float jointDistance = 30.;
      for (int i = 0; i < ${edges.length}; i++) railDistance = min(railDistance, pavingDistance(pavingPoint, pavingRails[i]));
      for (int i = 0; i < ${joints.length}; i++) jointDistance = min(jointDistance, pavingDistance(pavingPoint, pavingJoints[i]));
      float laneEdge = ${lane.length ? '30.' : '-30.'};
      for (int i = 0; i < ${lane.length}; i++) laneEdge = min(laneEdge, pavingSide(pavingPoint, pavingLane[i]));

      patches = texture2D(pavingDetail, pavingPoint / 17.);
      grit = texture2D(pavingDetail, vec2(pavingPoint.y, -pavingPoint.x) / 3.6);
      float seamAA = clamp(fwidth(jointDistance), .012, .17);
      seam = (1. - smoothstep(.028, .028 + seamAA, jointDistance)) * (.82 + patches.r * .18);
      float shoulder = (1. - smoothstep(.25, .9 + patches.g * .5, railDistance));
      damp = shoulder * (.28 + patches.b * .65);
      dust = (1. - smoothstep(.10, .76, jointDistance)) * (1. - seam) * (.35 + patches.r * .65);
      asphalt = smoothstep(-.12, .14, laneEdge + (patches.r - .5) * .12);
      float aggregate = .76 + patches.r * .42 + (grit.g - .4) * .17;
      vec3 pavement = mix(vec3(.171, .153, .123), vec3(.062, .061, .054), asphalt);
      diffuseColor.rgb = mix(diffuseColor.rgb, pavement * aggregate, .67);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.28, 1.19, 1.07), dust * .57);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.56, .58, .55), damp * .74);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.037, .032, .026), seam * .78);
      }
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .80 + patches.r * .17 + asphalt * .04, pavingEnabled * .46);
      roughnessFactor = mix(roughnessFactor, .39 + grit.r * .13, damp * .8);
      roughnessFactor = mix(roughnessFactor, .58, seam * .6);
    `);
  };
}
