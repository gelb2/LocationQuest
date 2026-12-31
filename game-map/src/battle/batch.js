// 파편·탄피·탄·충격파처럼 같은 모양이 되풀이되는 것을 (모양, 재질)마다 InstancedMesh 하나로 그린다.
// 로딩 때 묶음을 등록한다. 전투에서는 원래 물체의 행렬과 색만 GPU로 보낸다.
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { castManyLayer, unitLayer } from '../shared/unit-layers.js';
import { followSource, mirrorOf, readMirror } from '../world-real/material-mirror.js';
import { stages, view } from '../render/effect-view.js';
import { movingRows } from './moving-rows.js';
import { sendRows, swapRows, trackRows, writeRow } from './row-uploads.js';
import { isStaged, pieceStages, seePicture } from './piece-paint.js';
import { dropShade, face, shadeBox, standPieces } from './piece-stand.js';
import { worldBox } from './shadow-patch.js';

/** 투명도가 저마다 다른 물체(충격파, 폭격 표시)의 재질. 색과 불투명도를 인스턴스마다 읽는다. */
function toned(like) {
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: like.side, blending: like.blending, forceSinglePass: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 tone;\nvarying vec4 toneAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttoneAt = tone;');
    shader.fragmentShader = 'varying vec4 toneAt;\n' + shader.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = toneAt;');
  };
  material.customProgramCacheKey = () => 'battle-toned';
  return material;
}

// 낱개 메쉬와 인스턴스가 한 재질을 나눠 쓰면 three 가 번갈아 그릴 때마다 셰이더 설정을 다시 셈한다.
// 묶음은 원래 재질을 비추는 자기 재질로 그린다. 색과 그림은 그리기 직전에 원래 재질의 지금 값을 읽는다.
const grouped = new WeakMap(), sources = new WeakMap();
function groupedOf(material) {
  let own = grouped.get(material);
  if (own) return own;
  own = mirrorOf(material, { id: material.id,
    onBeforeCompile(shader, renderer) { material.onBeforeCompile(shader, renderer); if (isStaged(material)) pieceStages(material, shader); },
    customProgramCacheKey: () => material.customProgramCacheKey() + (isStaged(material) ? '|piece' : '') });
  if (own) { sources.set(own, material); followSource(own, material); }
  else own = Object.create(material, { _listeners: { value: {}, writable: true } });
  grouped.set(material, own);
  material.addEventListener('dispose', () => own.dispose());
  return own;
}

function readSource(renderer, scene, camera, geometry, material) {
  const source = sources.get(this.material);
  if (source) readMirror(this.material, source);
  // 여분 묶음을 빌려 줄 때는 재질의 값만 읽는다.
  if (renderer) seePicture(renderer);
}

// 남은 벽 조각은 재질별로 한 묶음을 잡는다. 넘치는 몫은 같은 크기의 여분 묶음을 빌려 그린다.
const pageSize = 256;

/** 그림자를 따로 둔 묶음의 물체 `n`개를 모두 감싸는 공과 낱개의 반지름을 적는다. */
function enclose(mesh, n) {
  const { array } = mesh.instanceMatrix, ball = mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere);
  const reach = ball.center.length() + ball.radius;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, scale = 0;
  for (let i = 0, end = n * 16; i < end; i += 16) {
    const x = array[i + 12], y = array[i + 13], z = array[i + 14];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
    let max = 0;
    for (let axis = i; axis < i + 12; axis += 4) max = Math.max(max, array[axis] ** 2 + array[axis + 1] ** 2 + array[axis + 2] ** 2);
    scale = Math.max(scale, max);
    mesh.radii[i / 16] = reach * Math.sqrt(max);
  }
  const sphere = mesh.boundingSphere;
  sphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  sphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + reach * Math.sqrt(scale);
  mesh.sameReach = false;
}

// 화면은 시야에 든 줄을 앞으로 모은다. `mesh.total` 은 화면 밖까지 더한 모든 줄의 수다.
// 순서가 바뀌어도 원래 자리와 밟을 순서(owner.points, owner.scraps)는 그대로다.
const clipBox = [0, 0, 0, 0];
function covers(reach, x, z) {
  clipBox[0] = clipBox[2] = x;
  clipBox[1] = clipBox[3] = z;
  return reach(clipBox);
}
function samePlanes(view, saved) {
  for (let i = 0; i < 6; i++) if (!saved.planes[i].equals(view.planes[i])) return false;
  return true;
}
function inside(array, radii, i, planes, reach, main) {
  const k = i * 16, x = array[k + 12], y = array[k + 13], z = array[k + 14], r = radii[i];
  for (let j = 0; j < 6; j++) {
    const { normal, constant } = planes[j];
    if (normal.x * x + normal.y * y + normal.z * z + constant < -r) return false;
  }
  if (main && !view.sees(x - r, y - r, z - r, x + r, y + r, z + r, stages.blast.end, 0)) return false;
  if (!reach) return true;
  clipBox[0] = x - r; clipBox[1] = z - r; clipBox[2] = x + r; clipBox[3] = z + r;
  return reach(clipBox);
}
/** 두 줄의 자리를 바꾸는 함수. 묶음마다 하나를 만들어 두고 쓴다. */
const trader = (places, radii) => (a, b) => {
  swapRows(places, a, b);
  const radius = radii[b]; radii[b] = radii[a]; radii[a] = radius;
};
function onScreen(mesh, frustum, reach) {
  const { boundingSphere: ball, instanceMatrix, radii } = mesh;
  const { x, y, z } = ball.center, r = ball.radius, main = view.holds(frustum), sight = main ? view.sight : -1;
  if (!frustum.intersectsSphere(ball) || main && !view.sees(x - r, y - r, z - r, x + r, y + r, z + r, stages.blast.end, 0)) { mesh.sameReach = false; mesh.count = 0; return false; }
  // 안개 끝은 원이다. 묶음을 감싼 사각형의 네 꼭짓점이 모두 원 안이면 낱개마다 거리를 다시 재지 않는다.
  const all = covers(reach, x - r, z - r) && covers(reach, x + r, z - r) &&
    covers(reach, x - r, z + r) && covers(reach, x + r, z + r);
  if (all && mesh.sameReach && mesh.sight === sight && samePlanes(frustum, mesh.lastView)) return mesh.count > 0;
  mesh.sameReach = all; mesh.sight = sight;
  if (all) mesh.lastView.copy(frustum);
  const { array } = instanceMatrix, { planes } = frustum, test = all ? null : reach;
  // 앞에서 빠지는 것과 뒤에서 들어오는 것만 교환한다. 한 조각이 빠질 때 뒷줄 전체를 옮기지 않는다.
  let n = 0, end = mesh.total;
  while (n < end) {
    if (inside(array, radii, n, planes, test, main)) { n++; continue; }
    while (--end > n && !inside(array, radii, end, planes, test, main)) {}
    if (end === n) break;
    mesh.trade(n, end);
    n++;
  }
  if (mesh.stand && main) n = mesh.stand.split(mesh, n, radii, mesh.trade);
  sendRows(instanceMatrix);
  mesh.count = n;
  return n > 0;
}
/** 해를 향해 아주 멀리 있는 점. */
const sunward = new T.Vector3(), sunRow = new Float32Array(16);
/** 그림자는 해의 눈에 드는 줄만 제 버퍼에 담아 그린다. 화면은 같은 장에서 이미 제 줄을 골랐으므로 그 차례를 바꾸지 않는다.
 * 멈춘 묶음은 사본에 새로 얹거나 다시 그릴 때만 불린다. 네모만 다시 그리는 장에는 그 네모에 드는 줄만 담긴다(shadow-patch.js).
 * 움직이는 묶음은 `end` 를 주어, 본 화면의 눈에서 `end` m 밖이라 그리지 않는 줄의 그림자도 뺀다. 상자는 해를 보는 세 면만 보낸다(piece-stand.js). */
function inSun({ shade, total, radii, boundingSphere, instanceMatrix }, frustum, end) {
  const { array } = instanceMatrix, places = shade.instanceMatrix, { planes } = frustum, { box } = shade;
  shade.inspectRows = undefined;
  let n = 0;
  // 앞뒤 끝의 두 면은 해의 방향에 직각이다. 위를 보는 쪽이 해가 있는 쪽이다.
  if (box) sunward.copy(planes[4].normal).multiplyScalar(planes[4].normal.y < 0 ? -1e9 : 1e9);
  if (frustum.intersectsSphere(boundingSphere)) for (let i = 0; i < total; i++) {
    if (!inside(array, radii, i, planes, null) || end && !view.within(array[i * 16 + 12], array[i * 16 + 13], array[i * 16 + 14], radii[i], end)) continue;
    if (box) {
      face(array, i * 16, sunRow, 0, box, sunward);
      writeRow(places, n, sunRow);
    } else writeRow(places, n, array, i * 16);
    n++;
  }
  shade.count = n;
  sendRows(places);
  return n > 0;
}
/** 파편과 잔해 묶음의 그림자. `mesh` 의 감싸는 공과 낱개의 반지름을 함께 쓴다. `open()` 은 준비가 끝났는지다. 준비할 때는 버퍼를 올리려고 고르지 않고 그린다. */
function rubbleShade(mesh, size, open, end) {
  const box = shadeBox(mesh.geometry), shade = mesh.shade = new T.InstancedMesh(box?.shape ?? mesh.geometry, mesh.material, size);
  shade.box = box;
  shade.name = 'Rubble shadows';
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage);
  trackRows(shade.instanceMatrix);
  shade.count = mesh.total = 0;
  shade.boundingSphere = mesh.boundingSphere;
  shade.updateMatrixWorld = mesh.updateMatrixWorld;
  shade.layers.set(castManyLayer);
  shade.userData.shadowOnly = true;
  shade.visible = false;
  shade.intersectsFrustum = frustum => !open() || inSun(mesh, frustum, end);
  return shade;
}

const spot = new Float64Array(6);
/** 멈춘 묶음에서 하나가 빠졌다. 그 자리의 그림자를 지운다. */
function uncast(shadows, { cast, geometry }, matrix) {
  if (!cast || !shadows) return;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  shadows.clear(worldBox(spot, geometry.boundingBox, matrix));
}

// 건물이 사라져도 남는 판정 좌표와 표시용 행렬의 수명을 분리한다.
/** `gone(묶음, 행렬)` 은 바닥에서 치운 조각의 자리를 받는다. */
function groundPool(capacity, setFor, bank, dirty, gone, dispose) {
  function detach(slot) {
    if (!slot.owner) return;
    gone(slot.set, slot.matrix);
    slot.owner.scraps[slot.index] = null;
    slot.set.ground.delete(slot);
    dirty(slot.set);
    slot.owner = slot.set = null;
  }
  const matrices = new Float32Array(capacity * 16);
  const pool = new ReusePool(capacity, i => ({
    matrix: matrices.subarray(i * 16, i * 16 + 16), owner: null, index: -1, set: null,
  }), detach);
  function erase(owner, index) {
    const slot = owner.scraps[index];
    if (slot) { detach(slot); pool.release(slot); }
    // false는 궤도로 밀어낸 자리, null은 표시용 행렬만 회수한 자리다.
    owner.scraps[index] = false;
  }
  return {
    put(owner, geometry, material, transform, hue) {
      const set = setFor(geometry, material, true, true, false), slot = pool.dequeue();
      transform.updateMatrix();
      transform.matrix.toArray(slot.matrix);
      slot.owner = owner;
      slot.index = owner.scraps.length;
      slot.set = set;
      const { position, scale } = transform;
      owner.points.push(position.x, position.y, position.z, Math.max(scale.x, scale.z), hue);
      owner.scraps.push(slot);
      set.ground.add(slot);
      dirty(set);
    },
    erase,
    clear(owner) {
      for (let i = 0; i < owner.scraps.length; i++) erase(owner, i);
      owner.scraps.length = owner.points.length = 0;
    },
    dispose() {
      for (const slot of pool.items) detach(slot);
      pool.clear();
      dispose();
    },
    wallCounts: () => bank?.counts(),
    counts: () => pool.counts(),
    /** 비어 있는 자리의 수. */
    spare: () => capacity - pool.active,
  };
}

/** 다 적은 줄 `n` 개를 고를 수 있게 감싸는 공을 다시 잰다. */
function placed(mesh, n) { if (mesh.sent) mesh.sent(n); else { mesh.stand?.rewritten(mesh); if (n) enclose(mesh, n); } }

/** 가장 빠른 것의 m/초. 그림자를 지는 것은 튄 파편이고, 나머지에는 포탄이 있다(weapons/catalog.js 의 가장 빠른 포구 속도). */
const thrown = 40, shot = 200;

/** 치트 빌드에서 전체 순회와 대조하고 건너뛴 루트를 센다. */
export const walked = { full: false, entries: undefined };

const setOrder = (a, b) => a.order - b.order;
const tone = new Float64Array(4);

/** 묶음을 원래 등록 순서대로 보내고, 빈 묶음은 숨긴 뒤 목록에서 뺀다. */
function batchWork(sets, roots, moving, write, send) {
  const queued = [];
  let ordered = true, resting = 0;
  function queue(set) {
    if (set.queued) return;
    if (queued.length && setOrder(queued[queued.length - 1], set) > 0) ordered = false;
    set.queued = true;
    queued.push(set);
  }
  function dirty(set) {
    if (!set.still || set.dirty) return;
    set.dirty = true;
    resting++;
    queue(set);
  }
  return {
    queue, dirty,
    remove(set) {
      if (set.queued) queued.splice(queued.indexOf(set), 1);
      if (set.dirty) resting--;
    },
    sync(away) {
      const full = walked.full;
      for (const set of full ? sets.values() : queued) if (!set.still || set.dirty) set.n = 0;
      const all = full || resting > 0;
      if (!all) walked.entries?.(roots.size - moving.size);
      for (const { root, parts, still } of (all ? roots : moving).values()) {
        if (still) { for (const { mesh, set } of parts) if (set.dirty) write(set, mesh); continue; }
        if (away || !root.visible) continue;
        root.updateMatrixWorld();
        for (const { mesh, set } of parts) write(set, mesh);
      }
      // 멈춘 묶음은 처음 등록한 차례로 여분 묶음을 빌리고 그림자를 얹는다.
      if (!full && !ordered) { queued.sort(setOrder); ordered = true; }
      for (const set of full ? sets.values() : queued) {
        if (!set.still || set.dirty) send(set);
        if (set.dirty) set.dirty = false;
      }
      resting = 0;
      let kept = 0;
      for (const set of queued) {
        if (!set.still && set.n) queued[kept++] = set;
        else set.queued = false;
      }
      queued.length = kept;
    },
  };
}

/** `userData.still` 인 물체(잔해, 다 쓰러진 전신주)는 한 번만 적고, 더하거나 뺄 때만 다시 적는다. `userData.color` 는 인스턴스 색이다. */
export function makeBatches(parent) {
  let sealed = false, away = false, spares, shadows, walls, inReach;
  const known = new WeakMap(), sets = new Map(), roots = new Map(), moving = new Map(), shared = new Set();
  let order = 0;
  const work = batchWork(sets, roots, moving, write, send), { dirty } = work;
  function build({ geometry, material, cast, tones, tint, lent, still }, size) {
    const shape = tones ? Object.assign(new T.BufferGeometry(), { index: geometry.index, attributes: { ...geometry.attributes }, boundingSphere: geometry.boundingSphere }) : geometry;
    const mesh = new T.InstancedMesh(shape, tones ? toned(material) : groupedOf(material), size);
    if (tones) shape.setAttribute('tone', new T.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(T.DynamicDrawUsage));
    if (tint) mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(size * 3), 3);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (tones) trackRows(shape.attributes.tone);
    mesh.count = 0;
    mesh.visible = false;
    mesh.name = 'Battle batch';
    mesh.boundingSphere = new T.Sphere();
    mesh.receiveShadow = !material.transparent; mesh.renderOrder = material.transparent ? 1 : 0;
    // 인스턴스마다 자리를 적으므로 메쉬 자신은 움직이지 않는다.
    mesh.updateMatrixWorld = () => {};
    mesh.onBeforeRender = readSource;
    mesh.layers.set(unitLayer);
    if (still && cast && lent && inReach) {
      trackRows(mesh.instanceMatrix);
      mesh.intersectsFrustum = frustum => !sealed || !inReach || onScreen(mesh, frustum, inReach);
      mesh.radii = new Float32Array(size);
      mesh.trade = trader(mesh.instanceMatrix, mesh.radii);
      mesh.lastView = new T.Frustum();
      parent.draw(rubbleShade(mesh, size, () => sealed));
    } else {
      mesh.sent = movingRows(mesh, stages.blast.end, still ? 0 : cast ? thrown : shot, material.transparent && material.blending !== T.AdditiveBlending);
      if (cast && still) mesh.layers.enable(castManyLayer);
      else if (cast) parent.draw(rubbleShade(mesh, size, () => !view.rehearsing, stages.blast.end));
    }
    parent.draw(mesh);
    return mesh;
  }
  function setFor(geometry, material, cast, still, tint, size = 64, first = pageSize) {
    const tones = Boolean(material.isMeshBasicMaterial && material.transparent && !shared.has(material));
    const way = (cast ? 1 : 0) + (still ? 2 : 0) + (tint ? 4 : 0), quick = known.get(geometry)?.get(material)?.[way];
    if (quick) return quick;
    const key = geometry.uuid + (tones ? '|t' + material.side + material.blending : '|' + material.uuid) + '|' + way;
    if (!sets.has(key) && sealed) throw new Error('로딩에 빠진 전투 묶음 ' + material.name);
    if (!sets.has(key)) {
      const set = { geometry, material, cast, tones, still, tint, n: 0, peak: 0, order: order++, dirty: false, queued: false, ground: still ? new Set() : null, limit: size, lent: null, lends: 0 };
      const paged = still && !tones && !tint && size > 2 * pageSize;
      if (paged) {
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        first = Math.min(size, Math.ceil(first / pageSize) * pageSize);
        set.lent = new Array(Math.ceil((size - first) / pageSize)).fill(null);
      }
      set.mesh = build(set, paged ? first : size);
      sets.set(key, set);
    }
    // 탄피 하나마다 열쇠 글자를 만들지 않게 모양과 재질로 바로 찾는다.
    if (!known.has(geometry)) known.set(geometry, new WeakMap());
    const ways = known.get(geometry);
    if (!ways.has(material)) ways.set(material, []);
    return ways.get(material)[way] = sets.get(key);
  }
  function enroll(root) {
    if (sealed) throw new Error('전투 중에는 묶음에 물체를 추가할 수 없습니다.');
    const still = Boolean(root.userData.still), parts = [];
    root.updateMatrixWorld();
    root.traverse(mesh => { if (mesh.isMesh) parts.push({ mesh, set: setFor(mesh.geometry, mesh.material, mesh.castShadow, still, Boolean(mesh.userData.color)) }); });
    if (still) for (const { set } of parts) { dirty(set); if (set.cast && !set.geometry.boundingBox) set.geometry.computeBoundingBox(); }
    const previous = roots.get(root), entry = { root, parts, still };
    roots.set(root, entry);
    if (still) moving.delete(root);
    else if (previous?.still) {
      moving.clear();
      for (const [root, entry] of roots) if (!entry.still) moving.set(root, entry);
    } else moving.set(root, entry);
  }
  const gone = (set, matrix) => uncast(shadows, set, matrix);
  function leave(root) {
    const entry = roots.get(root);
    if (!entry) return false;
    if (entry.still) for (const { mesh, set } of entry.parts) { dirty(set); gone(set, mesh.matrixWorld.elements); }
    moving.delete(root);
    return roots.delete(root);
  }
  // 준비한 크기를 넘으면 가장 먼저 적은 그림을 덮는다. 판정 데이터는 원본에 남는다.
  /** 큰 묶음의 `index` 번째 자리를 가진 메쉬. 여분이 모두 나갔으면 제 묶음의 앞자리를 덮는다. */
  function pageOf(set, index) {
    const page = Math.floor((index - set.mesh.instanceMatrix.count) / pageSize);
    if (page < 0) return set.mesh;
    if (set.lent[page]) return set.lent[page];
    if (!spares || spares.active === spares.items.length) return set.mesh;
    const mesh = spares.dequeue(), { geometry, material, cast } = set;
    mesh.geometry = geometry; mesh.material = groupedOf(material); readSource.call(mesh);
    mesh.receiveShadow = !material.transparent;
    if (mesh.shade) { const box = mesh.shade.box = shadeBox(geometry); mesh.shade.geometry = box?.shape ?? geometry; mesh.shade.material = mesh.material; }
    else if (cast) mesh.layers.enable(castManyLayer); else mesh.layers.disable(castManyLayer);
    set.lends++; set.stand?.join(mesh);
    return set.lent[page] = mesh;
  }
  function giveBack(set, from) {
    for (let page = from; set.lends && page < set.lent.length; page++) {
      const mesh = set.lent[page];
      if (!mesh) continue;
      mesh.visible = false; mesh.count = 0; set.stand?.part(mesh);
      if (mesh.shade) mesh.shade.visible = false;
      spares.release(mesh);
      set.lent[page] = null;
      set.lends--;
    }
  }
  function write(set, mesh) {
    const { tones, tint } = set, at = set.n++ % set.limit, to = set.lent ? pageOf(set, at) : set.mesh, index = at % to.instanceMatrix.count;
    work.queue(set);
    writeRow(to.instanceMatrix, index, mesh.matrixWorld.elements);
    if (tones) {
      const { color, opacity } = mesh.material;
      tone[0] = color.r; tone[1] = color.g; tone[2] = color.b; tone[3] = opacity;
      writeRow(to.geometry.attributes.tone, index, tone);
    }
    if (tint) writeRow(to.instanceColor, index, mesh.userData.color);
  }
  function rest(mesh) {
    if (mesh.shade) { mesh.shade.visible = true; mesh.total = mesh.count; }
    shadows?.rest(mesh.shade ?? mesh);
  }
  function send(set) {
    const { mesh, tones, tint, ground, lent, limit } = set;
    if (ground?.size) for (const slot of ground) {
      const at = set.n++ % limit;
      const to = lent ? pageOf(set, at) : mesh;
      writeRow(to.instanceMatrix, at % to.instanceMatrix.count, slot.matrix);
    }
    set.peak = Math.max(set.peak, set.n);
    const total = Math.min(set.n, limit), n = Math.min(total, mesh.instanceMatrix.count);
    if (lent) {
      const pages = Math.ceil((total - n) / pageSize);
      giveBack(set, Math.max(0, pages));
      for (let page = 0; page < pages; page++) if (lent[page]) {
        lent[page].count = Math.min(pageSize, total - n - page * pageSize);
        lent[page].visible = true;
        if (!lent[page].sent) sendRows(lent[page].instanceMatrix);
        placed(lent[page], lent[page].count);
        if (set.cast) rest(lent[page]);
      }
    }
    mesh.count = n; mesh.visible = n > 0;
    placed(mesh, n);
    if (set.still && set.cast) {
      if (n) rest(mesh); else if (mesh.shade) mesh.shade.visible = false;
    } else if (mesh.shade) mesh.shade.visible = n > 0;
    if (!n) return;
    if (!mesh.sent) sendRows(mesh.instanceMatrix);
    if (tones) sendRows(mesh.geometry.attributes.tone);
  }

  const made = {
    beginPreparation() { sealed = false; },
    /** 멈춘 묶음의 그림자를 맡길 곳(shadow.js). */
    shadeWith(value) { shadows = value; },
    prepareWalls(create) {
      if (sealed || walls) throw new Error('남은 벽은 준비할 때 한 번만 등록합니다');
      walls = create();
      parent.draw(walls.front);
      parent.draw(walls.shadow);
      return walls;
    },
    finishPreparation() { sealed = true; walls?.opened(); },
    inventory() { return { sealed, groups: sets.size, registered: roots.size, overflow: made.overflows() }; },
    /** 투명하지만 불투명도가 모두 같은 재질. 여러 개가 재질 하나를 나눠 쓴다. */
    share(material) { shared.add(material); },
    /** 로딩 때 자리를 잡아 둔다. `size` 는 움직이는 것, `stillSize` 는 멈춘 것의 수다. 0이면 그 묶음은 만들지 않는다. */
    reserve(geometry, material, size, cast = false, tint = false, stillSize = size, first = pageSize) {
      if (size) setFor(geometry, material, cast, false, tint, size);
      if (stillSize && !material.transparent) setFor(geometry, material, cast, true, tint, stillSize, first);
    },
    /** 큰 묶음들이 함께 쓸 여분 묶음을 로딩 때 만든다. */
    preparePages(size) {
      const first = [...sets.values()].find(set => set.lent);
      if (!first || spares) return;
      spares = new ReusePool(size, () => build(first, pageSize));
    },
    /** 파편의 묶음에 임포스터를 세운다. 자리와 여분을 모두 잡은 뒤, 준비 그림 앞에서 부른다. */
    standPieces() { standPieces(sets.values(), mesh => { mesh.onBeforeRender = readSource; parent.draw(mesh); }); },
    pageCounts: () => spares?.counts(),
    rubblePool(capacity, reach, bank) {
      inReach = reach;
      return groundPool(capacity, setFor, bank, dirty, gone, () => {
        if (bank) made.releaseGeometry(bank.front.geometry);
        if (inReach === reach) inReach = undefined;
      });
    },
    overflows: () => [...sets.values()].filter(s => s.peak > s.limit)
      .map(s => ({ material: s.material.name, size: s.limit, peak: s.peak, still: s.still })),
    /** 원형의 소유자가 자기 루트를 모두 반납한 뒤 부른다. 원래 도형과 재질은 호출자가 정리한다. `drawn` 은 도형이나 재질이다. */
    releaseGeometry(drawn) {
      if (walls && drawn === walls.front.geometry) {
        walls.front.removeFromParent();
        walls.shadow.removeFromParent();
        walls.dispose();
        walls = undefined;
        return true;
      }
      const uses = set => set.geometry === drawn || set.material === drawn;
      for (const { parts } of roots.values()) for (const part of parts) if (uses(part.set)) return false;
      for (const set of sets.values()) if (uses(set) && set.ground?.size) return false;
      known.delete(drawn); dropShade(drawn);
      for (const [key, set] of sets) {
        if (!uses(set)) continue;
        sets.delete(key);
        work.remove(set);
        known.get(set.geometry)?.delete(set.material);
        if (set.lent) giveBack(set, 0);
        if (set.mesh.shade) { set.mesh.shade.removeFromParent(); set.mesh.shade.dispose(); }
        set.mesh.removeFromParent(); set.stand?.dispose();
        set.mesh.dispose();
        if (set.tones) { set.mesh.geometry.dispose(); set.mesh.material.dispose(); }
      }
      return true;
    },
    /** 재질의 소유자가 그 재질로 그리던 것을 모두 거둔 뒤 부른다. 재질은 호출자가 해제한다. */
    releaseMaterial(material) {
      if (!made.releaseGeometry(material)) return false;
      // 쉬는 여분 묶음도 마지막에 빌려 준 재질을 붙든다.
      const other = sets.values().next().value;
      if (spares && other) for (const mesh of spares.items) if (mesh.material === grouped.get(material)) {
        mesh.material = groupedOf(other.material);
        if (mesh.shade) mesh.shade.material = mesh.material;
      }
      return true;
    },
    add: enroll, remove: leave,
    has: root => roots.has(root),
    /** 움직임이 끝나 `still` 이 된 것을 옮겨 적는다. */
    settle() { for (const root of moving.keys()) if (root.userData.still) { roots.delete(root); enroll(root); } },
    /** 멈춘 묶음에서 부품 하나만 뺀다(잔해를 다시 밀 때). */
    peel(root, mesh) { const parts = roots.get(root)?.parts, at = parts?.findIndex(part => part.mesh === mesh) ?? -1; if (at >= 0) { const { set } = parts[at]; dirty(set); gone(set, mesh.matrixWorld.elements); parts.splice(at, 1); } },
    removeStill(test) { for (const root of roots.keys()) if (test(root)) leave(root); },
    /** 탐색에서는 날던 탄과 파편을 그리지 않는다. 멈춘 잔해는 그대로 둔다. */
    leave(on) { away = on; },
    sync() { walls?.sync(shadows); work.sync(away); },
    meshes: () => [...sets.values()].map(set => set.mesh).concat(spares?.items ?? []),
    /** 셰이더를 준비하려고 켠 묶음을 모두 끄고, 그 전에 놓은 잔해는 다음 `sync` 에서 다시 적게 한다. */
    rewrite() {
      for (const mesh of made.meshes()) { mesh.visible = false; mesh.count = 0; if (mesh.shade) mesh.shade.visible = false; }
      for (const set of sets.values()) dirty(set);
    },
    count: () => [...sets.values()].filter(set => set.n).length,
  };
  return made;
}
