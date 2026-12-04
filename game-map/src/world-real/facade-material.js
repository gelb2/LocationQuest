import * as THREE from 'three';
import { facadeGrid, facadeWindow } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { imageTexture } from '../surfaces.js';

function wallPattern(ctx, { pattern, trim, accent }, size) {
  const line = (x, y, width, height, ink) => {
    ctx.fillStyle = ink;
    ctx.fillRect(x, y, width, height);
  };
  if (pattern === 'brick') {
    for (let row = 0; row < size; row++) {
      line(0, row, size, .2, '#e0cdb355');
      for (let x = row % 2 * 1.25; x < size; x += 2.5) line(x, row, .18, 1, '#e0cdb344');
    }
  } else if (pattern === 'tile') {
    for (let at = 0; at < size; at += 3.2) {
      line(0, at, size, .22, '#57514433');
      line(at, 0, .22, size, '#57514433');
    }
  } else if (pattern === 'stone') {
    for (let row = 0, y = 0; y < size; y += 10.667, row++) {
      line(0, y, size, .4, '#3c3b3855');
      for (let x = row % 2 * 8; x < size; x += 16) line(x, y, .4, 10.667, '#3c3b3844');
    }
  } else if (pattern === 'panel') {
    for (let x = 0; x < size; x += 2) line(x, 0, .7, size, '#48545a3d');
  } else if (pattern === 'tower') {
    // One bay in five is painted from the ground to the roof.
    line(0, 0, 25.6, size, accent);
    for (const x of [0, 25.6, 76.8]) line(x - .5, 0, 1, size, '#4a463e40');
  } else if (pattern === 'stucco') {
    for (let at = 0; at < 26; at++) line(hashId('drip' + at) % size, 0, .7, 20 + hashId('run' + at) % 60, '#5a4f3c16');
  }
  for (let row = 0; row < facadeGrid.rows; row++) line(0, facadeWindow(row, 0).y + 30, size, pattern === 'glass' ? 3 : 1.6, trim);
}

function facadeTile(palette, index, layer) {
  const scale = layer === 'color' ? 4 : 2;
  const texture = imageTexture(facadeGrid.size * scale, ctx => {
    const size = facadeGrid.size, color = layer === 'color', roughness = layer === 'roughness';
    ctx.scale(scale, scale);
    ctx.fillStyle = color ? palette.facade : roughness ? '#e7e7e7' : '#000000';
    ctx.fillRect(0, 0, size, size);
    if (color) {
      for (let i = 0; i < 850; i++) {
        const noise = hashId(index + ',' + i);
        ctx.fillStyle = noise % 3 === 0 ? '#efdfb024' : '#322d2616';
        ctx.fillRect(noise % size, (noise >>> 14) % size, (noise % 3 + 1) * .4, .4);
      }
      wallPattern(ctx, palette, size);
    }
    for (let row = 0; row < facadeGrid.rows; row++) {
      if (palette.pattern === 'glass' && layer !== 'light') {
        ctx.fillStyle = color ? '#4d6a73' : '#3c3c3c';
        ctx.fillRect(0, facadeWindow(row, 0).y + 1, size, 20);
      }
      for (let column = 0; column < facadeGrid.columns; column++) {
        const { x, y } = facadeWindow(row, column);
        if (color || roughness) {
          ctx.fillStyle = color ? palette.frame : '#afafaf';
          ctx.fillRect(x, y, 18, 22);
          ctx.fillStyle = color ? ['#31474b', '#2b3c40', '#3a4c4c'][(row + column * 2 + index) % 3] : '#333333';
          ctx.fillRect(x + 1.4, y + 1.6, 15.2, 18.6);
          ctx.fillStyle = color ? '#68848588' : '#484848';
          ctx.fillRect(x + 1.4, y + 1.6, 15.2, 5);
          ctx.fillStyle = color ? palette.frame : '#b1b1b1';
          ctx.fillRect(x + 8.4, y + 1.6, 1.2, 18.6);
          if (color && palette.pattern === 'brick' && column % 2 === 0) {
            // Window guards, common on brick villas.
            ctx.fillStyle = '#cfd2cc';
            for (let post = 1; post < 18; post += 2.4) ctx.fillRect(x + post, y + 11, .5, 10);
            ctx.fillRect(x, y + 11, 18, .7);
          }
        } else if ((row + column + index) % 4 === 0) {
          ctx.fillStyle = '#be8654';
          ctx.fillRect(x + 2, y + 2, 6, 18);
          ctx.fillRect(x + 10, y + 2, 6, 18);
        }
      }
    }
  }, layer !== 'roughness');
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Looks into each window as if the glass sat 16 cm behind the wall. Costs no geometry.
const windowDepth = `
  float paneNoise(vec2 cell) { return fract(sin(dot(cell, vec2(41.3, 289.1))) * 24634.63); }
  vec2 recess(vec2 uv, vec3 eye, vec3 face, out vec2 within, out vec2 edge, out vec3 side) {
    const float size = ${facadeGrid.size}.;
    vec3 view = normalize(eye), across = dFdx(-eye), down = dFdy(-eye);
    vec2 uvx = dFdx(uv), uvy = dFdy(uv);
    vec3 alongU = cross(down, face) * uvx.x + cross(face, across) * uvy.x, alongV = cross(down, face) * uvx.y + cross(face, across) * uvy.y;
    vec3 tangent = normalize(alongU), rise = normalize(alongV);
    float facing = max(.16, abs(dot(view, face)));
    // Canvas pixels: x to the right, y down, one window every 25 by 42.
    vec2 pixel = vec2(fract(uv.x), 1. - fract(uv.y)) * size, cell = floor(pixel / vec2(25., 42.));
    vec2 corner = cell * vec2(25., 42.) + vec2(5.4, 7.6), span = vec2(15.2, 18.6);
    vec2 slide = vec2(-dot(view, tangent) / ${facadeGrid.width.toFixed(1)}, dot(view, rise) / ${facadeGrid.height.toFixed(1)}) / facing * .16 * size;
    vec2 flat_ = (pixel - corner) / span, deep = (pixel + slide - corner) / span;
    bool inWindow = all(greaterThan(flat_, vec2(0.))) && all(lessThan(flat_, vec2(1.))) && cell.x < 5. && cell.y < 3.;
    within = clamp(deep, 0., 1.);
    if (!inWindow) { edge = vec2(0.); side = vec3(0.); return uv; }
    bool onGlass = all(greaterThan(deep, vec2(0.))) && all(lessThan(deep, vec2(1.)));
    edge = vec2(onGlass ? 1. : 0., onGlass ? 0. : 1.);
    // The reveal: sill bright, lintel dark.
    side = vec3(.40, .38, .35) * (deep.y >= 1. ? 1.15 : deep.y <= 0. ? .45 : .75);
    vec2 shifted = corner + within * span;
    return floor(uv) + vec2(shifted.x, size - shifted.y) / size;
  }
`;

export function facadeMaterial(palette, index, normalMap) {
  const roughnessMap = facadeTile(palette, index, 'roughness');
  const facade = new THREE.MeshStandardMaterial({
    map: facadeTile(palette, index, 'color'),
    normalMap, normalScale: new THREE.Vector2(.24, .24),
    roughness: .94, roughnessMap,
    emissiveMap: facadeTile(palette, index, 'light'),
    emissive: '#fff1bf', emissiveIntensity: 0, side: THREE.DoubleSide,
  });
  facade.onBeforeCompile = shader => {
    shader.fragmentShader = windowDepth + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 paneAt, paneEdge;
      vec3 paneSide = vec3(0.);
      vec2 recessed = recess(vec2(vMapUv.x, max(vMapUv.y, .003)), vViewPosition, normalize(vNormal), paneAt, paneEdge, paneSide);
      vec4 wallTexel = textureGrad(map, recessed, dFdx(vMapUv), dFdy(vMapUv));
      float pane = paneEdge.x;
      // Blinds and curtains differ from window to window.
      float tenant = paneNoise(floor(vMapUv * vec2(${facadeGrid.columns}., ${facadeGrid.rows}.)) + floor(vMapUv) * 3.);
      float blind = pane * step(.74, tenant) * step(paneAt.y, .28 + .62 * fract(tenant * 17.));
      wallTexel.rgb = mix(wallTexel.rgb, vec3(.33, .31, .27) * (.75 + .25 * fract(tenant * 41.)), blind * .62);
      // The top of the pane sits in the shade of its lintel.
      wallTexel.rgb *= 1. - pane * .42 * (1. - smoothstep(.0, .20, paneAt.y));
      wallTexel.rgb = mix(wallTexel.rgb, paneSide, paneEdge.y);
      // Splashes and dust darken the foot of every wall.
      float foot = vMapUv.y * ${facadeGrid.height.toFixed(2)} - .25 * paneNoise(floor(vMapUv * vec2(37., 1.)));
      wallTexel.rgb *= mix(vec3(.50,.48,.45), vec3(1.), smoothstep(-.1, .95, foot));
      diffuseColor *= wallTexel;
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance = emissive * vec3(1., .72, .42) * pane * step(.52, fract(tenant * 7.3)) * (.35 + .75 * fract(tenant * 29.)) * (.72 + .28 * paneAt.y);
    `).replace('#include <aomap_fragment>', `
      float wallHeight = vMapUv.y * ${facadeGrid.height.toFixed(2)};
      float openSky = (.52 + .48 * smoothstep(-.5, 9., wallHeight)) * (1. - .35 * paneEdge.y);
      reflectedLight.indirectDiffuse *= openSky;
      reflectedLight.indirectSpecular *= openSky;
    `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(mix(nonPerturbedNormal, normal, smoothstep(.22, .58, roughnessFactor)));`);
  };
  return facade;
}
