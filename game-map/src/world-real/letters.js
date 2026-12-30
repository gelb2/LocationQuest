// 정본: [GPU에 올리는 것](../../../design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것)
import * as THREE from 'three';
import { hashId } from '../mapped/spatial.js';
import { paper, sizes } from './picture-size.js';
import { calm } from './print-sheet.js';
import { letGo } from '../webgl-resources.js';
import { plainLand } from './plain-land.js';
import { drain } from './steps.js';
import { R11_EAC_Format, becomePacked, packLetters, packsLetters } from '../pictures/pack.js';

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

/** 간판 재질과 그 그림 자리. 조각 칸처럼 한 번 만들어 돌려 쓴다: 새 조각은 빌린 재질의 그림에 그리고, 떠난 조각은 GPU 의 그림을 놓고 돌려준다.
 * `made` 는 정원(`fill`) 안의 기본 재질만 지도가 맡게 한다. 정원을 넘겨 만든 여분 재질은 반납할 때 그림과 함께 바로 해제한다. */
export function signPool(made = () => {}, initTexture) {
  const lent = new Set(), kinds = { 'Shop signs': { roughness: .62, spare: [], pooled: new WeakSet(), cap: undefined } };
  function make(name, pool) {
    const map = letterTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
    map.wrapS = THREE.RepeatWrapping;
    const material = signPaint({ name, map, roughness: kinds[name].roughness });
    if (pool) {
      kinds[name].pooled.add(material);
      made(material);
      initTexture?.(map);
    }
    return material;
  }
  return {
    /** 로딩에서 `count` 벌을 만들어 둔다. */
    fill(count) {
      for (const [name, entry] of Object.entries(kinds)) {
        entry.cap = count;
        while (entry.spare.length < count) entry.spare.push(make(name, true));
        while (entry.spare.length > count) {
          const extra = entry.spare.pop();
          entry.pooled.delete(extra);
          letGo(extra.map);
          extra.dispose();
        }
      }
    },
    /** 재질 하나를 빌린다. `release` 는 처음 부를 때만 돌려준다. 그 뒤에 빌려 간 조각의 그림은 건드리지 않는다. */
    take(name) {
      const entry = kinds[name];
      const pooled = entry.spare.length > 0 || entry.cap === undefined;
      const loan = { material: entry.spare.pop() ?? make(name, pooled), release };
      loan.material.emissiveIntensity = 0;
      lent.add(loan);
      return loan;
      function release() {
        if (!lent.delete(loan)) return;
        letGo(loan.material.map);
        if (entry.pooled.has(loan.material) && (entry.cap === undefined || entry.spare.length < entry.cap)) {
          entry.spare.push(loan.material);
        } else {
          entry.pooled.delete(loan.material);
          loan.material.dispose();
        }
      }
    },
    /** 빌려 간 재질의 수. */
    get lent() { return lent.size; },
    /** 풀에 남은 재질과 그림을 모두 해제한다. */
    dispose() {
      for (const loan of [...lent]) loan.release();
      for (const entry of Object.values(kinds)) {
        for (const material of entry.spare) {
          letGo(material.map);
          material.dispose();
        }
        entry.spare.length = 0;
      }
    },
  };
}

/** Puts a new picture in a texture that is used again. The GPU lets the old one go first: the new one has its own size. */
function refill(map, data, width, height) {
  map.dispose();
  Object.assign(map, { isCompressedTexture: false, isDataTexture: true, format: THREE.RedFormat, mipmaps: [], generateMipmaps: true });
  map.image = { data, width, height };
  map.onUpdate = texture => { texture.image.data = null; texture.onUpdate = null; };
  map.needsUpdate = true;
  return map;
}

/** 간판 그림의 가로세로 비율. 이름판과 같다. */
export const signScale = sizes.print;

/** 간판 그림의 폭과 두 칸의 크기(데스크톱 화소). 가게 간판은 가로로 긴 칸, 돌출 간판은 세로로 긴 칸이다. */
const sheetWide = 4096, boardCell = { width: 176, height: 32 }, bladeCell = { width: 40, height: 204 };
const across = Math.floor(sheetWide / boardCell.width), upright = Math.floor(sheetWide / bladeCell.width), stacked = 6, band = 208;
/** 한 조각이 담는 이름의 상한. */
export const signMost = { boards: across * 64, blades: 125 };

/** 가게 간판 `boards` 개와 돌출 간판 `blades` 개를 한 장에 놓는다. 돌출 간판은 위쪽 띠에 세우고, 띠의 남는 폭에는 가게 간판을 여섯 줄씩 채운다. 나머지 가게 간판은 그 아래에 한 줄씩 놓는다.
 * `blocks` 는 한 걸음에 그릴 묶음이다. 칸(`cells`)의 자리는 묶음의 왼쪽 위에서 잰다. */
export function signPlan(boards, blades) {
  const blocks = [], places = { board: [], blade: [] }, bands = Math.ceil(blades / upright);
  function add(kind, left, top, size, cells) {
    const block = { left, top, width: 0, height: size.height, cells: [] };
    for (const [x, y] of cells) {
      const index = places[kind].push([left + x, top + y]) - 1;
      block.cells.push({ kind, index, left: x, top: y, ...size });
      block.width = Math.max(block.width, x + size.width); block.height = Math.max(block.height, y + size.height);
    }
    blocks.push(block);
  }
  const line = (from, to, wide) => Array.from({ length: to - from }, (_, i) => [i * wide, 0]);
  let placed = 0;
  for (let row = 0; row < bands; row++) {
    const count = Math.min(upright, blades - row * upright), top = row * band, free = Math.floor((sheetWide - count * bladeCell.width) / boardCell.width), first = sheetWide - free * boardCell.width;
    for (let from = 0; from < count; from += 25) add('blade', from * bladeCell.width, top, bladeCell, line(from, Math.min(count, from + 25), bladeCell.width));
    for (let from = 0; from < free && placed < boards; from += 5) {
      const wide = Math.min(5, free - from), cells = Array.from({ length: Math.min(boards - placed, wide * stacked) }, (_, i) => [i % wide * boardCell.width, Math.floor(i / wide) * boardCell.height]);
      placed += cells.length;
      add('board', first + from * boardCell.width, top, boardCell, cells);
    }
  }
  const under = bands * band, rows = Math.ceil((boards - placed) / across);
  for (let row = 0; row < rows; row++, placed += across) add('board', 0, under + row * boardCell.height, boardCell, line(0, Math.min(across, boards - placed), boardCell.width));
  const height = Math.max(boardCell.height, under + rows * boardCell.height);
  return {
    width: sheetWide, height, blocks,
    /** 칸의 그림 좌표: 왼쪽, 오른쪽, 아래, 위. 이웃 칸이 번지지 않게 `inset` 만큼(칸에 대한 몫) 안쪽을 읽는다. */
    corners(kind, index, name, [aside, inside] = [.01, .05]) {
      const [left, top] = places[kind][index], { width, height: tall } = kind === 'board' ? boardCell : bladeCell, ride = signKind(name);
      return [signAcross((left + width * aside) / sheetWide, ride), signAcross((left + width * (1 - aside)) / sheetWide, ride), 1 - (top + tall * (1 - inside)) / height, 1 - (top + tall * inside) / height];
    },
  };
}

/** Paints sign boards a block at a time, as a canvas would in full colour, and keeps one byte a texel: how much of it is ink.
 * `draw(ctx, cell)` letters a board whose ink is already the fill. Yields every block: eight rows of 23 boards take 14 ms.
 * The sizes of `plan` are the desktop's; the picture is `signScale` times that on each side. `nameOf` gives the name of a cell.
 * `into` gives the texture that takes the picture, asked for once it is painted; without it a new one is made. */
export function* signSheet(plan, nameOf, draw, into) {
  const width = plan.width * signScale, height = plan.height * signScale, data = new Uint8Array(width * height), canvas = document.createElement('canvas');
  canvas.width = Math.max(...plan.blocks.map(block => block.width)) * signScale;
  canvas.height = Math.max(...plan.blocks.map(block => block.height)) * signScale;
  const ctx = paper(canvas);
  ctx.scale?.(signScale, signScale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [order, block] of plan.blocks.entries()) {
    if (order) yield;
    ctx.clearRect(0, 0, block.width, block.height);
    for (const cell of block.cells) {
      const [board, ink] = signBoards[signKind(nameOf(cell))];
      ctx.fillStyle = board;
      ctx.fillRect(cell.left, cell.top, cell.width, cell.height);
      ctx.fillStyle = ink;
      draw(ctx, cell);
    }
    const wide = block.width * signScale, pixels = ctx.getImageData(0, 0, wide, block.height * signScale).data;
    for (const cell of block.cells) {
      const { channel, table } = inkTables[signKind(nameOf(cell))], left = cell.left * signScale, top = cell.top * signScale, across = cell.width * signScale, down = cell.height * signScale;
      for (let y = 0; y < down; y++) {
        const from = ((top + y) * wide + left) * 4 + channel, to = (height - 1 - block.top * signScale - top - y) * width + block.left * signScale + left;
        for (let x = 0; x < across; x++) data[to + x] = table[pixels[from + x * 4]];
      }
    }
  }
  canvas.width = canvas.height = 0;
  if (into) {
    let levels;
    if (packsLetters()) yield packLetters(data, width, height).then(made => { levels = made; });
    // 자리는 압축을 기다린 뒤에 빌린다. 빌린 뒤에 조각이 떠나면 빌린 쪽(ground-floor.js)이 돌려준다.
    return levels ? becomePacked(into(), levels, R11_EAC_Format) : refill(into(), data, width, height);
  }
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

// 도로 글자는 서울 전체에 463자이고 한 번에 보이는 조각 16칸에는 많아야 229자다. 256칸 한 장이면 모두 담는다.
const glyphSide = 16, atOnce = 4;
export const glyphCell = sizes.glyph;

/** 도로 글자 그림 한 장과 재질 하나. 조각은 글자 칸을 빌려 uv 만 갖고, 처음 나온 글자만 그 칸에 올린다.
 * `paint(letter)` 는 흰 글자 한 칸의 RGBA 픽셀을 준다. */
export function roadWordSheet(renderer) {
  const size = glyphSide * glyphCell;
  const map = letterTexture(null, size, size, THREE.RGFormat);
  map.userData.strips = false;
  map.onUpdate = null;
  // 자리만 로딩에서 잡는다. 빈 칸은 GPU 가 0으로 채운다.
  map.source.dataReady = false;
  renderer.initTexture(map);
  map.source.dataReady = true;
  const material = roadPaint(map), source = new THREE.DataTexture(null, glyphCell, glyphCell, THREE.RGFormat), at = new THREE.Vector2();
  // 빌려 간 조각이 없는 칸은 앞에서부터 다시 쓴다. 그때까지는 올린 글자를 그대로 둔다.
  const cells = new Map(), idle = new Set(Array.from({ length: glyphSide * glyphSide }, (_, index) => ({ index, users: 0, letter: undefined })));
  /** 그린 글자를 칸에 올린다. 줄인 그림은 마지막 글자를 올린 뒤 한 번만 만든다. */
  function send(fresh, paint) {
    fresh.forEach((cell, order) => {
      source.image = { data: wordPixels(paint(cell.letter), glyphCell), width: glyphCell, height: glyphCell };
      map.generateMipmaps = order === fresh.length - 1;
      try { renderer.copyTextureToTexture(source, map, null, at.set(cell.index % glyphSide * glyphCell, Math.floor(cell.index / glyphSide) * glyphCell)); }
      finally { map.generateMipmaps = true; }
    });
    fresh.length = 0;
  }
  /** 글자 칸을 빌린다. 새 글자 `atOnce` 개마다 올리고 쉰다. 쉬는 동안 조각이 떠나면 빌린 칸을 돌려준다. */
  function* takeSteps(letters, paint) {
    const taken = [], uv = new Map(), fresh = [];
    let out = false, done = false;
    const release = () => {
      if (out) return;
      out = true;
      for (const cell of taken) if (--cell.users === 0) idle.add(cell);
    };
    try {
      for (const letter of letters) {
        let cell = cells.get(letter);
        if (!cell) {
          cell = idle.values().next().value;
          if (!cell) continue;
          cells.delete(cell.letter);
          cell.letter = letter;
          cells.set(letter, cell);
          fresh.push(cell);
        }
        idle.delete(cell);
        cell.users++;
        taken.push(cell);
        const column = cell.index % glyphSide, row = Math.floor(cell.index / glyphSide);
        uv.set(letter, [column / glyphSide, row / glyphSide, (column + 1) / glyphSide, (row + 1) / glyphSide]);
        // 올리지 않은 칸을 남긴 채 쉬지 않는다. 그 사이 조각이 떠나면 다음 조각은 빈 칸을 이미 그린 글자로 안다.
        if (fresh.length === atOnce) { send(fresh, paint); yield; }
      }
      send(fresh, paint);
      done = true;
    } finally { if (!done) release(); }
    return { uv, release };
  }
  return { material, map, takeSteps, take: (letters, paint) => drain(takeSteps(letters, paint)) };
}

/** Words painted on a road, from the pixels of a canvas lettered in white on nothing. Two bytes a texel keep what four did:
 * whether a texel has paint (its white, which darkens the filtered rim of a letter) and how much of it (its alpha). */
export function paintedWords(pixels, size) {
  return letterTexture(wordPixels(pixels, size), size, size, THREE.RGFormat);
}

function wordPixels(pixels, size) {
  const data = new Uint8Array(size * size * 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4, to = ((size - 1 - y) * size + x) * 2;
      data[to] = pixels[from];
      data[to + 1] = pixels[from + 3];
    }
  }
  return data;
}

/** The material of the painted words. */
export function roadPaint(map) {
  const material = new THREE.MeshStandardMaterial({ name: 'Road words', color: '#e4e3da', roughness: .85, map, alphaTest: .5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'vec2 roadWord = texture2D( map, vMapUv ).rg;\ndiffuseColor *= vec4( vec3( roadWord.x ), roadWord.y );');
  };
  return plainLand(material);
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
  // 원에 걸친 칸의 재질(stand-ring.js)까지 엮는다.
  road.receiveShadow = road.userData.ringed = true;
  sign.name = 'Shop signs';
  road.name = 'Road words';
  const group = new THREE.Group().add(sign, road);
  group.userData.dispose = () => { geometry.dispose(); for (const { material } of [sign, road]) { material.map.dispose(); material.dispose(); } };
  return group;
}
