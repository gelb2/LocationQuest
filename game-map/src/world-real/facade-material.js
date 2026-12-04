import * as THREE from 'three';
import { facadeGrid, facadeWindow } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { imageTexture } from '../surfaces.js';

function wallPattern(ctx, { pattern, trim }, size) {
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
        ctx.fillRect(noise % size, (noise >>> 14) % size, noise % 3 + 1, 1);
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
    // Streets and neighbours block the sky near the ground, so a wall darkens towards its foot.
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
      float wallHeight = vMapUv.y * ${facadeGrid.height.toFixed(2)};
      float openSky = .52 + .48 * smoothstep(-.5, 9., wallHeight);
      reflectedLight.indirectDiffuse *= openSky;
      reflectedLight.indirectSpecular *= openSky;
    `);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal = normalize(mix(nonPerturbedNormal, normal, smoothstep(.22, .58, roughnessFactor)));`,
    );
  };
  return facade;
}
