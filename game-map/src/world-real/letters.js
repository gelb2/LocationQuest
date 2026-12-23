// 정본: [GPU에 올리는 것](../../../design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것)
import * as THREE from 'three';
import { hashId } from '../mapped/spatial.js';
import { paper } from './picture-size.js';
import { calm } from './print-sheet.js';

/** Board and lettering of the painted signs. */
export const signBoards = [['#f4f1e6', '#1e5a3a'], ['#a63a2c', '#fbf0d8'], ['#33363c', '#f2e3d2'], ['#e0a526', '#3d2413'], ['#23518f', '#f1f4f8'],
  ['#2d7f9a', '#eef7f8'], ['#eceae2', '#9b2c24'], ['#2f7d4f', '#fdf6d6'], ['#55606a', '#f6e6a0'], ['#f7f5ee', '#27406b']];
/** Which board carries a name. */
export const signKind = name => hashId(name) % signBoards.length;
/** A sign's texture coordinate across: the sheet repeats every whole number, so two times the kind rides on it to the shader. */
export const signAcross = (u, kind) => u + 2 * kind;

const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
const light = [.2126, .7152, .0722];

/** For one board: the canvas channel that differs most between board and ink, and what each of its values stores, the share of the way
 * from the board's light to the ink's in linear light, where the GPU filters. The canvas itself mixes the two in sRGB. */
export const inkTables = signBoards.map(pair => {
  const [board, ink] = pair.map(hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255));
  const channel = [0, 1, 2].reduce((most, c) => Math.abs(ink[c] - board[c]) > Math.abs(ink[most] - board[most]) ? c : most);
  const lightOf = color => color.reduce((sum, value, c) => sum + light[c] * linear(value), 0);
  const from = lightOf(board), span = lightOf(ink) - from;
  const table = Uint8Array.from({ length: 256 }, (_, value) => {
    const share = Math.min(1, Math.max(0, (value / 255 - board[channel]) / (ink[channel] - board[channel])));
    return Math.round(Math.min(1, Math.max(0, (lightOf(board.map((b, c) => b + share * (ink[c] - b))) - from) / span)) * 255);
  });
  return { channel, table };
});

/** A picture of one or two bytes a texel, its first row at the bottom. The page lets its bytes go once the GPU has them. */
function letterTexture(data, width, height, format) {
  const map = new THREE.DataTexture(data, width, height, format);
  Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  map.userData.strips = true;
  map.onUpdate = texture => { texture.image.data = null; texture.onUpdate = null; };
  return map;
}

/** Paints sign boards a row at a time, as a canvas would in full colour, and keeps one byte a texel: how much of it is ink.
 * `draw(ctx, name, left)` letters a board whose ink is already the fill. Yields every few rows. */
export function* signSheet(width, cell, names, draw) {
  const { columns } = cell, rows = Math.max(1, Math.ceil(names.length / columns)), height = rows * cell.height;
  const data = new Uint8Array(width * height), canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = cell.height;
  const ctx = paper(canvas);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let row = 0; row < rows; row++) {
    if (row && row % 8 === 0) yield;
    const line = names.slice(row * columns, (row + 1) * columns);
    ctx.clearRect(0, 0, width, cell.height);
    line.forEach((name, column) => {
      const [board, ink] = signBoards[signKind(name)];
      ctx.fillStyle = board;
      ctx.fillRect(column * cell.width, 0, cell.width, cell.height);
      ctx.fillStyle = ink;
      draw(ctx, name, column * cell.width);
    });
    const pixels = ctx.getImageData(0, 0, width, cell.height).data;
    line.forEach((name, column) => {
      const { channel, table } = inkTables[signKind(name)];
      for (let y = 0; y < cell.height; y++) {
        const from = (y * width + column * cell.width) * 4 + channel, to = (height - 1 - row * cell.height - y) * width + column * cell.width;
        for (let x = 0; x < cell.width; x++) data[to + x] = table[pixels[from + x * 4]];
      }
    });
  }
  canvas.width = canvas.height = 0;
  const map = letterTexture(data, width, height, THREE.RedFormat);
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

const boardColours = { signBoard: { value: signBoards.map(([board]) => new THREE.Color(board)) }, signInk: { value: signBoards.map(([, ink]) => new THREE.Color(ink)) } };

/** A sign material: the shader mixes the board's two colours by the byte of the sheet, on the wall and in its light at night. */
export function signPaint(parameters) {
  const material = calm(new THREE.MeshStandardMaterial({ ...parameters, emissiveMap: parameters.map, emissive: '#fff', emissiveIntensity: 0 }));
  const sunlit = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    sunlit(shader);
    Object.assign(shader.uniforms, boardColours);
    shader.fragmentShader = `uniform vec3 signBoard[${signBoards.length}], signInk[${signBoards.length}];\n` + shader.fragmentShader
      .replace('#include <map_fragment>', 'int signKind = int( floor( ( vMapUv.x + 0.5 ) * 0.5 ) );\nvec3 signColour = mix( signBoard[ signKind ], signInk[ signKind ], texture2D( map, vMapUv ).r );\ndiffuseColor.rgb *= signColour;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= signColour;');
  };
  return material;
}

/** Words painted on a road, from the pixels of a canvas lettered in white on nothing. Two bytes a texel keep what four did:
 * whether a texel has paint (its white, which darkens the filtered rim of a letter) and how much of it (its alpha). */
export function paintedWords(pixels, size) {
  const data = new Uint8Array(size * size * 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4, to = ((size - 1 - y) * size + x) * 2;
      data[to] = pixels[from];
      data[to + 1] = pixels[from + 3];
    }
  }
  return letterTexture(data, size, size, THREE.RGFormat);
}

/** The material of the painted words. */
export function roadPaint(map) {
  const material = new THREE.MeshStandardMaterial({ name: 'Road words', color: '#e4e3da', roughness: .85, map, alphaTest: .5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'vec2 roadWord = texture2D( map, vMapUv ).rg;\ndiffuseColor *= vec4( vec3( roadWord.x ), roadWord.y );');
  };
  return material;
}

/** One small triangle of each kind, for loading to build their shaders. The materials live as long as the map, so the programs stay. */
export function letterShaders() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
  const sheet = letterTexture(new Uint8Array(1), 1, 1, THREE.RedFormat), words = letterTexture(new Uint8Array(2), 1, 1, THREE.RGFormat);
  const sign = new THREE.Mesh(geometry, signPaint({ name: 'Shop signs', map: sheet, roughness: .62 }));
  const road = new THREE.Mesh(geometry, roadPaint(words));
  road.receiveShadow = true;
  sign.name = 'Shop signs';
  road.name = 'Road words';
  const group = new THREE.Group().add(sign, road);
  group.userData.dispose = () => { geometry.dispose(); for (const { material } of [sign, road]) { material.map.dispose(); material.dispose(); } };
  return group;
}
