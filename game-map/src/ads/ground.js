// 정본: [지상 광고판](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 서울 지도의 지상 광고판과 전광판: 자리 파일(public/ads/seoul-ground-sites.json)을 읽어 조각 메쉬로 세우고, 소재는 catalog.js에서 받는다.
// 지도 조각이 들어선 타일에서만 보이고, 밤(가로등이 켜질 때)에는 전광판과 쉘터 광고가 빛난다. 노출은 하늘 광고와 같은 판정·같은 기준으로 센다.
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundSlot, testCreative } from './catalog.js';
import { exposureGate, limits } from './exposure.js';
import { maxPanels } from './id-pass.js';
import { boardPieces, pieceColor } from './ground-parts.js';
import { loadTexture } from './texture.js';

// 빛: 낮에도 전광판은 스스로 빛나고, 밤에는 더 밝다. 인쇄 광고판·광고탑은 밤에 조명을 받고, 쉘터 광고 상자는 뒤에서 비춘다.
export const glow = { screen: [.55, 1.5], pole: [.55, 1.5], board: [0, .55], column: [0, .6], shelter: [.12, .9] };
// 타일 중심이 카메라에서 이 거리 안이고 지도 조각이 들어섰으면 그 타일의 광고판을 그린다.
const drawReach = 1400, visibilityMs = 400;

/** 화면 몫 1.5%를 채울 수 있는 가장 먼 거리(정면). 세로 시야각과 화면 비율로 화면 면적을 잰다. */
export function farthestCounted([w, h], camera, screen = limits.screen) {
  const tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return Math.sqrt(w * h / (tall * tall * camera.aspect * screen));
}

function gridTexture() {
  // 8×8 칸에 한 줄씩 어두운 틈: 가까이서는 LED 픽셀 격자로 보이고 멀리서는 밉맵이 고르게 눅인다.
  const size = 8, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (x === 0 || y === 0) data.set([4, 6, 8, 150], (y * size + x) * 4);
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** 지도 로딩 중에 자리·소재·셰이더를 준비한다. `world`: 이어진 지도(frame과 subjectsAt). */
export async function prepareGroundAds({ renderer, scene, base, world, provider = 'metamoa', signal, id, log }) {
  const response = await fetchAgain(base + 'ads/seoul-ground-sites.json', { signal });
  if (!response.ok) throw new Error('지상 광고판 자리를 받지 못했습니다');
  const file = await response.json();
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const slots = [...new Set(file.sites.map(site => groundSlot[site.kind]))];
  const sample = Object.fromEntries(slots.map(slot => [slot, testCreative(base, slot, provider)]));
  const maps = Object.fromEntries(await Promise.all(slots.map(async slot => [slot, await loadTexture(sample[slot].src, { mipmaps: true, anisotropy })])));
  const grid = gridTexture();
  const panelMaterials = Object.fromEntries(slots.map(slot => [slot, new THREE.MeshStandardMaterial({
    name: 'Ground ad panel ' + slot, map: maps[slot], emissive: '#ffffff', emissiveMap: maps[slot], emissiveIntensity: glow[slot][0], roughness: slot === 'screen' ? .35 : .6 })]));
  const gridMaterial = new THREE.MeshBasicMaterial({ name: 'Ground ad LED grid', map: grid, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const bodyMaterial = new THREE.MeshStandardMaterial({ name: 'Ground ad bodies', vertexColors: true, roughness: .55, metalness: .35 });

  // 자리마다 판의 world 행렬·소재(토큰)·판정 고리. 조각은 타일마다 재질별로 하나의 메쉬로 합친다.
  const group = new THREE.Group();
  group.name = 'Ground ads';
  scene.add(group);
  const tiles = new Map(), boards = [], color = new THREE.Color(), shape = new Map();
  for (const site of file.sites) {
    const [mx, mz] = world.frame.middle(site.tile), slot = groundSlot[site.kind];
    const matrix = new THREE.Matrix4().fromArray(site.matrix).premultiply(new THREE.Matrix4().makeTranslation(mx, 0, mz));
    let tile = tiles.get(site.tile);
    if (!tile) tiles.set(site.tile, tile = { id: site.tile, middle: [mx, mz], parts: { body: [], grid: [], ...Object.fromEntries(slots.map(s => [s, []])) }, group: new THREE.Group(), shown: false });
    const key = site.kind + site.size.join('x');
    if (!shape.has(key)) shape.set(key, boardPieces(site.kind, site.size));
    for (const { piece, geometry } of shape.get(key)) {
      const placed = geometry.clone().applyMatrix4(matrix);
      if (piece === 'panel') tile.parts[slot].push(placed);
      else if (piece === 'grid') tile.parts.grid.push(placed);
      else {
        color.set(pieceColor[piece]).convertSRGBToLinear();
        placed.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: placed.attributes.position.count }, () => [color.r, color.g, color.b]).flat(), 3));
        tile.parts.body.push(placed);
      }
    }
    const creative = testCreative(base, slot, provider, site.size);
    boards.push({ site, tile, slot, creative, matrix, size: site.size, centre: new THREE.Vector3().setFromMatrixPosition(matrix), normal: new THREE.Vector3(0, 0, 1).transformDirection(matrix),
      gate: exposureGate(creative, entry => log.record({ ...entry, kind: site.kind, site: site.id, source: site.source })) });
  }
  for (const geometries of shape.values()) for (const { geometry } of geometries) geometry.dispose();
  for (const tile of tiles.values()) {
    const add = (geometries, material, name, cast) => {
      if (!geometries.length) return;
      const mesh = new THREE.Mesh(mergeGeometries(geometries.map(g => { const copy = g.index ? g.toNonIndexed() : g; for (const name of Object.keys(copy.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) copy.deleteAttribute(name); return copy; })), material);
      geometries.forEach(g => g.dispose());
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      tile.group.add(mesh);
    };
    add(tile.parts.body, bodyMaterial, 'Ground ad bodies', true);
    for (const slot of slots) add(tile.parts[slot], panelMaterials[slot], 'Ground ad panel ' + slot, false);
    add(tile.parts.grid, gridMaterial, 'Ground ad LED grid', false);
    delete tile.parts;
    tile.group.name = 'Ground ads ' + tile.id;
    tile.group.visible = false;
    group.add(tile.group);
  }
  // 셰이더를 미리 컴파일한다(첫 타일이 들어설 때 멈추지 않도록).
  {
    const warm = new THREE.Scene(), camera = new THREE.PerspectiveCamera(57, 1, .8, 9500);
    for (const tile of tiles.values()) { const copy = tile.group.clone(); copy.visible = true; warm.add(copy); }
    await (renderer.compileAsync ? renderer.compileAsync(warm, camera) : renderer.compile(warm, camera));
  }

  // 타일이 들어섰는가: 이어진 지도는 들어선 타일에서만 그 타일의 자리(offset)를 돌려준다.
  const ready = tile => { const { offset } = world.subjectsAt(...tile.middle); return offset[0] === tile.middle[0] && offset[1] === tile.middle[1]; };
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), toCamera = new THREE.Vector3(), sphere = new THREE.Sphere();
  const pageActive = () => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());
  let lastVisibility = 0, lastMeasure = 0, measuring = false, watched = [];

  /** 판정 후보: 그려진 타일, 시야 안, 판 앞쪽, 화면 몫 1.5%를 채울 수 있는 거리. 화면에 크게 보일 판부터 12장. */
  function candidates(camera) {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    const found = [];
    for (const board of boards) {
      if (!board.tile.shown || board.gate.done) continue;
      const distance = toCamera.copy(camera.position).sub(board.centre).length();
      if (distance > farthestCounted(board.size, camera) * 1.1) continue;
      const facing = toCamera.normalize().dot(board.normal);
      if (facing <= Math.cos(THREE.MathUtils.degToRad(limits.angle + 10))) continue;
      sphere.set(board.centre, Math.hypot(...board.size) / 2);
      if (!frustum.intersectsSphere(sphere)) continue;
      found.push({ board, weight: board.size[0] * board.size[1] * facing / (distance * distance) });
    }
    return found.sort((a, b) => b.weight - a.weight).slice(0, maxPanels).map(item => item.board);
  }

  return {
    sites: boards.length, log: log.entries,
    get busy() { return measuring; },
    get shown() { return [...tiles.values()].filter(tile => tile.shown).map(tile => tile.id); },
    get watched() { return watched.map(board => ({ site: board.site.id, kind: board.site.kind, token: board.creative.token, best: board.gate.best, done: board.gate.done })); },
    /** 판 하나의 world 행렬·크기(시험 도구가 카메라를 판 앞에 세울 때 쓴다). */
    board(siteId) { const board = boards.find(item => item.site.id === siteId); return board && { matrix: board.matrix.toArray(), size: board.size, centre: board.centre.toArray(), normal: board.normal.toArray() }; },
    /** 그리기 전: 0.4초마다 타일마다 보일지 정한다. */
    update(now, camera) {
      if (now - lastVisibility < visibilityMs) return;
      lastVisibility = now;
      for (const tile of tiles.values()) {
        tile.shown = Math.hypot(tile.middle[0] - camera.position.x, tile.middle[1] - camera.position.z) < drawReach && ready(tile);
        tile.group.visible = tile.shown;
      }
    },
    /** 그린 뒤: 200ms마다 후보 판을 지도 깊이와 견줘 노출을 센다. 후보에서 빠진 판은 연속 시간을 처음부터 다시 센다. */
    measure(now, camera, depthTexture) {
      if (measuring || now - lastMeasure < limits.pollMs || !depthTexture || !camera.isPerspectiveCamera) return;
      lastMeasure = now;
      const next = candidates(camera), visible = pageActive();
      for (const board of watched) if (!next.includes(board)) board.gate.update(now, { screenShare: 0, creativeShare: 0, angleDegrees: 90 }, visible);
      watched = next;
      if (!next.length) return;
      measuring = true;
      id.measure(next.map(board => ({ matrix: board.matrix, size: board.size })), camera, depthTexture).then(results => {
        measuring = false;
        const at = performance.now(), active = pageActive();
        results.forEach((result, index) => next[index].gate.update(at, result, active));
      }, error => { measuring = false; console.error(error); });
    },
    /** 가로등이 켜지는 만큼(0~1) 전광판과 조명 광고를 밝힌다. */
    light(level) {
      for (const slot of slots) panelMaterials[slot].emissiveIntensity = glow[slot][0] + (glow[slot][1] - glow[slot][0]) * level;
    },
    dispose() {
      scene.remove(group);
      group.traverse(object => object.geometry?.dispose());
      for (const material of [...Object.values(panelMaterials), gridMaterial, bodyMaterial]) material.dispose();
      for (const map of Object.values(maps)) map.dispose();
      grid.dispose();
    },
  };
}
