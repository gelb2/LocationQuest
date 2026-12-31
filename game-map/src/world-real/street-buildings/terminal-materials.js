import * as THREE from 'three';
import { drawSign, lettering, paintCanvas } from './exterior-signs.js';
import { faraway, farawayWeathered } from './far-finish.js';
import { onConcrete } from '../materials.js';

const standard = (name, options) => new THREE.MeshStandardMaterial({ name, ...options });

const storeSigns = [
  ['7-ELEVEN', '#272931', '#e9e3d8'],
  ['신한은행', '#263f7d', '#e4eafa'],
  ['COMPOSE COFFEE', '#302e22', '#d8be70'],
  ['emart', '#253138', '#ece5d2'],
];

const shopSignSheet = {
  width: 512,
  height: 64 * storeSigns.length,
  draw(paint, width = 512) {
    paint.textAlign = 'center';
    paint.textBaseline = 'middle';
    paint.font = '700 38px sans-serif';
    for (const [index, [label, background, ink]] of storeSigns.entries()) {
      const y = index * 64;
      paint.fillStyle = background;
      paint.fillRect(0, y, width, 64);
      paint.fillStyle = ink;
      paint.fillText(label, width / 2, y + 33, width * .87);
    }
  },
};

export const terminalSigns = {
  southSign: drawSign('emart', '#e9ad22', '#3b3526', '700 108px sans-serif'),
  northSign: drawSign('이프라자', '#465d6b', '#e0dfd2', '700 82px sans-serif'),
  plazaSign: drawSign('이프라자', '#d4d5cf', '#594340', '700 69px sans-serif', { width: 320, height: 416 }),
  paleBanner: drawSign('e', '#dedbd1', '#bf9c53', '300 206px sans-serif', { width: 320, height: 416 }),
  shopSigns: shopSignSheet,
};

function shopSignAtlas() {
  return lettering('Terminal shop signs', paintCanvas(shopSignSheet));
}

export function shopSignUV(index) {
  const margin = .012;
  const top = 1 - index / storeSigns.length - margin;
  const bottom = 1 - (index + 1) / storeSigns.length + margin;
  return [[1, bottom], [0, bottom], [0, top], [1, top]];
}

/** Rain streaks, stains wider than a window and the grain of the pour on the terminal's concrete. The photograph repeats every 5 m and its
 * veins read as marble, so only a quarter of its variation is kept over the painted colour `paint`. */
function weathered(material, detail, paint) {
  if (!detail) return material;
  material.userData.extraTextures = [detail];
  material.customProgramCacheKey = () => 'terminal-weathered';
  material.onBeforeCompile = shader => {
    shader.uniforms.wallDetail = { value: detail };
    shader.uniforms.paint = { value: new THREE.Color(paint) };
    shader.fragmentShader = 'uniform sampler2D wallDetail; uniform vec3 paint;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb = mix(paint, diffuseColor.rgb, .25);
      vec2 wallAt = vMapUv * 5.;
      float runs = smoothstep(.52, .86, texture2D(wallDetail, vec2(wallAt.x / 1.9, wallAt.y / 47.)).g);
      float blot = smoothstep(.30, .75, texture2D(wallDetail, wallAt / vec2(17., 11.)).b);
      diffuseColor.rgb *= mix(.86, 1.05, blot) * (1. - .22 * runs) * (.94 + .12 * texture2D(wallDetail, wallAt / .6).r);`);
  };
  return farawayWeathered(material, detail, paint);
}

export function terminalMaterials({ concrete, detail }) {
  return faraway({
    slab: weathered(standard('Terminal concrete', { map: concrete, color: onConcrete('#b3b2ab'), roughness: .9 }), detail, '#b3b2ab'),
    roof: standard('Terminal roof', { map: concrete, color: onConcrete('#63717b'), roughness: .88 }),
    liner: standard('Terminal fascia', { color: '#8d989e', roughness: .57, metalness: .23 }),
    glass: standard('Terminal curtain wall', { color: '#5588a5', roughness: .24,
      metalness: .40, vertexColors: true }),
    shop: standard('Terminal shop glass', { color: '#364e55', roughness: .31,
      metalness: .29, emissive: '#9b8054', emissiveIntensity: 0 }),
    frame: standard('Terminal frames', { color: '#2b424f', roughness: .52, metalness: .27 }),
    louver: standard('Terminal louvers', { color: '#756857', roughness: .65, metalness: .20 }),
    white: weathered(standard('Terminal light trim', { map: concrete, color: onConcrete('#bebeb4'), roughness: .66 }), detail, '#bebeb4'),
    // The rear windows: tinted glass that shows the sky, with blinds behind some panes.
    pane: standard('Terminal rear glass', { color: '#ffffff', vertexColors: true, roughness: .08, metalness: .55 }),
    joint: standard('Terminal panel joints', { color: '#77766f', roughness: .92 }),
    board: standard('Terminal dark sign band', { color: '#25333a', roughness: .83 }),
    yellow: standard('Terminal yellow backing', { color: '#e0a91d', roughness: .63 }),
    southSign: lettering('Terminal south sign', paintCanvas(terminalSigns.southSign)),
    northSign: lettering('Terminal north sign', paintCanvas(terminalSigns.northSign)),
    plazaSign: lettering('Terminal plaza panel', paintCanvas(terminalSigns.plazaSign)),
    paleBanner: lettering('Terminal pale banner', paintCanvas(terminalSigns.paleBanner)),
    shopSigns: shopSignAtlas(),
  });
}
