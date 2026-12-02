import * as THREE from 'three';
import { facadeGrid, facadeWindow } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { imageTexture } from '../surfaces.js';

function facadeTile(palette, index, layer) {
  const texture = imageTexture(facadeGrid.size, (ctx, size) => {
    const color = layer === 'color', roughness = layer === 'roughness';
    ctx.fillStyle = color ? palette.facade : roughness ? '#e7e7e7' : '#000000';
    ctx.fillRect(0, 0, size, size);
    if (color) {
      for (let i = 0; i < 850; i++) {
        const noise = hashId(index + ',' + i);
        ctx.fillStyle = noise % 3 === 0 ? '#efdfb031' : '#322d261d';
        ctx.fillRect(noise % size, (noise >>> 14) % size, noise % 3 + 1, 1);
      }
    }
    for (let row = 0; row < facadeGrid.rows; row++) {
      for (let column = 0; column < facadeGrid.columns; column++) {
        const { x, y } = facadeWindow(row, column);
        if (color && column === 0) {
          ctx.fillStyle = palette.trim;
          ctx.fillRect(0, y + 23, size, 3);
        }
        if (color || roughness) {
          ctx.fillStyle = color ? '#393d3c' : '#afafaf';
          ctx.fillRect(x, y, 18, 22);
          ctx.fillStyle = color ? '#31474b' : '#333333';
          ctx.fillRect(x + 2, y + 2, 14, 18);
          ctx.fillStyle = color ? '#688485' : '#484848';
          ctx.fillRect(x + 2, y + 2, 14, 5);
          ctx.fillStyle = color ? '#3a5255' : '#b1b1b1';
          ctx.fillRect(x + 8, y + 2, 2, 18);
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
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      normal = normalize(mix(nonPerturbedNormal, normal, smoothstep(.22, .58, roughnessFactor)));`,
    );
  };
  return facade;
}
