import * as THREE from 'three';
import { surfaceFields } from '../mapped/surface-detail.js';

export function detailTexture(renderer) {
  const size = 128;
  const texture = new THREE.DataTexture(surfaceFields(size), size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}
