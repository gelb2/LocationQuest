import * as THREE from 'three';
import { facadeGrid, facadeWindow } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { imageTexture } from '../surfaces.js';
import { sizes } from './picture-size.js';
import { staged } from './stage-paint.js';
import { farPlain } from './wall-far.js';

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
  const side = layer === 'color' ? sizes.wall : sizes.pane, scale = side / facadeGrid.size;
  const texture = imageTexture(side, ctx => {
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
  vec2 recess(vec2 uv, vec3 eye, vec3 face, out vec2 within, out vec2 edge, out vec3 side, out vec2 roomShift) {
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
    roomShift = slide / span * (.285 / .16);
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

/** `tiles` 는 외벽 종류가 나눠 쓰는 그림이다. 거칠기 그림은 유리벽인지, 불 켜진 창 그림은 번호를 넷으로 나눈 나머지로만 달라진다. */
export function facadeMaterial(palette, index, normalMap, detail, tiles = new Map()) {
  const common = (layer, kind) => {
    if (!tiles.has(layer + kind)) tiles.set(layer + kind, facadeTile(palette, index, layer));
    return tiles.get(layer + kind);
  };
  const roughnessMap = common('roughness', palette.pattern === 'glass');
  const facade = new THREE.MeshStandardMaterial({
    map: facadeTile(palette, index, 'color'),
    normalMap, normalScale: new THREE.Vector2(.24, .24),
    roughness: .94, roughnessMap,
    emissiveMap: common('light', index % 4),
    emissive: '#fff1bf', emissiveIntensity: 0, side: THREE.DoubleSide,
  });
  facade.userData.extraTextures = [detail];
  facade.onBeforeCompile = shader => {
    shader.uniforms.wallDetail = { value: detail };
    shader.vertexShader = 'attribute vec3 rim; varying vec3 vRim;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim;');
    shader.fragmentShader = 'varying vec3 vRim; uniform sampler2D wallDetail;\n' + windowDepth + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 paneAt, paneEdge, roomShift, wallAt = vMapUv * vec2(${facadeGrid.width.toFixed(1)}, ${facadeGrid.height.toFixed(1)});
      vec3 paneSide = vec3(0.);
      vec2 recessed = recess(vec2(vMapUv.x, max(vMapUv.y, .003)), vViewPosition, normalize(vNormal), paneAt, paneEdge, paneSide, roomShift);
      vec4 wallTexel = textureGrad(map, recessed, dFdx(vMapUv), dFdy(vMapUv));
      float pane = paneEdge.x;
      // What hangs behind the glass differs from window to window: nothing, a blind let down part way, a pair of curtains
      // drawn to the sides, a sheer across the whole pane or a frosted film. Bare rooms show their back wall and floor.
      float tenant = paneNoise(floor(vMapUv * vec2(${facadeGrid.columns}., ${facadeGrid.rows}.)) + floor(vMapUv) * 3.);
      float kind = fract(tenant * 5.7), fold = fract(tenant * 17.), shade = fract(tenant * 41.);
      vec3 cloth = shade < .3 ? vec3(.80, .74, .60) : shade < .55 ? vec3(.84, .83, .78) : shade < .75 ? vec3(.66, .57, .45) : shade < .9 ? vec3(.50, .56, .62) : vec3(.74, .58, .55);
      float fine = 1. - smoothstep(.15, .5, max(length(dFdx(paneAt)), length(dFdy(paneAt))) * 18.);
      // A second plane behind the glass moves independently of the curtains and the frame.
      float metres = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));
      float interior = pane * (1. - smoothstep(.275, .423, metres));
      if (interior > 0.) {
        vec2 room = paneAt + roomShift;
        vec2 bounds = abs(room - .5);
        float back = 1. - smoothstep(.46, .5, max(bounds.x, bounds.y));
        float floorBand = smoothstep(.76, .82, room.y);
        vec3 lining = mix(vec3(.42, .44, .46), vec3(.95, .86, .71), back);
        lining = mix(lining, vec3(.52, .38, .26), floorBand);
        float shelf = step(.54, room.x) * step(.35, room.y) * step(room.y, .79) * back;
        lining *= 1. - shelf * (.32 + .34 * step(.72, fract(room.y * 7.)));
        float lamp = 1. - smoothstep(.035, .085, length(room - vec2(.28 + .38 * fold, .19)));
        vec3 roomLight = lining * (.08 + .17 * shade) + lamp * vec3(.48, .34, .16);
        wallTexel.rgb = mix(wallTexel.rgb, roomLight, .56 * interior);
      }
      float cover = 0.;
      if (kind < .3) {
        // The room: a darker ceiling, a lighter floor and the back wall a shade apart in every window.
        wallTexel.rgb *= (.78 + .44 * fract(tenant * 29.)) * mix(.8, 1.25, smoothstep(.35, 1., paneAt.y));
      } else if (kind < .5) {
        cover = step(paneAt.y, .2 + .7 * fold) * .82;
        cloth = mix(vec3(.78, .77, .72), cloth, .35) * mix(1., .86 + .14 * step(.5, fract(paneAt.y * 26.)), fine);
      } else if (kind < .72) {
        float side = .16 + .26 * fold;
        cover = max(step(paneAt.x, side), step(1. - side * (.55 + .9 * shade), paneAt.x)) * .9;
        cloth *= mix(1., .88 + .12 * sin(paneAt.x * 60.), fine);
      } else if (kind < .88) {
        cover = .45;
        cloth = mix(cloth, vec3(.92, .91, .87), .6);
      } else {
        cover = .7;
        cloth = vec3(.72, .76, .76);
      }
      cover *= pane;
      wallTexel.rgb = mix(wallTexel.rgb, cloth * .55, cover);
      // The top of the pane sits in the shade of its lintel.
      wallTexel.rgb *= 1. - pane * .42 * (1. - smoothstep(.0, .20, paneAt.y));
      wallTexel.rgb = mix(wallTexel.rgb, paneSide, paneEdge.y);
      // Rain carries dirt down from the parapet and from both ends of every sill. Dust and splashes gather at the foot.
      float perWall = max(length(dFdx(wallAt)), length(dFdy(wallAt))), nearWall = 1. - smoothstep(.05, .4, perWall);
      vec4 blot = texture2D(wallDetail, wallAt / vec2(13., 9.) + vRim.z * 7.), run = texture2D(wallDetail, vec2(wallAt.x / 3.3 + vRim.z, wallAt.y / 41.));
      vec2 sill = vec2(mod(fract(vMapUv.x) * ${facadeGrid.size}., 25.), mod((1. - fract(vMapUv.y)) * ${facadeGrid.size}., 42.));
      float under = step(28., sill.y) * (1. - (sill.y - 28.) / 17.) * exp(-pow(min(abs(sill.x - 4.6), abs(sill.x - 21.4)) / 1.5, 2.));
      float drip = smoothstep(.40, .74, run.r), wall = 1. - clamp(pane + paneEdge.y, 0., 1.);
      float grime = wall * clamp(exp(-vRim.y / 2.6) * (.18 + .85 * drip) + under * nearWall * .75 * drip + .42 * smoothstep(.46, .74, blot.r) * (.4 + .6 * drip), 0., 1.);
      wallTexel.rgb *= (.80 + .34 * vRim.z) * mix(vec3(1.), vec3(.47, .44, .41), grime);
      // Corners and parapets are chipped down to the lighter body of the wall.
      float worn = wall * (1. - smoothstep(.02, .20, min(min(wallAt.x, vRim.x), vRim.y * 1.4))) * smoothstep(.42, .60, texture2D(wallDetail, wallAt / 1.9).r) * nearWall;
      wallTexel.rgb = mix(wallTexel.rgb, vec3(.56, .53, .48), worn * .34);
      float foot = vMapUv.y * ${facadeGrid.height.toFixed(2)} - .7 * run.g;
      wallTexel.rgb *= mix(vec3(.44, .42, .39), vec3(1.), smoothstep(-.2, 1.5, foot));
      // Every floor's ledge shades a hand's breadth of wall under it, and its top edge catches the sky.
      float ledge = smoothstep(37.4, 38.2, sill.y) * (1. - smoothstep(38.2, 42., sill.y)) + (1. - smoothstep(0., 1.6, sill.y)) * .5;
      wallTexel.rgb *= 1. - wall * (.24 * ledge - .10 * smoothstep(35.6, 36., sill.y) * (1. - smoothstep(36.4, 36.8, sill.y)));
      // Stains wider than a window and streaks that run the height of the wall; each repeat of the windows a shade apart,
      // so the same five by three never reads twice. Close up, the plaster's grain.
      vec4 stain = texture2D(wallDetail, wallAt / vec2(31., 23.) + vRim.z * 5.);
      float streaks = smoothstep(.56, .86, texture2D(wallDetail, vec2(wallAt.x / 1.7 + vRim.z * 3., wallAt.y / 60.)).g) * exp(-vRim.y / 9.);
      float repeat = paneNoise(floor(vMapUv) + vRim.z * 17.);
      float grain = texture2D(wallDetail, wallAt / .55).r;
      wallTexel.rgb *= mix(vec3(1.), mix(vec3(.84, .82, .80), vec3(1.07, 1.05, 1.0), smoothstep(.3, .7, stain.b)) * (.94 + .12 * repeat) * (1. - .16 * streaks)
        * mix(1., .90 + .20 * grain, nearWall), wall);
      diffuseColor *= wallTexel;
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance = emissive * vec3(1., .72, .42) * pane * step(.52, fract(tenant * 7.3)) * (.35 + .75 * fract(tenant * 29.)) * (.72 + .28 * paneAt.y);
    `).replace('#include <aomap_fragment>', `
      float wallHeight = vMapUv.y * ${facadeGrid.height.toFixed(2)};
      float openSky = (.52 + .48 * smoothstep(-.5, 9., wallHeight)) * (1. - .35 * paneEdge.y);
      reflectedLight.indirectDiffuse *= openSky;
      reflectedLight.indirectSpecular *= mix(openSky, 1.9, pane);
    `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(mix(nonPerturbedNormal, normal, smoothstep(.22, .58, roughnessFactor)));
      // No two panes hang quite alike, so each shows another piece of sky.
      normal = normalize(normal + pane * .045 * (vec3(fract(tenant * 13.), fract(tenant * 31.), .5) - .5));
      // Glass reflects more where the room behind it is dark, and some panes are a little greener or bluer than others.
      roughnessFactor = mix(roughnessFactor, .05 + .06 * fract(tenant * 53.), pane);`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.specularColor = material.specularColorBlended = mix(material.specularColorBlended, mix(vec3(.10, .115, .11), vec3(.09, .105, .125), fract(tenant * 61.)) * (1.25 - .7 * cover), pane);`);
  };
  return staged(facade, 'wall', farPlain(detail));
}
