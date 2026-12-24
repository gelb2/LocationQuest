import * as THREE from 'three';
import { packSteps } from '../pictures/pack.js';
import { letGo } from '../webgl-resources.js';
import { paper, sizes } from './picture-size.js';
import { drain } from './steps.js';

const wide = 2048, space = 4;
export const font = (weight, size) => `${weight} ${size}px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;

/** Sunlight must not burn the letters out of a sign. */
export function calm(material) {
  material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.05));\n#include <opaque_fragment>'); };
  return material;
}

/** 이름판 그림의 재질. */
export const printMaterial = map => calm(new THREE.MeshStandardMaterial({ name: 'Bus stop names', map, emissiveMap: map, emissive: '#fff', emissiveIntensity: 0, roughness: .72 }));

/** Largest lettering that fits a name into a box, broken at its dots when that helps. */
export function write(ctx, name, [x, y, width, height], color, weight = 800) {
  const parts = name.split('·');
  let best;
  for (let count = 1; count <= parts.length; count++) {
    const lines = Array.from({ length: count }, (_, line) => parts.filter((_, at) => Math.floor(at * count / parts.length) === line).join('·'));
    ctx.font = font(weight, 100);
    const size = Math.min(height / count / 1.16, width / Math.max(...lines.map(line => ctx.measureText(line).width)) * 100);
    if (!best || size > best.size * 1.06) best = { size, lines };
  }
  ctx.font = font(weight, best.size);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  best.lines.forEach((line, at) => ctx.fillText(line, x + width / 2, y + height / 2 + (at - (best.lines.length - 1) / 2) * best.size * 1.16 + best.size * .04));
}

/** 이름판에 쓰는 글꼴과 픽셀 캔버스를 로딩 때 한 번 써 본다. 처음 쓰는 글자는 Chrome에서 66ms, WebKit에서 31ms가 걸렸다. */
export function rehearsePrints() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = paper(canvas);
  ctx.textBaseline = 'middle';
  for (const weight of [700, 800, 900]) write(ctx, '을지로3가·Euljiro 3(sam)-ga', [0, 0, 256, 64], '#fff', weight);
  ctx.getImageData(0, 0, 1, 1);
  canvas.width = canvas.height = 0;
}

/** Everything printed or lettered near the photographed places shares one picture. */
export class PrintSheet {
  height = space;
  items = [];

  /** Keeps room for a picture and returns its box. The box gets its place on the sheet when the sheet is painted.
   * `draw` gets the canvas with the box at 0, 0. */
  add(width, height, draw) {
    const box = [0, 0, width, height];
    this.items.push([box, draw]);
    return box;
  }

  /** Lays the pictures in rows from the tallest down, so a short one does not leave a tall row half empty. The sheet is that much shorter. */
  place() {
    let x = space, y = space, tall = 0;
    for (const [box] of [...this.items].sort((a, b) => b[0][3] - a[0][3])) {
      if (x + box[2] + space > wide) [x, y, tall] = [space, y + tall + space, 0];
      [box[0], box[1]] = [x, y];
      x += box[2] + space;
      tall = Math.max(tall, box[3]);
    }
    this.height = y + tall + space;
  }

  /** Paints all of it once. */
  material() { return drain(this.materialSteps()); }

  /** 이름판이 수백 장인 조각은 한 장마다 남은 시간을 살핀다. `pack` 이면 압축이 끝날 때까지 조각의 다음 일을 미룬다. 그리다 떠나면 그리던 그림을 비운다. */
  *materialSteps(pack = false) {
    this.place();
    const canvas = document.createElement('canvas'), ratio = sizes.print, map = new THREE.CanvasTexture(canvas);
    let made;
    try {
      canvas.width = wide * ratio;
      canvas.height = Math.ceil(this.height * ratio);
      const ctx = paper(canvas);
      ctx.textBaseline = 'middle';
      // 캔버스의 자리는 처음 그릴 때 잡힌다. 큰 것은 그것만으로 5~8ms다.
      ctx.clearRect(0, 0, 1, 1);
      yield;
      for (const [[x, y, width, height], draw] of this.items) {
        ctx.setTransform(ratio, 0, 0, ratio, x * ratio, y * ratio);
        draw(ctx, width, height);
        yield;
      }
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      if (pack) yield* packSteps(map, { alpha: true });
      return made = printMaterial(map);
    } finally {
      if (!made) letGo(map);
    }
  }

  /** Flat pictures in space. `run` is the direction their writing runs in, as the reader sees it. `flat` ones lie on the ground. */
  quads(list) {
    const positions = [], uvs = [], index = [];
    for (const { at: [x, y, z], run: [rx, rz], size: [width, tall], box: [left, top, w, h], flat } of list) {
      const start = positions.length / 3, u = [left / wide, (left + w) / wide], v = [1 - (top + h) / this.height, 1 - top / this.height];
      for (const [s, t] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) {
        positions.push(x + rx * width * s + (flat ? rz * tall * t : 0), y + (flat ? 0 : tall * t), z + rz * width * s - (flat ? rx * tall * t : 0));
        uvs.push(u[s > 0 ? 1 : 0], v[t > 0 ? 1 : 0]);
      }
      index.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }
}
