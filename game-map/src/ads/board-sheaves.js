// 정본: [지상 광고판 모형](../../../SKY-ADS-CANON.md#지상-광고판-모형)
// 지상 광고판의 인스턴스 묶음. 단단한 광고 면이 묶음 하나, 휘는 천이 묶음 하나, 몸체는 종류마다 묶음 하나다.
// 카메라 둘레의 판 가운데 화면에 드는 것만 그리고, 먼 것은 제 상자 묶음에 적는다(board-view.js). 그림자는 짝 메시가 해의 눈에 드는 몸체만 모아 드리운다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sunLayer } from '../shared/unit-layers.js';
import { streetBoxes } from '../world-real/detail-range/boxes.js';
import { sendRange } from '../world-real/prop-sets.js';
import { argosKindOf, argosLayouts } from './argos-ci.js';
import { argosPictureOf, fitOf, pictureOf } from './art.js';
import { adTints, boardView, ditherOf, farBoard } from './board-view.js';
import { falling } from './boards.js';
import { clothGeometry } from './cloth.js';
import { argosAdvertiser } from './ground-art.js';
import { boardPieces, canonical, pieceColor, screens } from './ground-parts.js';
import { formatNames, formats } from './sheet.js';
import { isCloth } from './sites.js';

/** 같은 모양의 몸체를 함께 쓰는 종류. */
export const bodyOf = kind => ({ 'roof-board': 'roof-screen', 'pole-board': 'pole-screen', 'pole-board-face': 'pole-screen-face' })[kind] ?? kind;
/** 한 번에 담는 판의 수. 서울에서 가장 붐비는 자리의 판은 140면이다. */
export const most = 256;
/** 한 번에 담는 천의 수. */
export const mostCloths = 64;
/** 천이 흔들리는 폭(m). 노출을 잴 때는 천의 가장 앞보다 앞인 `lead`m 자리의 평평한 판을 쓴다. */
export const sway = { 'wall-cloth': .1, 'plaza-cloth': 0, balloon: .25 }, lead = .3;

/** 종류 하나의 몸체(광고 면 말고 전부)를 기준 크기로 깎아 한 도형으로 합친다. `folded`: 여러 벽을 감싼 전광판의 조각. */
export function bodyGeometry(kind, folded = false) {
  const color = new THREE.Color(), parts = [];
  for (const { piece, geometry } of boardPieces(kind, canonical[kind], folded)) {
    if (piece === 'panel') { geometry.dispose(); continue; }
    const flat = geometry.index ? geometry.toNonIndexed() : geometry, count = flat.attributes.position.count, colors = new Float32Array(count * 3);
    if (flat !== geometry) geometry.dispose();
    color.set(pieceColor[piece]);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    flat.deleteAttribute('uv');
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(flat);
  }
  const merged = parts.length ? mergeGeometries(parts) : undefined;
  for (const part of parts) part.dispose();
  return merged;
}

/** 바닥에 까는 천이 판에서 가장 많이 솟거나 꺼진 높이(m). */
const lift = bed => bed.reduce((most, height) => Math.max(most, Math.abs(height)), 0);

const ball = new THREE.Sphere(), stance = new THREE.Matrix4();
/** 몸체 묶음 `mesh` 의 그림자. 화면은 같은 장에서 이미 제 줄을 골랐으므로 그 차례를 바꾸지 않고, 앞의 `userData.cast` 줄 가운데 해의 눈에 드는 것만 제 버퍼에 옮긴다. */
function shadeOf(mesh) {
  const { geometry, instanceMatrix: { array: from, count: room } } = mesh, shade = new THREE.InstancedMesh(geometry, mesh.material, room), { instanceMatrix } = shade;
  geometry.boundingSphere ?? geometry.computeBoundingSphere();
  Object.assign(shade, { name: mesh.name, count: 0, visible: false, matrixAutoUpdate: false, castShadow: true, boundingSphere: mesh.boundingSphere });
  shade.userData.shadowOnly = true;
  shade.layers.set(sunLayer);
  instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shade.intersectsFrustum = frustum => {
    const { cast } = mesh.userData, { array: to } = instanceMatrix;
    let n = 0;
    for (let i = 0; i < cast; i++) {
      if (!frustum.intersectsSphere(ball.copy(geometry.boundingSphere).applyMatrix4(stance.fromArray(from, i * 16)))) continue;
      for (let c = 0, own = n * 16, row = i * 16; c < 16; c++) to[own + c] = from[row + c];
      n++;
    }
    shade.count = n;
    if (n) sendRange(instanceMatrix, n * 16);
    return n > 0;
  };
  return shade;
}

/** 모든 판의 묶음을 만든다. `field` 는 판의 자리와 상태(boards.js), `shapes` 는 판마다의 규격 번호, `wide(site)` 는 판 전체의 가로세로비다. `slice`: 일을 나눠 맡길 차례. */
export async function boardSheaves({ group, material, fabric, bodyMaterial, sites, field, shapes, variants, wide, lampOf, world, slice }) {
  const instanced = (geometry, paint, name, room = most) => {
    const mesh = new THREE.InstancedMesh(geometry, paint, room);
    mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.boundingSphere = new THREE.Sphere();
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  // 화면 밖이나 건물 뒤의 판도 그림자는 화면에 든다. 몸체는 그리는 것(`drawn`) 뒤에 그림자만 드리우는 것까지(`cast`) 담는다.
  const shading = mesh => { const shade = shadeOf(mesh); Object.assign(mesh.userData, { drawn: 0, cast: 0, shade }); group.add(shade); return mesh; };
  const column = (geometry, name, width, room, Kind = Float32Array) => { const attribute = new THREE.InstancedBufferAttribute(new Kind(room * width), width).setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, attribute); return attribute; };
  /** 광고 면 묶음 하나: 메쉬와 자리마다의 값(그림·그림 좌표·옅어지는 번호). */
  function sheaf(geometry, paint, name, room) {
    const columns = { paint: column(geometry, 'aPanel', 4, room), fit: column(geometry, 'aFit', 4, room), owner: column(geometry, 'coverOwner', 1, room, Uint16Array) };
    return { mesh: instanced(geometry, paint, name, room), room, columns, sent: Object.values(columns) };
  }
  const hasArgos = material.userData.argos;
  const argosKinds = hasArgos ? sites.map(site => argosKindOf(site.kind)) : [];
  const flats = sheaf(new THREE.PlaneGeometry(1, 1), material, 'Ground ad panels', most), sheet = clothGeometry(), cloths = sheaf(sheet, fabric, 'Ground ad cloths', mostCloths), sheaves = [flats, cloths];
  // 천마다 높이 아홉과 흔들리는 폭·차례·양옆이 풀려 있는가.
  const beds = [0, 1, 2].map(row => column(sheet, 'aBed' + row, 3, mostCloths)), swaying = column(sheet, 'aSway', 3, mostCloths);
  cloths.sent.push(...beds, swaying);
  const sheafOf = kind => isCloth(kind) ? cloths : flats, bodies = {}, frames = {}, bodyList = [], folds = 'folded ', bodyNames = sites.map(site => (site.share ? folds : '') + bodyOf(site.kind));
  for (const name of new Set(bodyNames)) {
    const geometry = await slice(() => bodyGeometry(name.replace(folds, ''), name.startsWith(folds)));
    if (geometry) column(geometry, 'coverOwner', 1, most, Uint16Array);
    if (geometry) bodyList.push(bodies[name] = shading(instanced(geometry, bodyMaterial, 'Ground ad ' + name)));
    // 몸체까지 감싼 상자. 크기는 기준 크기다.
    const kind = name.replace(folds, ''), [w, h] = canonical[kind], hull = new THREE.Box3(new THREE.Vector3(-w / 2, -h / 2, -.5), new THREE.Vector3(w / 2, h / 2, .5));
    if (geometry) { geometry.computeBoundingBox(); hull.union(geometry.boundingBox); }
    const far = farBoard(kind), [panel, ...posts] = far;
    frames[name] = { hull, far, slim: [panel], posts };
  }

  const shown = new Int32Array(most), listed = new Int32Array(most), last = new Int32Array(most), held = new Uint8Array(sites.length), slots = new Int32Array(sites.length).fill(-1), bodySlots = new Int32Array(sites.length).fill(-1), afloat = new Int32Array(mostCloths);
  const view = boardView({ most, count: sites.length, inReach: world.inDrawReach }), { spots } = view, boxes = streetBoxes('Impostor sign', { room: most * 3 }), cards = boxes.owner(), nowhere = [0, 0], spread = new THREE.Box3(), pose = new Float32Array(16);
  let count = 0, filled = 0, floating = 0, over = 0;
  group.add(boxes.group);
  world.sun?.shadow.camera.layers.enable(sunLayer);

  /** 판 행렬 `from[start..]`에 가로·세로를 곱해 묶음의 `slot`번에 쓴다. */
  function write(array, slot, from, start, sx, sy) {
    const at = slot * 16;
    for (let k = 0; k < 4; k++) { array[at + k] = from[start + k] * sx; array[at + 4 + k] = from[start + 4 + k] * sy; array[at + 8 + k] = from[start + 8 + k]; array[at + 12 + k] = from[start + 12 + k]; }
  }
  function place(i, from, start) {
    const [w, h] = sites[i].size, slot = slots[i], body = bodies[bodyNames[i]];
    if (slot >= 0) write(sheafOf(sites[i].kind).mesh.instanceMatrix.array, slot, from, start, w, h);
    if (bodySlots[i] < 0) return;
    const [cw, ch] = canonical[bodyOf(sites[i].kind)];
    write(body.instanceMatrix.array, bodySlots[i], from, start, w / cw, h / ch);
  }
  /** 카메라 둘레의 판을 다시 담는다. 그릴 것은 `fill` 이 고른다. */
  function gather(x, z, ready) {
    for (let k = 0; k < count; k++) held[shown[k]] = 1;
    const before = count;
    last.set(shown);
    count = field.around(x, z, ready, shown);
    for (let k = 0; k < count; k++) if (!held[shown[k]]) view.enter(shown[k]);
    for (let k = 0; k < before; k++) held[last[k]] = 0;
    for (let k = 0; k < count; k++) {
      const i = shown[k], spot = spots[k], [w, h] = sites[i].size, body = bodyOf(sites[i].kind), [cw, ch] = canonical[body], { hull: { min, max }, posts } = frames[bodyNames[i]], at = i * 16, { pose } = field;
      spot.board = i; spot.size = Math.max(w, h); spot.loose = field.state[i] === falling;
      const sx = w / cw, sy = h / ch, mx = (min.x + max.x) / 2 * sx, my = (min.y + max.y) / 2 * sy, mz = (min.z + max.z) / 2, ex = (max.x - min.x) / 2 * sx, ey = (max.y - min.y) / 2 * sy, ez = (max.z - min.z) / 2, spare = spot.loose ? 40 : sites[i].kind === 'balloon' ? 3 : sites[i].bed ? lift(sites[i].bed) : 0;
      spot.post = Infinity;
      for (const { size: [pw, ph, pd] } of posts) spot.post = Math.min(spot.post, Math.max(pw * sx, ph * sy, pd));
      for (let a = 0; a < 3; a++) {
        const middle = pose[at + 12 + a] + pose[at + a] * mx + pose[at + 4 + a] * my + pose[at + 8 + a] * mz, reach = Math.abs(pose[at + a]) * ex + Math.abs(pose[at + 4 + a]) * ey + Math.abs(pose[at + 8 + a]) * ez + spare;
        spot.hull[a] = middle - reach; spot.hull[a + 3] = middle + reach;
      }
    }
  }
  /** 판 `i` 를 묶음에 세운다. 묶음이 차면 세우지 않는다. */
  function stand(i) {
    const site = sites[i], { mesh, room, columns } = sheafOf(site.kind), shape = shapes[i];
    if (mesh.count === room) { over++; return; }
    const slot = slots[i] = mesh.count++, at = slot * 4;
    columns.owner.array[slot] = world.coverOwner?.(site.tile, site.building) ?? 0;
    const layer = field.layer[i], argos = layer === argosAdvertiser ? argosKinds[i] : undefined;
    const layout = argosLayouts[argos], aspect = layout ? layout.width / layout.height : formats[formatNames[shape]];
    const [fx, fy] = fitOf(wide(site), aspect), from = site.share ? site.share[0] : 0, to = site.share ? site.share[1] : 1, paint = columns.paint.array, fit = columns.fit.array;
    paint[at] = argos ? argosPictureOf(argos, variants[field.creativeSite(i)]) : pictureOf(layer, shape);
    paint[at + 1] = lampOf(site.kind); paint[at + 2] = field.state[i] === falling ? 0 : 1; paint[at + 3] = screens.has(site.kind) ? 1 : 0;
    fit[at] = (to - from) * fx; fit[at + 1] = (from - .5) * fx + .5; fit[at + 2] = fy; fit[at + 3] = .5 - .5 * fy;
    if (mesh !== cloths.mesh) return;
    for (let n = 0; n < 9; n++) beds[Math.floor(n / 3)].array[slot * 3 + n % 3] = site.bed ? site.bed[n] : 0;
    swaying.array[slot * 3] = sway[site.kind]; swaying.array[slot * 3 + 1] = i % 13; swaying.array[slot * 3 + 2] = site.kind === 'balloon' ? 1 : 0;
    if (site.kind === 'balloon') afloat[floating++] = i;
  }
  /** 몸체를 세운다. 화면에 그리는 것을 먼저 담고, 그림자만 드리우는 것을 그 뒤에 담는다. */
  function support(i) {
    const body = bodies[bodyNames[i]];
    if (!body) return;
    body.geometry.attributes.coverOwner.array[body.count] = world.coverOwner?.(sites[i].tile, sites[i].building) ?? 0;
    bodySlots[i] = body.count++;
  }
  /** 담긴 판에서 이 카메라에 보이는 것을 골라 묶음과 먼 상자에 적는다. */
  function fill(camera, seconds) {
    for (let k = 0; k < filled; k++) slots[listed[k]] = bodySlots[listed[k]] = -1;
    for (const { mesh } of sheaves) mesh.count = 0;
    for (const body of bodyList) body.count = 0;
    floating = over = 0; filled = count;
    view.choose(camera, count, seconds);
    cards.begin();
    for (let k = 0; k < count; k++) { listed[k] = shown[k]; if (spots[k].model) { stand(shown[k]); support(shown[k]); } }
    for (const body of bodyList) body.userData.drawn = body.count;
    for (let k = 0; k < count; k++) if (spots[k].cast && !spots[k].model) support(shown[k]);
    for (let k = 0; k < count; k++) {
      const i = shown[k], { share, slim } = spots[k], own = frames[bodyNames[i]];
      place(i, field.pose, i * 16);
      if (!share) continue;
      const [w, h] = sites[i].size, [cw, ch] = canonical[bodyOf(sites[i].kind)];
      write(pose, 0, field.pose, i * 16, w / cw, h / ch);
      cards.put(slim ? own.slim : own.far, pose, 0, nowhere, adTints, field.layer[i] * 3, ditherOf(share));
    }
    for (const { mesh, sent } of sheaves) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      for (const attribute of sent) sendRange(attribute, mesh.count * attribute.itemSize);
      sendRange(mesh.instanceMatrix, mesh.count * 16);
      around(mesh, k => slots[shown[k]] >= 0 && sheafOf(sites[shown[k]].kind).mesh === mesh);
    }
    for (const body of bodyList) {
      const { drawn, shade } = body.userData, cast = body.userData.cast = body.count;
      body.count = drawn; body.visible = drawn > 0; shade.visible = cast > 0;
      if (!drawn) continue;
      sendRange(body.geometry.attributes.coverOwner, drawn); sendRange(body.instanceMatrix, drawn * 16);
      around(body, k => spots[k].model && bodies[bodyNames[shown[k]]] === body);
    }
    boxes.send();
  }
  /** 묶음 `mesh` 에 선 판들을 모두 싸는 구. */
  function around(mesh, holds) {
    spread.makeEmpty();
    for (let k = 0; k < count; k++) if (holds(k)) { const { hull } = spots[k]; spread.min.set(Math.min(spread.min.x, hull[0]), Math.min(spread.min.y, hull[1]), Math.min(spread.min.z, hull[2])); spread.max.set(Math.max(spread.max.x, hull[3]), Math.max(spread.max.y, hull[4]), Math.max(spread.max.z, hull[5])); }
    spread.getBoundingSphere(mesh.boundingSphere);
  }

  return {
    /** 둘레에 담긴 판의 번호. 앞에서부터 `count` 개다. */
    shown,
    get count() { return count; },
    get drawn() { return { panels: flats.mesh.count, cloths: cloths.mesh.count, over: field.over + over, bodies: Object.fromEntries(Object.entries(bodies).map(([kind, mesh]) => [kind, mesh.count])) }; },
    /** `ready[조각]`: 지도 조각이 섰는가. */
    gather,
    /** 카메라가 움직였거나 가림이 달라졌거나 `changed` 이면 다시 고른다. */
    update(camera, seconds, changed) { if (changed || view.stale(camera, seconds)) fill(camera, seconds); },
    /** 떠 있는 풍선을 흔든다. */
    sway(seconds) {
      if (!floating) return;
      for (let k = 0; k < floating; k++) if (field.sway(afloat[k], seconds)) place(afloat[k], field.pose, afloat[k] * 16);
      sendRange(cloths.mesh.instanceMatrix, cloths.mesh.count * 16); sendRange(bodies.balloon.instanceMatrix, bodies.balloon.count * 16);
    },
    /** 가로등이 켜지는 만큼(0~1) 먼 상자를 밝힌다. */
    light(level) { boxes.light(level); },
    /** 떨어지는 판을 옮긴다. */
    fall(item) {
      const i = item.board, body = bodies[bodyNames[i]], { mesh } = sheafOf(sites[i].kind);
      if (slots[i] < 0 && bodySlots[i] < 0) return;
      field.fallPose(item, pose);
      place(i, pose, 0);
      if (body) sendRange(body.instanceMatrix, body.count * 16);
      sendRange(mesh.instanceMatrix, mesh.count * 16);
    },
    dispose() {
      boxes.dispose();
      for (const { mesh } of sheaves) { mesh.geometry.dispose(); mesh.dispose(); }
      for (const each of bodyList) { each.geometry.dispose(); each.userData.shade.dispose(); each.dispose(); }
    },
  };
}
