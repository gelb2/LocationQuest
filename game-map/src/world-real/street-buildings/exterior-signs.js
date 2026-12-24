import * as THREE from 'three';
import { fitted } from '../../pictures/fitted.js';
import { sizes } from '../picture-size.js';

const standard = (name, options) => new THREE.MeshStandardMaterial({ name, ...options });

export function sign(name, label, background, foreground, font, { width = 512, height = 128 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const paint = canvas.getContext('2d');
  paint.fillStyle = background;
  paint.fillRect(0, 0, width, height);
  paint.fillStyle = foreground;
  paint.font = font;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.fillText(label, width / 2, height * .52, width * .85);
  return lettering(name, canvas);
}

export function lettering(name, canvas) {
  const map = new THREE.CanvasTexture(fitted(canvas, canvas.width * sizes.print));
  map.colorSpace = THREE.SRGBColorSpace;
  return standard(name, { map, roughness: .59 });
}
