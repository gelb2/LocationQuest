// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, OrthographicCamera, Scene, Sphere } from 'three';
import { onPage } from '../gpu-arrays.js';
import { standBefore } from '../shared/warm-view.js';
import { touch } from './picture-size.js';

/** Retain the landing site and the nearby view. Reuse a hidden, distant slot first. */
export function flightSpare(tiles, target, landing, preparing, pinned) {
  let spare, best = -Infinity;
  for (const tile of tiles) {
    if (tile.id === landing || tile.id === preparing || pinned(tile)) continue;
    const distance = Math.hypot(tile.offset[0] - target.x, tile.offset[1] - target.z);
    // A newly requested tile can be outside this frame. Prefer one that already had its turn.
    const score = distance + (tile.state === 'failed' ? 1e6 : tile.flightWarmed && !tile.group.visible ? 1e5 : 0);
    if (score > best) { best = score; spare = tile; }
  }
  return spare;
}

// 마지막 하강은 현재 시점부터 착지점까지 직선으로 움직인다. 두 끝의 가시 범위를
// 감싼 직사각형 밖에 있으면 도중에 다시 보일 일이 없다.
export function canRetireFlight(tile, start, end, extent) {
  if (tile.state !== 'built' || !tile.flightWarmed || tile.group.visible || tile.arriving || tile.warming) return false;
  const [x, z] = tile.offset;
  return x < Math.min(start.x, end.x) - extent || x > Math.max(start.x, end.x) + extent ||
    z < Math.min(start.z, end.z) - extent || z > Math.max(start.z, end.z) + extent;
}

/** 미리 받던 조각의 파일을 버린다. 받는 중이면 끊고, 이미 받은 압축본은 버퍼 풀로 돌려준다. */
export function dropEarly(loads, id, { settings, recycle }) {
  const first = loads.get(id);
  if (!first) return;
  loads.delete(id);
  first.controller.abort();
  for (const packed of first.packedLayers.values()) recycle(packed);
  first.packedLayers.clear();
  settings.release(id);
}

/** 앞길에서 빠진 조각의 파일을 버린다. `route` 에 있는 것은 전투가 짓거나 길에서 빠질 때까지 목록에 둔다. */
export function trimLaunch(waiting, loads, route, drop) {
  for (const id of waiting) {
    if (loads.has(id) && route.includes(id)) continue;
    drop(id);
    waiting.delete(id);
  }
}

const ownsSlot = tile => tile.slot.tile === tile && !tile.controller.signal.aborted && tile.state !== 'gone';

/** A short retry keeps its place in the fetch limit, including during the opening view.
 * After that, release the fetch capacity until the tile is both wanted and due again. */
export async function fetchTileInputs(tile, { layers, settings, first, wait }) {
  if (!ownsSlot(tile)) return;
  tile.state = 'fetching';
  let bytes;
  for (let again = false; ownsSlot(tile); again = true) {
    try {
      // `names` 는 이 조각을 받은 파일 이름이다. 고운 평면도가 같은 파일을 다시 읽는다.
      if (!bytes) ({ bytes, entry: tile.names } = await (!again && first ? first : layers(tile)));
      if (!ownsSlot(tile)) return;
      const entries = await settings.tileSettings(tile.id);
      if (ownsSlot(tile)) return { bytes, entries };
      return;
    } catch (error) {
      if (!ownsSlot(tile)) return;
      // A late sibling of a failed layer must not write into the new attempt's cache.
      if (!bytes && tile.packedLayers) tile.packedLayers = new Map();
      if (again) {
        tile.retryDelay = Math.min(8000, (tile.retryDelay ?? 250) * 2);
        tile.retryAt = performance.now() + tile.retryDelay;
        tile.state = 'failed';
        throw error;
      }
      await wait(tile.controller.signal);
    }
  }
}

/** 꼭 있어야 하는 조각도 다시 받는 동안은 기다린다. 약 8초 동안 다섯 번 못 받으면 포기한다. */
export const outOfReach = tile => tile?.state === 'failed' && !(tile.retryDelay < 8000);

/** 평면도가 없는 조각은 켤 수 없다. 작업 스레드와 페이지가 모두 그리지 못한 조각을 `again(id)` 으로 한 번 다시 짓는다.
 * 다시 지어도 못 그리면 거짓을 돌려주고, 그 자리는 먼 땅이 메운다. */
export function planRetry(again) {
  const tried = new Set();
  return {
    failed(tile) {
      if (!ownsSlot(tile) || tried.has(tile.id)) return false;
      tried.add(tile.id);
      again(tile.id);
      return true;
    },
    drawn(tile) { tried.delete(tile.id); },
  };
}

/** 보는 지점의 조각을 가운데로 한 5 × 5 칸을 세어 `view` 에 적는다. `stands(x, z)` 는 칸 가운데에 화면에 선 조각이 있는지 답한다. 도시 밖에는 조각이 없다.
 * `missing` 은 그리는 끝 `end` 안에 선 조각이 없는 칸이 있는지다. 받는 거리로 정하면 그보다 멀고 그리는 끝보다 가까운 자리가 빈다. */
export function farCells(view, target, size, end, stands) {
  const { corner } = view, half = size / 2;
  let cells = 0, missing = false;
  for (let row = 0; row < 5; row++) for (let column = 0; column < 5; column++) {
    const x = corner[0] + (column + .5) * size, z = corner[1] + (row + .5) * size;
    if (stands(x, z)) cells |= 1 << (row * 5 + column);
    else if (Math.hypot(Math.max(0, Math.abs(x - target.x) - half), Math.max(0, Math.abs(z - target.z) - half)) < end) missing = true;
  }
  view.cells = cells; view.missing = missing;
  return view;
}

/** 먼 땅과 상자, 한강, 먼 명소를 그릴지. 위에서 보거나 그리는 끝 안의 조각이 모자랄 때 그리고, 전투에서는 조각이 다 선 뒤 `since` 초를 더 둔다.
 * three.js 는 `visible` 이 거짓일 때만 건너뛰므로 늘 참이나 거짓으로 답한다. */
export function farShown({ far, above, missing, battle, since }) {
  return Boolean(far && (above || missing || battle && since < 1.25));
}

/** 받는 범위를 떠난 조각을 닫는다. `slowly` 인 조각은 앞 조각의 자원을 다 비운 뒤 하나씩 닫는다. 여러 조각을 한 프레임에 닫으면 화면이 멈춘다. */
export function leaveTiles(tiles, stays, slowly, retire, close) {
  for (const tile of [...tiles.values()]) {
    if (stays(tile)) continue;
    if (!slowly(tile)) close(tile);
    else if (!retire.busy) close(tile, true);
  }
}

/** New and retried tiles share one budget. A retry already owns a slot. `starts` 는 이번에 새로 요청할 조각의 최대 수다. */
export function streamRequests(tiles, wanted, limit, open, retry, now = performance.now(), starts = Infinity) {
  let flying = 0;
  for (const tile of tiles.values()) if (tile.state === 'fetching') flying++;
  for (const id of wanted) {
    if (flying >= limit || !starts) break;
    const tile = tiles.get(id);
    if (tile) {
      if (tile.state !== 'failed' || !(now >= tile.retryAt) || !ownsSlot(tile)) continue;
      retry(tile);
    } else if (!open(id)) continue;
    flying++;
    starts--;
  }
}

/**
 * 보는 지점에서 조각을 여는 거리와 닫는 거리(m).
 * 터치 기기는 탭이 쓸 수 있는 메모리가 작다. 전투와 땅에서 볼 때는 안개가 짙어지기 시작하는 440m까지만 열고 그 너머는 도시 전체의 먼 모습이 메운다.
 * 탐색에서 위에서 볼 때는 안개가 없어 먼 상자 건물이 그대로 보이므로 데스크톱과 같은 820m까지 연다.
 * 투입을 준비하는 동안(`staging`)에는 출발지의 조각이 칸을 먼저 쓰게 넓게 열지 않는다. 이미 연 조각은 칸이 모자랄 때 먼 것부터 내준다.
 */
export function tileReach(touch, { above = false, battle = false, staging = false } = {}) {
  if (!touch) return { open: 820, keep: 1500 };
  return { open: above && !battle && !staging ? 820 : 440, keep: battle ? 560 : 940 };
}

/** 이 거리 안에 서지 않은 조각이 있으면 먼 땅을 그린다. 탐색은 그리는 끝 `end` 까지 본다.
 * 전투 카메라는 아래를 보아 휴대폰이 받는 거리 너머가 거의 보이지 않으므로 받는 거리까지만 본다. */
export function gapEnd(end, touch, battle) {
  return touch && battle ? Math.min(end, tileReach(touch, { battle }).open) : end;
}

// Split at grid lines. A road can enter and leave a corner between two samples.
function crossings(cuts, from, to, origin, size) {
  const low = Math.min(from, to), high = Math.max(from, to);
  const first = Math.floor((low - origin) / size) + 1;
  for (let line = origin + first * size; line < high; line += size) {
    cuts.push((line - from) / (to - from));
  }
}

/** 전투가 앞길을 미리 요청하는 거리(칸). 첫 로딩도 같은 거리를 준비해야 투입할 때 새로 받지 않는다. */
export const battleAhead = 2.5;

/** The next squares along the actual road, including bends and long segments between vertices. */
export function routeTiles(frame, path, cursor, { following, stopReach = 0, distance = frame.size * 1.5 } = {}) {
  if (!path?.[cursor]) return [];
  let [x, z] = path[cursor], remaining = distance;
  const points = path.length + (following?.length ?? 0);
  let current = frame.at(x, z);
  const result = new Set([current]);
  const half = frame.size / 2, [mx, mz] = frame.middle?.(current) ?? [half, half];
  for (let i = cursor + 1; i < points && remaining > 0 && result.size < 4; i++) {
    const [u, v] = i < path.length ? path[i] : following[i - path.length];
    const dx = u - x, dz = v - z, length = Math.hypot(dx, dz);
    if (!length) continue;
    const run = Math.min(remaining, length);
    const endX = run === length ? u : x + dx * (run / length), endZ = run === length ? v : z + dz * (run / length);
    const next = frame.at(endX, endZ);
    if (current !== next) {
      const cuts = [0, 1];
      crossings(cuts, x, endX, mx - half, frame.size);
      crossings(cuts, z, endZ, mz - half, frame.size);
      cuts.sort((a, b) => a - b);
      for (let j = 1; j < cuts.length && result.size < 4; j++) {
        if (cuts[j] === cuts[j - 1]) continue;
        const t = (cuts[j - 1] + cuts[j]) / 2;
        result.add(frame.at(x + (endX - x) * t, z + (endZ - z) * t));
      }
      if (result.size < 4) result.add(next);
      current = next;
    }
    remaining -= run;
    x = u;
    z = v;
  }
  if (stopReach && remaining > 0 && result.size < 4) {
    // The next round is only picked after the scan. Prepare the visible blocks
    // at this stop without choosing a destination or revealing the new route.
    for (const { id } of frame.around(x, z, stopReach)) {
      result.add(id);
      if (result.size === 4) break;
    }
  }
  return [...result];
}

/** The operation screen has already routed all presets. Read just their starts
 * in the shared map's frame, including roads that clip the corner of a tile. */
export function openingRoads(frame, origin, routes, [dx, dz], distance) {
  const ids = new Set();
  for (const { paths } of routes) {
    const points = [[origin[0] + dx, origin[1] + dz]];
    let remaining = distance;
    legs: for (const leg of paths) {
      for (const [u, v] of leg) {
        const [x, z] = points.at(-1);
        const next = [u + dx, v + dz];
        points.push(next);
        remaining -= Math.hypot(next[0] - x, next[1] - z);
        if (remaining <= 0) break legs;
      }
    }
    for (const id of routeTiles(frame, points, 0, { distance })) ids.add(id);
  }
  return [...ids];
}

/** 시선이 움직이는 빠르기를 부드럽게 따라간다. 지도와 전투를 바꾸거나 출발지로 돌아갈 때처럼 `most` 보다 빠르게 건너뛴 거리는
 * 주행이 아니다. 그대로 재면 몇 km 앞의 조각을 열었다가 닫는다. */
export function travelSpeed(velocity, dx, dz, gap, most) {
  if (Math.hypot(dx, dz) > most * gap) { velocity.x = velocity.y = 0; return; }
  const share = Math.min(1, gap * 4);
  velocity.x += (dx / gap - velocity.x) * share;
  velocity.y += (dz / gap - velocity.y) * share;
}

/** Manual steering can take over with a navigation path still active. Keep that
 * path's order and include any other squares crossed within the load radius. */
export function manualAhead(frame, { x, z }, velocity, radius, route = []) {
  const speed = Math.hypot(velocity.x, velocity.y);
  if (!Number.isFinite(speed) || speed < Number.EPSILON) return route;
  const scale = radius / speed;
  const ahead = routeTiles(frame, [[x, z], [x + velocity.x * scale, z + velocity.y * scale]], 0);
  // The current tile already leads. Navigation reuses its list until the cursor changes.
  const extra = ahead.filter((id, i) => i && !route.includes(id));
  return extra.length ? route.concat(extra) : route;
}

/** The road can run along a boundary without ever crossing it. Include the
 * adjoining side of the street ahead of distant turns, reusing the squares
 * already requested for this view. The current tile has its own priority. */
export function roadQueue(here, route, nearby, reach) {
  let adjacent;
  for (const { id, away } of nearby) {
    if (away > reach) break;
    if (id === here) continue;
    (adjacent ??= []).push(id);
  }
  if (!adjacent) return route;
  for (const id of route) if (id !== here && !adjacent.includes(id)) adjacent.push(id);
  return adjacent;
}

// Lower values go first. Finish the shared map under the viewer and on the next road before distant work.
export function streamOrder(tile, klass, target, priority, current, route, label) {
  const distance = Math.hypot(tile.offset[0] - target.x, tile.offset[1] - target.z);
  let value = distance + klass * 4000;
  if (klass < 2) {
    if (tile.id === priority) value -= 24000;
    else if (tile.streamSurface && klass === 1 && label && !surfaceParts.has(label)) {
      // Finish the next road before starting a rail bed or a site beside this one.
      // Keep those ahead of detail and of background tiles.
      if (tile.id === current || route.includes(tile.id)) value -= 5200;
    } else if (tile.id === current) value -= 18000;
    else {
      const index = route.indexOf(tile.id);
      if (index >= 0) value -= 12000 - index * 1200;
    }
  }
  return value;
}

// The worker puts road paint in the shell group. The main-thread fallback draws it
// separately. Include the buildings omitted from the shells, bridges, viaducts and banks.
const surfaceParts = new Set(['far 0', 'far 1', 'far 2', 'far 5', 'far 6', 'far 7', 'far 8']);

/** Keep the original task labels and dependencies. The near rail pass still
 * follows the rail bed, but that bed no longer delays roads and bridges. */
export function farTasks(far, streamSurface) {
  const tasks = far.map((run, i) => ({ klass: 1, label: 'far ' + i, run }));
  if (streamSurface) tasks.sort((a, b) => Number(surfaceParts.has(b.label)) - Number(surfaceParts.has(a.label)));
  return tasks;
}

/** A finished task can produce an empty group. A nonempty group still has to join
 * the scene and may stay hidden while its shaders compile. Hold the parent until then. */
export function stageSurface(tile, group, label) {
  if (label === 'prepare') {
    tile.group.visible = false;
    tile.pendingSurface = new Map();
  } else if (tile.pendingSurface && surfaceParts.has(label)) {
    tile.pendingSurface.set(label, group);
  }
}

/** Called before the frame's far-ground mask is computed, even on frames without uploads. */
export function revealSurface(tile) {
  const parts = tile.pendingSurface;
  if (!parts || parts.size !== surfaceParts.size || !tile.planned || !tile.planUploaded || !ownsSlot(tile)) return false;
  if (!parts.get('far 0').children.length) return false;
  for (const group of parts.values()) {
    if (group.children.length && (group.parent !== tile.group || !group.visible)) return false;
  }
  tile.pendingSurface = undefined;
  tile.surfaceShown = true;
  tile.group.visible = true;
  return true;
}

// An overhead pass can hide a road that was already visible on the ground.
// Restore its surface on landing without treating it as ready for flight.
export function landTile(tile) {
  tile.group.visible = Boolean(tile.flightWarmed || tile.surfaceShown);
}

export function coversFar(tile) {
  if (!tile || !ownsSlot(tile)) return false;
  return tile.group.visible && (tile.state === 'built' && tile.flightWarmed === true || tile.surfaceShown === true);
}

/** Three defers vertex and index buffers until a mesh reaches a camera.
 * Send one triangle of each static mesh into a scratch target to upload the
 * real buffers. The shared map's camera, materials and visibility stay put. */
export function surfaceUploader(renderer, makeTarget) {
  const view = new Scene(), camera = new OrthographicCamera(-10, 10, 10, -10);
  const material = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
  const pool = [], seen = new Set();
  // 보이지 않는 재질은 그리지 않지만, three.js는 도형을 그릴 것으로 적어 두고 닫을 때 버퍼를 지운다.
  const hidden = new MeshBasicMaterial({ visible: false }), slip = new Mesh(undefined, hidden);
  let output;

  /** `sent` 는 좌표를 이미 올려 페이지에서 지운 조각이다. 남은 색인을 올린다. */
  function upload(group, sent = false, bin) {
    const previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const shadows = renderer.shadowMap.needsUpdate;
    try {
      group.traverse(object => {
        const g = object.geometry;
        if (!object.isMesh || object.isInstancedMesh || object.isBatchedMesh || object.isSkinnedMesh ||
            !g?.attributes.position || !sent && !onPage(g.attributes.position) || seen.has(g)) return;
        seen.add(g);
        const i = view.children.length;
        const mesh = pool[i] ??= new Mesh(g, material);
        mesh.geometry = g;
        standBefore(camera, mesh);
        mesh.userData.count = g.drawRange.count;
        view.add(mesh);
        g.setDrawRange(g.drawRange.start, Math.min(3, g.drawRange.count));
      });
      if (!seen.size && !bin) return;
      if (bin) { slip.geometry = bin; standBefore(camera, slip); view.add(slip); }
      output ??= makeTarget();
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(output);
      renderer.render(view, camera);
    } finally {
      view.remove(slip);
      slip.geometry = null;
      for (const mesh of view.children) {
        const g = mesh.geometry;
        g.setDrawRange(g.drawRange.start, mesh.userData.count);
        mesh.geometry = null;
      }
      view.clear();
      if (seen.size || bin) renderer.setRenderTarget(previous, face, level);
      renderer.shadowMap.needsUpdate = shadows;
      seen.clear();
    }
  }

  // 버퍼 하나만 붙여 그리면 그 버퍼만 올라간다. 정점 세 개짜리 이 도형 하나를 계속 돌려 쓴다.
  const carrier = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)), cart = new Group();
  carrier.boundingSphere = new Sphere(undefined, 0);
  cart.add(new Mesh(carrier, material));
  // three.js는 한 번이라도 그린 도형만 닫을 때 버퍼를 지운다. 올리기만 하고 그리지 않은 개체 묶음의 버퍼는 여기서 지운다.
  // `made` 는 여기서 만든 버퍼, `drawn` 은 three.js가 지울 버퍼, `users` 는 같은 버퍼를 쓰는 묶음의 수다.
  const made = new WeakSet(), drawn = new WeakSet(), users = new WeakMap(), calls = new Map();
  function note() { made.add(this); calls.get(this).call(this); }
  const carry = (attributes, bin) => {
    attributes.forEach((attribute, i) => {
      carrier.setAttribute('part' + i, attribute);
      calls.set(attribute, attribute.onUploadCallback);
      attribute.onUploadCallback = note;
    });
    try { upload(cart, false, bin); } finally {
      attributes.forEach((attribute, i) => {
        carrier.deleteAttribute('part' + i);
        attribute.onUploadCallback = calls.get(attribute);
      });
      calls.clear();
    }
  };

  let warmed = false;
  return {
    upload,
    /** `group` 의 버퍼를 `share` 바이트씩 묶어 올리는 일을 `add` 에 준다. 마지막 일은 색인을 올리고 `done` 을 부른다.
     * 다 올리기 전에 조각이 닫히면 `drop` 이 이미 올린 버퍼를 지운다. 다 올린 뒤에는 개체 묶음과 그 도형이 모두 닫힐 때 지운다. */
    each(group, share, add, done) {
      const seen = new Set(), held = new Set(), plain = new Set(), wanted = new Set(), bin = Object.assign(new BufferGeometry(), { boundingSphere: new Sphere(undefined, 0) });
      let batch = [], bytes = 0, indices = 0, open = 0, sent = false, listed = false;
      const letGo = () => {
        let i = 0;
        for (const attribute of held) {
          const others = users.get(attribute) - 1;
          users.set(attribute, others);
          if (others || !made.has(attribute) || drawn.has(attribute)) continue;
          made.delete(attribute);
          bin.setAttribute('part' + i++, attribute);
        }
        held.clear();
        if (listed) bin.dispose();
        for (const name in bin.attributes) bin.deleteAttribute(name);
      };
      const left = ({ target }) => {
        target.removeEventListener('dispose', left);
        if (!--open && sent) letGo();
      };
      const flush = () => {
        if (!batch.length) return;
        const attributes = batch;
        add({ bytes, drop: letGo, run: () => { listed = true; carry(attributes, bin); } });
        batch = [];
        bytes = 0;
      };
      group.traverse(object => {
        const { geometry } = object;
        if (!object.isMesh || object.isBatchedMesh || object.isSkinnedMesh || !geometry) return;
        if (!seen.has(geometry)) { seen.add(geometry); indices += onPage(geometry.index)?.byteLength ?? 0; }
        if (object.isInstancedMesh) for (const owner of geometry.userData.pooled ? [object] : [object, geometry]) {
          if (owner === geometry && wanted.has(geometry)) continue;
          wanted.add(owner);
          open++;
          owner.addEventListener('dispose', left);
        }
        else if (geometry.attributes.position) plain.add(geometry);
        for (const attribute of [...Object.values(geometry.attributes), object.instanceMatrix, object.instanceColor]) {
          if (!attribute || attribute.isInterleavedBufferAttribute || seen.has(attribute)) continue;
          seen.add(attribute);
          // 여러 조각이 돌려 쓰는 도형은 조각을 닫아도 남는다.
          if (!geometry.userData.pooled || attribute === object.instanceMatrix || attribute === object.instanceColor) { held.add(attribute); users.set(attribute, (users.get(attribute) ?? 0) + 1); }
          if (!onPage(attribute)) continue;
          const size = attribute.array.byteLength;
          if (batch.length === 12 || bytes && bytes + size > share) flush();
          batch.push(attribute);
          bytes += size;
        }
      });
      flush();
      add({ bytes: indices || 1, drop: letGo, run() {
        upload(group, true);
        // 여기서 그린 도형의 버퍼는 그 도형을 닫을 때 three.js가 지운다.
        for (const geometry of plain) for (const attribute of Object.values(geometry.attributes)) {
          drawn.add(attribute);
          if (held.delete(attribute)) users.set(attribute, users.get(attribute) - 1);
        }
        sent = true;
        if (!open) letGo();
        done();
      } });
    },
    /** 로딩 화면에서 한 번 부른다. 첫 도로를 올리는 프레임이 이 재질의 셰이더를 기다리지 않는다. */
    warm() {
      if (warmed) return;
      warmed = true;
      upload(cart);
    },
    dispose() { output?.dispose(); material.dispose(); hidden.dispose(); carrier.dispose(); },
  };
}

/** Keep each tile's textures before its geometry. The same tile order as preparation
 * keeps the next street from waiting behind the uploads of distant blocks. */
export function orderUploads(queue, target, priority, current, route) {
  if (queue.length < 2 || queue.every(item => item.tile === queue[0].tile)) return;
  const ranks = new Map();
  for (const { tile } of queue) {
    if (ranks.has(tile)) continue;
    const klass = coversFar(tile) || tile.flightWarmed ? 2 : 0;
    ranks.set(tile, ownsSlot(tile) ? streamOrder(tile, klass, target, priority, current, route) : -Infinity);
  }
  queue.sort((a, b) => ranks.get(a.tile) - ranks.get(b.tile));
}

/** When drawing takes most of a frame, reserve short, bounded slices for the next street.
 * A single generator step per slice can otherwise take half a minute to cross a dense block. */
export function roadDeadline(now, until, waiting, approaching) {
  if (!approaching || waiting < 2 || until > now) return until;
  return now + 1.25;
}
