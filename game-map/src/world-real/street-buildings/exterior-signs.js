import * as THREE from 'three';
import { fitted } from '../../pictures/fitted.js';
import { sizes } from '../picture-size.js';

const standard = (name, options) => new THREE.MeshStandardMaterial({ name, ...options });

export function drawSign(label, background, foreground, font, { width = 512, height = 128 } = {}) {
  return {
    width,
    height,
    background,
    draw(paint, w = width, h = height) {
      paint.fillStyle = background;
      paint.fillRect(0, 0, w, h);
      paint.fillStyle = foreground;
      paint.font = font;
      paint.textAlign = 'center';
      paint.textBaseline = 'middle';
      paint.fillText(label, w / 2, h * .52, w * .85);
    },
  };
}

export function paintCanvas({ width, height, draw }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  return canvas;
}

export function sign(name, label, background, foreground, font, size) {
  return lettering(name, paintCanvas(drawSign(label, background, foreground, font, size)));
}

export function lettering(name, canvas) {
  const map = new THREE.CanvasTexture(fitted(canvas, canvas.width * sizes.print));
  map.colorSpace = THREE.SRGBColorSpace;
  return standard(name, { map, roughness: .59 });
}
