// 정본: [먼 건물 상자](../../../design/TERRAIN-DATA-CANON.md#먼-건물-상자) · [벽과 땅을 넘겨주는 원](../../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 먼 건물 상자. 조각 너머의 건물마다 창 그림을 입은 상자 하나다. 도시를 정사각 칸으로 나눠 칸마다 한 줄로 이어 두고, 보는 곳 둘레의 칸만 GPU 에 올린다.
// 그릴 때마다 칸을 거리 끝, 조각, 화면, 가림의 차례로 걸러 이어진 칸끼리 한 번에 보낸다.
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { boxOf, toneCount } from './far-box-file.js';
import { ringSide } from './stand-ring.js';
import wallLook from './factory/wall-look.json' with { type: 'json' };

const { boxCell } = drawRules().reach;
// 땅에서는 이만큼 갈 때마다, 하늘에서는 이만큼 가거나 조금 돌 때마다 올릴 칸을 다시 고른다.
const groundStep = 60, skyStep = 240;
/** 하늘에서 멀리 있는 칸은 낮은 건물부터 솎는다. [이 거리까지, 남기는 몫, 그래도 남기는 높이(0.5m)]. */
const thinned = [[1600, 1, 0], [3200, 1 / 2, 48], [5500, 1 / 5, 48], [8500, 1 / 12, 90], [Infinity, 1 / 24, 150]], ranks = thinned.length;
/** 상자의 셋째 수. 높이 13비트와 땅의 높이 14비트를 10cm 단위로 담고 표시 두 개를 둔다. */
export const heightBits = 13, footBits = 14, footLow = 200;
/** `modelled` 는 조각이 제 모형으로 그리는 건물이라 조각이 선 동안 숨기고, `fallen` 은 무너진 건물이라 늘 숨긴다. */
export const modelled = 1 << heightBits + footBits, fallen = modelled * 2;
/** 상자의 밑은 땅보다 이만큼 깊다(m). 비탈에 선 넓은 건물의 밑이 드러나지 않는다. */
export const footDeep = 6;

// 광주시의 상자에는 건물의 색이 없다. 위에서 본 벽과 지붕의 색을 차례로 돌려 쓴다. 지붕의 마지막은 경사 지붕이다.
const plainWalls = ['#d9d6cf', '#cfc9bd', '#e4e2dc', '#bfc3c4', '#d3c7b4'], plainRoofs = ['#c6c4bd', '#c6c4bd', '#b9b8b2', '#7fa38b', '#7b98ab', '#8b6d5c'], plainShare = .38;
export const plainTone = (i, pitched) => i % 5 * toneCount + (pitched ? 5 : i * 7 % 5);

/** 상자의 색 번호가 고르는 색(선형)과 건물마다 다른 밝기. 벽의 색은 창까지 섞은 평균이고 넷째 값은 창의 몫이다. */
export function boxTones({ walls, roofs }) {
  const fill = (list, Type) => Array.from({ length: toneCount }, (_, i) => new Type(...list[i] ?? []));
  if (walls) return { farWalls: { value: fill(walls, THREE.Vector4) }, farRoofs: { value: fill(roofs, THREE.Vector3) }, farShade: { value: new THREE.Vector2(.86, .20) } };
  const linear = (hex, by) => new THREE.Color(hex).toArray().map(value => value * by), dark = wallLook.window * plainShare;
  return { farWalls: { value: fill(plainWalls.map(hex => [...linear(hex, 1).map((value, i) => value * (1 - dark) + wallLook.pane[i] * dark), plainShare]), THREE.Vector4) },
    farRoofs: { value: fill(plainRoofs.map(hex => linear(hex, .85)), THREE.Vector3) }, farShade: { value: new THREE.Vector2(.74, .16) } };
}

/** 상자를 올리는 거리. 다시 고르기 전에 가는 거리에 20m를 더한 만큼 그리는 끝보다 멀리 올린다. 그리는 끝은 매 프레임 조금씩 바뀌므로 50m 단위로 올린다. */
export const boxPick = outer => outer >= 1e9 ? outer : Math.ceil((outer + groundStep + 20) / 50) * 50;

/** 상자 하나의 차례. 앞 차례일수록 멀리서도 남는다. */
function rankOf(i, height) {
  const at = i * .6180339887 % 1;
  for (let rank = ranks - 1; rank > 0; rank--) if (at < thinned[rank][1] || height >= thinned[rank][2]) return ranks - 1 - rank;
  return ranks - 1;
}

/** 도시의 상자를 칸과 차례대로 한 배열에 잇는다. 상자마다 32비트 수 셋이다: 자리(x, z 16비트씩), 크기와 방향과 색(8비트씩), 높이와 땅의 높이와 표시.
 * `starts` 는 칸마다 차례 다섯이 시작하는 곳, `lows` 와 `highs` 는 칸에 선 상자의 가장 낮은 밑과 높은 꼭대기다. `skips(x, z)` 가 참이면 뺀다. */
function packed(boxes, { across, step, x: boxX, z: boxZ }, land, skips) {
  const { count } = boxes, slots = new Int32Array(count).fill(-1), starts = new Uint32Array(across * across * ranks + 1), lows = new Float32Array(across * across).fill(Infinity), highs = new Float32Array(across * across).fill(-Infinity);
  for (let i = 0; i < count; i++) {
    const x = boxes.x[i] * step, z = boxes.z[i] * step;
    if (skips(boxX + x, boxZ + z)) continue;
    slots[i] = (Math.min(across - 1, Math.floor(z / boxCell)) * across + Math.min(across - 1, Math.floor(x / boxCell))) * ranks + rankOf(i, boxes.height[i]);
    starts[slots[i] + 1]++;
  }
  for (let slot = 1; slot < starts.length; slot++) starts[slot] += starts[slot - 1];
  const list = new Uint32Array(starts.at(-1) * 3), next = starts.slice(), most = (1 << heightBits) - 1, deepest = (1 << footBits) - 1;
  for (let i = 0; i < count; i++) if (slots[i] >= 0) {
    const cell = Math.floor(slots[i] / ranks), at = next[slots[i]]++ * 3, height = boxes.tall.get(i) ?? boxes.height[i] / 2, foot = land(boxX + boxes.x[i] * step, boxZ + boxes.z[i] * step);
    list[at] = boxes.x[i] | boxes.z[i] << 16;
    list[at + 1] = boxes.width[i] | boxes.depth[i] << 8 | boxes.turn[i] << 16 | boxes.tone[i] << 24;
    list[at + 2] = Math.min(most, Math.round(height * 10)) | Math.min(deepest, Math.max(0, Math.round((foot + footLow) * 10))) << heightBits;
    lows[cell] = Math.min(lows[cell], foot - footDeep); highs[cell] = Math.max(highs[cell], foot + height);
  }
  return { list, starts, lows, highs };
}

/** 도형의 뒷줄에서 시작하는 인스턴스를 보낸다. WebGL2 에는 시작 번호를 주는 명령이 없어 속성의 자리를 옮긴다. `runs` 는 지금 보내는 묶음이다. */
const hung = new WeakSet(), bound = new WeakMap(), runs = { on: false, count: 0, starts: new Uint32Array(64), sizes: new Uint32Array(64), attribute: undefined, material: undefined };
function hang(renderer) {
  const gl = renderer.getContext();
  if (hung.has(gl)) return;
  hung.add(gl);
  const draw = gl.drawElementsInstanced;
  gl.drawElementsInstanced = function(mode, count, type, offset, instances) {
    if (!runs.on) return draw.call(gl, mode, count, type, offset, instances);
    const { attribute } = runs, { location } = renderer.properties.get(runs.material).currentProgram.getAttributes().farBox;
    let buffer = bound.get(attribute);
    if (!buffer) bound.set(attribute, buffer = gl.getVertexAttrib(location, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING));
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < runs.count; i++) {
      gl.vertexAttribIPointer(location, 3, gl.UNSIGNED_INT, 12, runs.starts[i] * 12);
      draw.call(gl, mode, count, type, offset, runs.sizes[i]);
    }
    gl.vertexAttribIPointer(location, 3, gl.UNSIGNED_INT, 12, 0);
    renderer.info.render.calls += runs.count - 1;
  };
}
function addRun(from, size) {
  const last = runs.count - 1;
  if (last >= 0 && runs.starts[last] + runs.sizes[last] === from) { runs.sizes[last] += size; return; }
  if (runs.count === runs.starts.length) for (const key of ['starts', 'sizes']) { const wide = new Uint32Array(runs.count * 2); wide.set(runs[key]); runs[key] = wide; }
  runs.starts[runs.count] = from; runs.sizes[runs.count++] = size;
}

/** 칸을 보내는 길: 통째로, 원이나 서지 않은 조각에 걸쳐 화소마다 갈라서, 보내지 않음. */
const whole = 0, split = 1, none = 2;

/** `land(x, z)` 는 그 자리의 땅 높이, `models` 는 따로 세운 먼 명소의 자리, `veil` 은 하늘에서 보는 탐색의 안개가 다 덮는 거리(m)다. `paint` 와 `edgePaint` 는 통째로 그리는 칸과 화소마다 가르는 칸의 재질이다. */
export function farBoxes(meta, boxes, [east0, north0], models, { veil, land, paint, edgePaint, uniforms }) {
  // A box for each building past the tiles: top and four sides.
  const shape = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), geometry = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal']) geometry.setAttribute(name, shape.attributes[name]);
  geometry.setIndex([0, 1, 2, 4, 5].flatMap(group => [...shape.index.array.slice(group * 6, group * 6 + 6)]));
  shape.dispose();
  const { west: boxWest = meta.west, north: boxNorth = meta.north, span: boxSpan = meta.span } = meta.boxes;
  const step = boxSpan / 65535, boxX = boxWest - east0, boxZ = north0 - boxNorth, across = Math.ceil(boxSpan / boxCell);
  uniforms.farBoxAt.value.set(boxX, boxZ, step);
  const { list, starts, lows, highs } = packed(boxes, { across, step, x: boxX, z: boxZ }, land, (x, z) => Boolean(models?.some(([, mx, mz, radius]) => (x - mx) ** 2 + (z - mz) ** 2 < radius * radius)));

  // 올린 칸마다: 도시에서의 번호, 올린 자리와 상자 수, 이번 장에 보내는 길.
  let room = 0, most = 0, cells, froms, sizes, ways, seen, picked = 0, total = 0, marked = false, boxCells, terrainCells;
  function widen(need) { if (need <= most) return; most = Math.max(256, need * 2); cells = new Uint32Array(most); froms = new Uint32Array(most); sizes = new Uint32Array(most); ways = new Uint8Array(most); seen = new Uint32Array(most); }
  function grow(need) {
    if (need <= room) return;
    // three.js 는 버퍼의 크기를 바꾸지 못한다. 옛 버퍼를 놓고 새로 만든다.
    if (room) geometry.dispose();
    room = Math.max(8192, 2 ** Math.ceil(Math.log2(need)));
    geometry.setAttribute('farBox', new THREE.InstancedBufferAttribute(new Uint32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage));
  }
  widen(256); grow(1);
  geometry.instanceCount = 0;

  const last = { x: Infinity, z: Infinity, ex: Infinity, ez: Infinity, reach: 0, aerial: false }, bearing = new THREE.Vector3(), along = new THREE.Vector3();
  const view = new THREE.Frustum(), matrix = new THREE.Matrix4(), square = new THREE.Box3();
  const bounds = metres => Math.max(0, Math.min(across - 1, Math.floor(metres / boxCell)));
  const awayFrom = (x, z, west, north) => Math.hypot(Math.max(west - x, 0, x - west - boxCell), Math.max(north - z, 0, z - north - boxCell));
  /** 하늘에서 보는 칸을 다시 고르기 전에 움직일 수 있는 만큼 넓게 본다. */
  const pad = 1200;
  function pick(camera, target, reach, aerial) {
    const eye = aerial ? camera.position : target, veiled = veil + skyStep + 100;
    if (aerial) { reach = Math.min(reach, veiled + Math.hypot(eye.x - target.x, eye.z - target.z)); view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    const c0 = bounds(eye.x - boxX - reach), c1 = bounds(eye.x - boxX + reach), r0 = bounds(eye.z - boxZ - reach), r1 = bounds(eye.z - boxZ + reach);
    picked = total = 0;
    for (let row = r0; row <= r1; row++) for (let column = c0; column <= c1; column++) {
      const cell = row * across + column, first = starts[cell * ranks], west = boxX + column * boxCell, north = boxZ + row * boxCell;
      if (starts[(cell + 1) * ranks] === first || awayFrom(eye.x, eye.z, west, north) >= reach) continue;
      let kept = ranks;
      if (aerial) {
        if (awayFrom(target.x, target.z, west, north) >= veiled) continue;
        square.min.set(west - pad, lows[cell], north - pad); square.max.set(west + boxCell + pad, highs[cell], north + boxCell + pad);
        if (!view.intersectsBox(square)) continue;
        const x = west + boxCell / 2, z = north + boxCell / 2, distance = Math.min(Math.hypot(x - eye.x, z - eye.z), Math.hypot(x - target.x, z - target.z));
        kept = ranks - thinned.findIndex(([end]) => distance < end);
      }
      const size = starts[cell * ranks + kept] - first;
      if (!size) continue;
      widen(picked + 1);
      cells[picked] = cell; froms[picked] = total; sizes[picked++] = size; total += size;
    }
    grow(total);
    send();
  }
  function send() {
    const { farBox } = geometry.attributes, { array } = farBox;
    for (let i = 0; i < picked; i++) for (let from = starts[cells[i] * ranks] * 3, to = froms[i] * 3, end = to + sizes[i] * 3; to < end;) array[to++] = list[from++];
    farBox.clearUpdateRanges();
    if (total) farBox.addUpdateRange(0, total * 3);
    farBox.needsUpdate = true;
    marked = false;
  }
  /** 칸마다 이번 장에 보내는 길을 정한다. `builtAt(x, z)` 는 그 자리의 조각이 서 있는지다. */
  function route({ inner, outer, cells: mask, corner, size, ring }, target) {
    const built = (x, z) => { const column = Math.floor((x - corner[0]) / size), row = Math.floor((z - corner[1]) / size); return column >= 0 && column < 5 && row >= 0 && row < 5 ? mask >> row * 5 + column & 1 : 0; };
    for (let i = 0; i < picked; i++) {
      const west = boxX + cells[i] % across * boxCell, north = boxZ + Math.floor(cells[i] / across) * boxCell, east = west + boxCell, south = north + boxCell;
      ways[i] = whole;
      if (awayFrom(target.x, target.z, west, north) > outer) { ways[i] = none; continue; }
      const side = ring ? ringSide(west, north, east, south) : Math.hypot(Math.max(target.x - west, east - target.x), Math.max(target.z - north, south - target.z)) < inner ? 0 : 2;
      if (side === 2) continue;
      // 칸의 끝은 이웃 조각과 닿으므로 조금 안쪽의 네 귀퉁이로 본다.
      const stands = built(west + 1, north + 1) + built(east - 1, north + 1) + built(west + 1, south - 1) + built(east - 1, south - 1);
      if (stands === 4 && side === 0) ways[i] = none;
      else if (stands && ring) ways[i] = split;
    }
  }

  const meshes = [whole, split].map(way => {
    const mesh = new THREE.Mesh(geometry, way === split ? edgePaint : paint);
    mesh.name = way === split ? 'Far buildings edge' : 'Far buildings';
    let many = 0;
    mesh.intersectsFrustum = frustum => {
      many = 0;
      for (let i = 0; i < picked; i++) if (ways[i] === way) {
        const west = boxX + cells[i] % across * boxCell, north = boxZ + Math.floor(cells[i] / across) * boxCell;
        square.min.set(west - 30, lows[cells[i]], north - 30); square.max.set(west + boxCell + 30, highs[cells[i]], north + boxCell + 30);
        if (frustum.intersectsBox(square)) many++, seen[i] |= 1 << way; else seen[i] &= ~(1 << way);
      }
      return many > 0;
    };
    mesh.onBeforeRender = (renderer, scene, camera) => {
      if (camera.userData.flightPreparation) return;
      if (boxCells !== terrainCells) uniforms.farCells.value = boxCells;
      runs.count = 0;
      let sent = 0;
      if (many) for (let i = 0; i < picked; i++) if (ways[i] === way && seen[i] >> way & 1) {
        const cell = cells[i], west = boxX + cell % across * boxCell, north = boxZ + Math.floor(cell / across) * boxCell;
        if (coveredByBuildings(camera, west - 30, lows[cell], north - 30, west + boxCell + 30, highs[cell], north + boxCell + 30)) continue;
        addRun(froms[i], sizes[i]); sent += sizes[i];
      }
      hang(renderer);
      geometry.instanceCount = sent;
      runs.attribute = geometry.attributes.farBox; runs.material = mesh.material; runs.on = true;
    };
    mesh.onAfterRender = () => {
      runs.on = false;
      if (boxCells !== terrainCells) uniforms.farCells.value = terrainCells;
    };
    return mesh;
  });

  /** 시험과 측정이 읽는다: 올린 상자의 자리와 높이(m), 이번 장에 보내는 길('whole', 'split', 'none'), 숨기는 표시. */
  geometry.userData.standing = () => {
    const { array } = geometry.attributes.farBox, out = [];
    for (let i = 0; i < picked; i++) for (let at = froms[i] * 3, end = at + sizes[i] * 3; at < end; at += 3) out.push({ x: boxX + (array[at] & 65535) * step, z: boxZ + (array[at] >>> 16) * step,
      height: (array[at + 2] & (1 << heightBits) - 1) / 10, tone: array[at + 1] >>> 24, way: ['whole', 'split', 'none'][ways[i]], hidden: array[at + 2] >>> heightBits + footBits });
    return out;
  };

  return {
    geometry, meshes,
    /** 겨눈 곳이나 눈이 정한 거리를 넘게 움직였거나 조건이 바뀌었으면 칸을 다시 올리고, 칸마다 보내는 길을 정한다. 상자를 하나씩 보지 않고 칸째 옮겨 적으므로 한 프레임에 끝난다. */
    follow(camera, target, given) {
      const { outer, aerial } = given, reach = boxPick(outer);
      boxCells = given.cells; terrainCells = given.terrainCells ?? given.cells;
      if (aerial) camera.getWorldDirection(bearing);
      const moved = aerial ? Math.hypot(camera.position.x - last.ex, camera.position.z - last.ez) > skyStep || bearing.dot(along) < .9988 : false;
      if (moved || reach !== last.reach || aerial !== last.aerial || Math.hypot(target.x - last.x, target.z - last.z) > (outer >= 1e9 ? skyStep : groundStep)) {
        Object.assign(last, { x: target.x, z: target.z, ex: camera.position.x, ez: camera.position.z, reach, aerial });
        along.copy(bearing);
        pick(camera, target, reach, aerial);
      } else if (marked) send();
      route(given, target);
    },
    /** (x, z)에 가운데를 둔 상자에 표시를 단다. `within` 미터 안에서 가장 가까운 것이다. */
    mark(x, z, flag, within = 1.5) {
      let best = -1, least = within * within;
      for (let row = bounds(z - boxZ - within); row <= bounds(z - boxZ + within); row++) for (let column = bounds(x - boxX - within); column <= bounds(x - boxX + within); column++) {
        const cell = row * across + column;
        for (let i = starts[cell * ranks]; i < starts[(cell + 1) * ranks]; i++) {
          const away = (boxX + (list[i * 3] & 65535) * step - x) ** 2 + (boxZ + (list[i * 3] >>> 16) * step - z) ** 2;
          if (away < least) { least = away; best = i; }
        }
      }
      if (best >= 0) { list[best * 3 + 2] |= flag; marked = true; }
      return best >= 0;
    },
    /** 네모 안의 표시를 모두 지운다. */
    clear(west, north, east, south) {
      for (let row = bounds(north - boxZ); row <= bounds(south - boxZ - 1); row++) for (let column = bounds(west - boxX); column <= bounds(east - boxX - 1); column++) {
        const cell = row * across + column;
        for (let i = starts[cell * ranks]; i < starts[(cell + 1) * ranks]; i++) {
          const x = boxX + (list[i * 3] & 65535) * step, z = boxZ + (list[i * 3] >>> 16) * step;
          if (list[i * 3 + 2] >= modelled && x >= west && x < east && z >= north && z < south) { list[i * 3 + 2] &= modelled - 1; marked = true; }
        }
      }
    },
  };
}

/** 조각이 따로 그리거나 무너진 건물의 상자를 숨긴다. 조각이 따로 그려도 원 밖에서는 상자가 맡는 한옥과 온실(`handed`)은 숨기지 않는다. 숨길 건물이 바뀐 조각만 다시 본다. `size` 는 조각 한 변의 길이다. */
export function boxMarks(boxes, size) {
  const middles = new WeakMap(), done = new WeakMap(), sunk = new Map();
  const wipe = ([x, z]) => boxes.clear(x - size / 2, z - size / 2, x + size / 2, z + size / 2);
  return (tiles, down) => {
    for (const { id, offset, data, replaced, handed, deferredBuildings } of tiles.values()) {
      const gone = down?.get(id), ready = !deferredBuildings;
      const key = replaced && data && (ready || gone?.size) ? replaced.size * 65536 + (gone?.size ?? 0) * 2 + Number(ready) : undefined;
      if (key === undefined || done.get(replaced) === key) continue;
      done.set(replaced, key);
      wipe(offset);
      if (gone?.size) sunk.set(id, offset); else sunk.delete(id);
      for (const item of data.structures.buildings) if (replaced.has(item.id) && (gone?.has(item.id) || ready && !handed?.has(item.id))) {
        let middle = middles.get(item);
        if (middle === undefined) middles.set(item, middle = boxOf(item.ring) ?? null);
        if (middle) boxes.mark(offset[0] + middle.x, offset[1] + middle.z, gone?.has(item.id) ? fallen : modelled);
      }
    }
    // 조각이 내려간 뒤에 전투를 처음으로 되돌리면 무너진 건물의 상자가 다시 선다.
    for (const [id, offset] of sunk) if (!down?.get(id)?.size && !tiles.get(id)?.replaced) { wipe(offset); sunk.delete(id); }
  };
}
