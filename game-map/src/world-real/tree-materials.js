import * as THREE from 'three';
import { imageTexture } from '../surfaces.js';
import { hashId } from '../mapped/spatial.js';

function canopyTexture() {
  const texture = imageTexture(256, (ctx, size) => {
    ctx.fillStyle = '#b0b0a1';
    ctx.fillRect(0, 0, size, size);
    for (let index = 0; index < 5800; index++) {
      const seed = hashId('leaf:' + index);
      const x = seed % size, y = (seed >>> 12) % size;
      const stretch = 1.4 + (seed >>> 27) * .16;
      const tint = ['#3a45266a', '#677841b0', '#f8edbb88', '#96a452a9'][seed % 4];
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.ellipse(x, y, stretch, stretch * .56, (seed % 314) * .01, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function barkTexture() {
  const texture = imageTexture(128, (ctx, size) => {
    ctx.fillStyle = '#8d7d64';
    ctx.fillRect(0, 0, size, size);
    for (let index = 0; index < 260; index++) {
      const seed = hashId('bark:' + index);
      const x = seed % 128, y = (seed >>> 14) % 128;
      ctx.fillStyle = seed % 3 === 1 ? '#ccb98c57' : '#4a403461';
      ctx.fillRect(x, y, .5 + seed % 3, 13 + (seed >>> 27));
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.5, 2);
  return texture;
}

export function treeSurfaces() {
  const map = canopyTexture();
  const bark = barkTexture();
  return {
    crown: new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .18, roughness: .9 }),
    trunk: new THREE.MeshStandardMaterial({ color: '#a89a7b', map: bark, bumpMap: bark, bumpScale: .12, roughness: .97 }),
  };
}

export function crownShape() {
  const crown = new THREE.IcosahedronGeometry(1, 1);
  const positions = crown.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const contour = 1 + Math.sin(x * 12 + y * 4) * Math.cos(z * 9 - y * 5) * .095 + .04 * Math.cos(z * 17 - x * 3);
    positions.setXYZ(i, x * contour, y * contour, z * contour);
  }
  crown.computeVertexNormals();
  return crown;
}
