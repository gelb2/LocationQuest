// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 호위전차와 컨테이너의 빛. 부포 자리 고리, 붉은 후광, 노즐 불꽃을 한 번에 그린다. 색에 불투명도를 미리 곱하고, 더하는 것은 뒤를 가리지 않는다.
import * as T from 'three';
import { MeshBasicMaterial } from '../render/three.js';
import { pose, swap } from './escort-paint.js';

/** `rows` 는 기체마다 포탑의 줄, `podRows` 는 컨테이너마다 몸통의 줄이다. 도형과 재질, 후광의 세기 `beam` 을 준다. 도형은 전차의 빛이 앞이고 `tankCorners` 까지다. */
export function escortLights({ poses, own, halo, ring, flame, rows, podRows }) {
  const data = { position: [], corner: [], tint: [], mode: [], bone: [] }, order = [];
  /** mode: 0 고리, 1 늘 화면을 보는 후광, 2 노즐 불꽃. */
  function light(mode, bone, { r, g, b }, position, index, corner) {
    const from = data.bone.length, count = position.length / 3;
    for (let i = 0; i < position.length; i++) data.position.push(position[i]);
    for (let i = 0; i < count; i++) { data.corner.push(corner ? corner[i * 2] : 0, corner ? corner[i * 2 + 1] : 0); data.tint.push(r, g, b); data.mode.push(mode); data.bone.push(bone); }
    for (const i of index) order.push(from + i);
  }
  for (const row of rows) {
    light(0, row, ring.hue, ring.shape.attributes.position.array, ring.shape.index.array);
    light(1, row, { r: 1, g: 1, b: 1 }, Array(4).fill(halo.at.toArray()).flat(), [0, 1, 2, 0, 2, 3], [-.5, -.5, .5, -.5, .5, .5, -.5, .5]);
  }
  const tankCorners = order.length;
  for (const row of podRows) for (const { attributes, index } of flame.shapes) light(2, row, flame.hue, attributes.position.array, index.array);
  const shape = new T.BufferGeometry(), beam = { value: 0 };
  for (const [name, size] of Object.entries({ position: 3, corner: 2, tint: 3, mode: 1, bone: 1 })) shape.setAttribute(name, new T.Float32BufferAttribute(data[name], size));
  shape.setAttribute('uv', new T.Float32BufferAttribute(data.corner.map(value => value + .5), 2));
  shape.setIndex(order);
  const haze = own(new MeshBasicMaterial({
    map: halo.map, transparent: true, depthWrite: false, blending: T.CustomBlending,
    blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  }));
  // 그림판은 눈 쪽으로 당겨 서므로 그 앞에 그릴 빛도 같은 줄을 따라 당긴다(표의 앞 두 값). 음수면 그리지 않는다. 빈 줄은 행렬이 0이다.
  const paint = pose(haze, poses, 'lights', shader => {
    shader.uniforms.beam = beam;
    shader.vertexShader = 'uniform float beam;\nattribute vec2 corner;\nattribute vec3 tint;\nattribute float mode;\nvarying vec4 vGlow;\nvarying float vMode;\n' + swap(shader.vertexShader, '#include <project_vertex>', `
	vMode = mode;
	vGlow = vec4( tint, mode < 0.5 ? ${ring.share.toFixed(3)} : mode < 1.5 ? beam * ( 1.0 - poseD.z ) : poseD.x );
	float pull = mode < 0.5 ? poseD.y : mode < 1.5 ? poseD.x : poseD.x > 0.0 ? 0.0 : -1.0;
	vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
	mvPosition.xy += corner * ${halo.wide.toFixed(3)};
	gl_Position = pull < 0.0 || dot( poseA.xyz, poseA.xyz ) < 0.001 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - pull ), 1.0 );`);
    const text = swap(shader.fragmentShader, '#include <map_fragment>', 'vec4 halo = vMode > 0.5 && vMode < 1.5 ? texture2D( map, vMapUv ) : vec4( 1.0 );\n\tdiffuseColor = vec4( vGlow.rgb * halo.rgb, vGlow.a * halo.a );');
    shader.fragmentShader = 'varying vec4 vGlow;\nvarying float vMode;\n' + swap(text, '#include <premultiplied_alpha_fragment>', 'gl_FragColor.rgb *= gl_FragColor.a;\n\tif ( vMode > 0.5 ) gl_FragColor.a = 0.0;');
  });
  return { shape, paint, beam, tankCorners };
}
