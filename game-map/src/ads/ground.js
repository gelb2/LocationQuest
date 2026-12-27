// 정본: [지상 광고판 모형](../../../SKY-ADS-CANON.md#지상-광고판-모형)
// 서울 지도의 지상 광고판과 전광판을 인스턴스 묶음으로 그린다. 단단한 광고 면이 묶음 하나, 휘는 천이 묶음 하나, 몸체는 종류마다 묶음 하나다.
// 카메라 둘레의 판만 묶음에 담는다. 밤(가로등이 켜질 때)에는 전광판과 쉘터 광고가 빛난다. 노출은 하늘 광고와 같은 판정·같은 기준으로 센다.
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fitOf, inSun, nearestFormat, pictureOf, pictureUniforms, readPicture } from './art.js';
import { boardField, falling } from './boards.js';
import { advertisers, adTurns } from './catalog.js';
import { clothGeometry, hanging } from './cloth.js';
import { limits } from './exposure.js';
import { boardPieces, canonical, ledPitch, pieceColor, screens } from './ground-parts.js';
import { maxPanels } from './id-pass.js';
import { formatNames, formats } from './sheet.js';
import { isCloth, readTile } from './sites.js';
import { movingAds } from './trucks.js';
import { weaveFor } from './weave.js';

// 빛: 낮에도 전광판은 스스로 빛나고, 밤에는 더 밝다. 인쇄 광고판·광고탑은 밤에 조명을 받고, 쉘터 광고 상자는 뒤에서 비춘다.
// 밤에는 흰색이 1을 넘지 않게 한다. 넘으면 번짐이 바탕을 덮고 색이 바래 흰 글자가 밝은 바탕에 묻힌다.
export const glow = { screen: [.55, .9], board: [0, .55], column: [0, .6], shelter: [.12, .6] };
const lamps = Object.keys(glow), lit = { shelter: 'shelter', column: 'column', 'wall-cloth': 'column', balloon: 'column', 'pole-board': 'board', 'pole-board-face': 'board', 'roof-board': 'board', 'roof-floor': 'board', 'plaza-cloth': 'board' };
/** 자리 종류마다 빛 묶음의 번호. 적지 않은 종류는 전광판이다. */
export const lampOf = kind => lamps.indexOf(lit[kind] ?? 'screen');
/** 같은 모양의 몸체를 함께 쓰는 종류. */
export const bodyOf = kind => ({ 'roof-board': 'roof-screen', 'pole-board': 'pole-screen', 'pole-board-face': 'pole-screen-face' })[kind] ?? kind;
/** 한 번에 담는 판의 수. 서울에서 가장 붐비는 자리의 판은 140면이다. */
export const most = 256;
/** 한 번에 담는 천의 수. */
export const mostCloths = 64;
/** 천이 흔들리는 폭(m). 노출을 잴 때는 천의 가장 앞보다 앞인 `lead`m 자리의 평평한 판을 쓴다. */
export const sway = { 'wall-cloth': .1, 'plaza-cloth': 0, balloon: .25 }, lead = .3;
const visibilityMs = 400, moved = 40;
/** 애드벌룬이 바람에 기울어 옮겨 가는 폭과 천이 흔들리는 폭(m)을 더한 것. */
const slack = 2.5;
/** 켜진 전광판의 차광 갓이 햇빛과 하늘빛을 되비추는 몫. */
const louvre = .12;

/** 화면 몫 1.5%를 채울 수 있는 가장 먼 거리(정면). 세로 시야각과 화면 비율로 화면 면적을 잰다. */
export function farthestCounted([w, h], camera, screen = limits.screen) {
  const tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return Math.sqrt(w * h / (tall * tall * camera.aspect * screen));
}

/** 광고 면의 재질. 그림 배열에서 판마다 한 칸을 고르고 전광판의 픽셀 격자와 빛을 더한다. `cloth`: 꼭짓점을 휘고 일렁이는 천(cloth.js). 뒷면에서도 글자가 바로 읽힌다. */
export function panelMaterial(sheets, cloth = false) {
  const uniforms = { ...pictureUniforms(sheets), adGlow: { value: new THREE.Vector4(...lamps.map(name => glow[name][0])) }, adTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ name: cloth ? 'Ground ad cloths' : 'Ground ad panels', emissive: '#ffffff', roughness: cloth ? .85 : .6, side: cloth ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  Object.assign(material.userData, { glow: uniforms.adGlow.value, time: uniforms.adTime });
  material.customProgramCacheKey = () => cloth ? 'ground-ad-cloths' : 'ground-ad-panels';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    // aPanel: 그림 번호, 빛 묶음, 켜짐(떨어지는 판은 0), 전광판인가. aFit: 그림 좌표의 곱과 더하기.
    shader.vertexShader = `attribute vec4 aPanel; attribute vec4 aFit; uniform vec4 adGlow; varying vec3 vArt; varying vec2 vLed; varying vec3 vLamp;
${shader.vertexShader}`.replace('#include <uv_vertex>', `#include <uv_vertex>
  vArt = vec3(uv.x * aFit.x + aFit.y, uv.y * aFit.z + aFit.w, aPanel.x);
  vLed = uv * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)) / ${ledPitch.toFixed(3)};
  vLamp = vec3(adGlow[int(aPanel.y + .5)] * aPanel.z, aPanel.z, aPanel.w);${cloth ? '\n  vTurn = aFit.x + 2. * aFit.y;' : ''}`);
    if (cloth) shader.vertexShader = `${hanging.declare}\nflat varying float vTurn;\n${shader.vertexShader}`.replace('#include <beginnormal_vertex>', hanging.normal).replace('#include <begin_vertex>', hanging.begin);
    // 전광판의 픽셀 격자: 8cm마다 어두운 틈. 틈이 화면 픽셀 셋보다 좁아지면 고른 어둠으로 바꾸기 시작한다. 더 좁을 때까지 그리면 틈이 줄마다 끊겨 글자가 갈라져 보인다.
    shader.fragmentShader = `${cloth ? 'flat varying float vTurn; ' : ''}${readPicture}
varying vec3 vArt; varying vec2 vLed; varying vec3 vLamp;
${shader.fragmentShader}`.replace('#include <map_fragment>', `vec2 ledCell = fract(vLed), ledStep = fwidth(vLed);
  float ledGap = mix(.588 * (1. - step(.125, ledCell.x) * step(.125, ledCell.y)), .138, clamp(max(ledStep.x, ledStep.y) * 10. - .4, 0., 1.));
  vec3 adArt = adPicture(${cloth ? 'vec2(gl_FrontFacing ? vArt.x : vTurn - vArt.x, vArt.y)' : 'vArt.xy'}, vArt.z) * (1. - ledGap * vLamp.z);
  diffuseColor.rgb *= adArt * mix(.25, 1., vLamp.y);`)
      // 전광판 앞면은 빛을 고르게 흩는 검은 차광 갓이다. 매끈하면 기둥을 감싼 화면의 조각 하나만 햇빛에 하얗게 번쩍인다.
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .9, vLamp.z);')
      // 켜진 전광판에서 읽히는 것은 스스로 내는 빛이다. 검은 갓이 햇빛을 거의 삼키므로 되비추는 빛을 줄인다. 그대로 두면 해를 받는 화면이 하얗게 덮여 글자가 안 읽힌다.
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  float adShade = mix(1., ${louvre}, vLamp.z * vLamp.y);
  material.diffuseColor *= adShade; material.diffuseContribution *= adShade; material.specularColor *= adShade; material.specularColorBlended *= adShade; material.specularF90 *= adShade;`)
      .replace(...inSun('vLamp.z * vLamp.y'))
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= adArt * vLamp.x;');
  };
  return material;
}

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

/** 지도를 여는 동안 자리·그림·셰이더를 준비한다. `slice`: 일을 나눠 맡길 차례(비행 화면 뒤에서 준비할 때 프레임을 지킨다). */
export async function prepareGroundAds({ renderer, scene, base, world, sheets, signal, id, log, slice = async work => work() }) {
  const response = await fetchAgain(base + 'ads/seoul-ground-sites.json', { signal });
  if (!response.ok) throw new Error('지상 광고판 자리를 받지 못했습니다');
  const file = await response.json(), sites = [], tiles = Object.keys(file.tiles);
  for (let i = 0; i < tiles.length; i += 40) await slice(() => { for (const tile of tiles.slice(i, i + 40)) readTile(file, tile, sites); });
  // 여러 벽을 감싼 전광판 조각은 판 전체의 비율로 규격을 고른다.
  const wide = site => site.size[0] / (site.share ? site.share[1] - site.share[0] : 1) / site.size[1];
  // 자리마다 규격은 판의 비율이, 광고주는 차례 규칙이 정한다. 부서진 판의 광고가 옮겨 오면 광고주만 바뀌고 규격은 새 판의 것이다.
  const shapes = new Uint8Array(sites.length), turn = adTurns();
  const field = boardField(sites, tile => world.frame.middle(tile), (site, i) => turn(site, shapes[i] = nearestFormat(wide(site))), { later: true });
  for (let i = 0; i < sites.length; i += 1500) await slice(() => field.lay(i, i + 1500));
  if (!sites.length) field.lay();
  const middles = field.tileIds.map(tile => world.frame.middle(tile));

  const group = new THREE.Group(), material = panelMaterial(sheets), fabric = panelMaterial(sheets, true), bodyMaterial = new THREE.MeshStandardMaterial({ name: 'Ground ad bodies', vertexColors: true, roughness: .55, metalness: .35 });
  group.name = 'Ground ads';
  group.matrixAutoUpdate = false;
  const instanced = (geometry, paint, name, cast, room = most) => {
    const mesh = new THREE.InstancedMesh(geometry, paint, room);
    mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.matrixAutoUpdate = false;
    mesh.castShadow = cast; mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  // 전차를 가리는 건물이 옅어지면 거기 달린 판도 함께 옅어진다.
  world.cover?.prepare([material, fabric, bodyMaterial]);
  const column = (geometry, name, width, room, Kind = Float32Array) => { const attribute = new THREE.InstancedBufferAttribute(new Kind(room * width), width).setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, attribute); return attribute; };
  /** 광고 면 묶음 하나: 메쉬와 자리마다의 값(그림·그림 좌표·옅어지는 번호). */
  function sheaf(geometry, paint, name, room) {
    const columns = { paint: column(geometry, 'aPanel', 4, room), fit: column(geometry, 'aFit', 4, room), owner: column(geometry, 'coverOwner', 1, room, Uint16Array) };
    return { mesh: instanced(geometry, paint, name, false, room), room, columns, sent: Object.values(columns) };
  }
  const flats = sheaf(new THREE.PlaneGeometry(1, 1), material, 'Ground ad panels', most), sheet = clothGeometry(), cloths = sheaf(sheet, fabric, 'Ground ad cloths', mostCloths), sheaves = [flats, cloths];
  // 천마다 높이 아홉과 흔들리는 폭·차례·양옆이 풀려 있는가.
  const beds = [0, 1, 2].map(row => column(sheet, 'aBed' + row, 3, mostCloths)), swaying = column(sheet, 'aSway', 3, mostCloths);
  cloths.sent.push(...beds, swaying);
  const sheafOf = kind => isCloth(kind) ? cloths : flats, bodies = {}, bodyList = [], folds = 'folded ', bodyNames = sites.map(site => (site.share ? folds : '') + bodyOf(site.kind));
  for (const name of new Set(bodyNames)) {
    const geometry = await slice(() => bodyGeometry(name.replace(folds, ''), name.startsWith(folds)));
    if (geometry) column(geometry, 'coverOwner', 1, most, Uint16Array);
    if (geometry) bodyList.push(bodies[name] = instanced(geometry, bodyMaterial, 'Ground ad ' + name, true));
  }
  scene.add(group);
  const traffic = movingAds({ scene, material, body: bodyMaterial, lamps: { truck: lamps.indexOf('screen'), bus: lamps.indexOf('board') } });
  for (const made of [group, traffic.group]) await weaveFor(renderer, world.film?.picture, made, scene);

  const shown = new Int32Array(most), slots = new Int32Array(sites.length).fill(-1), bodySlots = new Int32Array(sites.length).fill(-1), ready = new Uint8Array(middles.length), standing = new Array(middles.length);
  const loose = new Float32Array(16), frustum = new THREE.Frustum(), view = new THREE.Matrix4(), toCamera = new THREE.Vector3(), sphere = new THREE.Sphere();
  // 판정에 넘기는 판은 열두 자리를 다시 쓴다.
  const watched = Array.from({ length: maxPanels }, () => ({ board: -1, weight: 0, matrix: new THREE.Matrix4(), size: [0, 0] }));
  const afloat = new Int32Array(mostCloths);
  let floating = 0, seconds = 0, lastUpdate = 0, count = 0, lastVisibility = -Infinity, lastMeasure = 0, measuring = false, watching = 0, seen = -1, atX = Infinity, atZ = Infinity;
  const pageActive = () => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());

  /** 판 행렬 `from[start..]`에 가로·세로를 곱해 묶음의 `slot`번에 쓴다. */
  function write(array, slot, from, start, sx, sy) {
    const at = slot * 16;
    for (let k = 0; k < 4; k++) { array[at + k] = from[start + k] * sx; array[at + 4 + k] = from[start + 4 + k] * sy; array[at + 8 + k] = from[start + 8 + k]; array[at + 12 + k] = from[start + 12 + k]; }
  }
  function place(i, from, start) {
    const [w, h] = sites[i].size, slot = slots[i], body = bodies[bodyNames[i]];
    if (slot < 0) return;
    write(sheafOf(sites[i].kind).mesh.instanceMatrix.array, slot, from, start, w, h);
    if (!body) return;
    const [cw, ch] = canonical[bodyOf(sites[i].kind)];
    write(body.instanceMatrix.array, bodySlots[i], from, start, w / cw, h / ch);
  }
  /** 묶음마다 담은 판을 모두 싸는 구를 다시 잰다. 천은 셰이더가 솟게 하고 흔들므로 `rise`m 만큼 넉넉히 잡는다. */
  function bound(rise) {
    for (const mesh of group.children) mesh.computeBoundingSphere();
    cloths.mesh.boundingSphere.radius += rise;
    if (bodies.balloon) bodies.balloon.boundingSphere.radius += rise;
  }
  /** 떨어지는 판은 담을 때의 구를 벗어난다. 판을 싸는 구 `sphere` 까지 넓힌다. */
  function widen(mesh, slot) {
    mesh.getMatrixAt(slot, view);
    mesh.boundingSphere.union(sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(view));
  }
  /** 카메라 둘레의 판을 묶음에 다시 담는다. */
  function gather(x, z) {
    for (let k = 0; k < count; k++) slots[shown[k]] = bodySlots[shown[k]] = -1;
    for (const { mesh } of sheaves) mesh.count = 0;
    for (const body of bodyList) body.count = 0;
    floating = 0;
    count = field.around(x, z, ready, shown);
    for (let k = 0; k < count; k++) {
      const i = shown[k], site = sites[i], { mesh, room, columns } = sheafOf(site.kind), body = bodies[bodyNames[i]], shape = shapes[i];
      if (mesh.count === room) { field.over++; continue; }
      const slot = slots[i] = mesh.count++, at = slot * 4;
      const owner = world.coverOwner?.(site.tile, site.building) ?? 0;
      columns.owner.array[slot] = owner;
      if (body) { body.geometry.attributes.coverOwner.array[body.count] = owner; bodySlots[i] = body.count++; }
      const [fx, fy] = fitOf(wide(site), formats[formatNames[shape]]), from = site.share ? site.share[0] : 0, to = site.share ? site.share[1] : 1, paint = columns.paint.array, fit = columns.fit.array;
      paint[at] = pictureOf(field.layer[i], shape); paint[at + 1] = lampOf(site.kind); paint[at + 2] = field.state[i] === falling ? 0 : 1; paint[at + 3] = screens.has(site.kind) ? 1 : 0;
      fit[at] = (to - from) * fx; fit[at + 1] = (from - .5) * fx + .5; fit[at + 2] = fy; fit[at + 3] = .5 - .5 * fy;
      if (mesh === cloths.mesh) {
        for (let n = 0; n < 9; n++) beds[Math.floor(n / 3)].array[slot * 3 + n % 3] = site.bed ? site.bed[n] : 0;
        swaying.array[slot * 3] = sway[site.kind]; swaying.array[slot * 3 + 1] = i % 13; swaying.array[slot * 3 + 2] = site.kind === 'balloon' ? 1 : 0;
        if (site.kind === 'balloon') afloat[floating++] = i;
      }
      place(i, field.pose, i * 16);
    }
    let rise = slack;
    for (let k = 0; k < cloths.mesh.count * 3; k++) for (const { array } of beds) rise = Math.max(rise, slack + Math.abs(array[k]));
    bound(rise);
    for (const { mesh, sent } of sheaves) { mesh.visible = mesh.count > 0; for (const attribute of sent) attribute.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true; }
    for (const body of bodyList) { body.visible = body.count > 0; body.geometry.attributes.coverOwner.needsUpdate = body.instanceMatrix.needsUpdate = true; }
    atX = x; atZ = z; seen = field.version;
  }
  /** 지도 조각이 들어섰는지 다시 본다. 이어진 지도는 들어선 조각에서만 그 조각의 자리를 돌려준다. 바뀐 조각이 있으면 참. */
  function look(x, z) {
    let changed = false;
    for (let k = 0; k < middles.length; k++) {
      const [mx, mz] = middles[k];
      let on = 0, stood;
      if (Math.abs(mx - x) < 3000 && Math.abs(mz - z) < 3000) { const { offset, subjects } = world.subjectsAt(mx, mz); if (offset[0] === mx && offset[1] === mz) { on = 1; stood = subjects; } }
      // 닫혔다가 다시 선 조각은 건물의 옅어지는 번호가 바뀐다.
      if (on !== ready[k] || stood !== standing[k]) { ready[k] = on; standing[k] = stood; changed = true; }
    }
    return changed;
  }

  /** 판정 후보: 담긴 판, 시야 안, 판 앞쪽, 화면 몫 1.5%를 채울 수 있는 거리. 화면에 크게 보일 판부터 12장. */
  function candidates(camera) {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    const { x, y, z } = camera.position, facingLeast = Math.cos(THREE.MathUtils.degToRad(limits.angle + 10)), tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), square = 1.21 / (tall * tall * camera.aspect * limits.screen);
    let found = 0;
    for (let k = 0; k < count; k++) {
      const i = shown[k], p = i * 16, [w, h] = sites[i].size, { pose } = field;
      if (field.state[i] || field.counted(i)) continue;
      toCamera.set(x - pose[p + 12], y - pose[p + 13], z - pose[p + 14]);
      const distance = toCamera.lengthSq();
      if (distance > w * h * square) continue;
      const facing = (toCamera.x * pose[p + 8] + toCamera.y * pose[p + 9] + toCamera.z * pose[p + 10]) / Math.sqrt(distance);
      if (facing <= facingLeast) continue;
      sphere.center.set(pose[p + 12], pose[p + 13], pose[p + 14]); sphere.radius = Math.hypot(w, h) / 2;
      if (!frustum.intersectsSphere(sphere)) continue;
      const weight = w * h * facing / distance;
      let at = Math.min(found, maxPanels);
      while (at > 0 && watched[at - 1].weight < weight) at--;
      if (at >= maxPanels) continue;
      // 자리 물건을 옮겨 끼운다. 마지막 자리의 물건을 다시 쓴다.
      const last = Math.min(found, maxPanels - 1), item = watched[last];
      for (let j = last; j > at; j--) watched[j] = watched[j - 1];
      watched[at] = item;
      item.board = i; item.weight = weight; item.size[0] = w; item.size[1] = h; item.matrix.fromArray(pose, p);
      if (isCloth(sites[i].kind)) for (let k = 0; k < 3; k++) item.matrix.elements[12 + k] += pose[p + 8 + k] * lead;
      if (found < maxPanels) found++;
    }
    return found;
  }
  // 앞 판정에서 센 판 가운데 이번 후보에서 빠진 판의 연속 시간을 처음으로 돌린다.
  const before = new Int32Array(maxPanels).fill(-1);
  function forget() {
    for (let k = 0; k < maxPanels; k++) {
      let kept = before[k] < 0;
      for (let j = 0; j < watching && !kept; j++) kept = watched[j].board === before[k];
      if (!kept) field.lost(before[k]);
    }
    for (let k = 0; k < maxPanels; k++) before[k] = k < watching ? watched[k].board : -1;
  }
  function settle(results) {
    measuring = false;
    const now = performance.now(), active = pageActive();
    for (let k = 0; k < watching; k++) {
      const i = watched[k].board, result = results[k];
      if (!field.expose(i, now, result, active)) continue;
      const { id: site, kind, source, basis } = sites[i];
      log.record({ token: field.token(i), advertiser: advertisers[field.layer[i]].id, slot: formatNames[shapes[i]], at: Math.round(now), continuousMs: Math.round(field.held(i, now)), screen: +result.screenShare.toFixed(4), inside: +result.creativeShare.toFixed(3), angle: Math.round(result.angleDegrees), kind, site, source, basis });
    }
  }
  const failed = error => { measuring = false; console.error(error); };

  return {
    field, sites: sites.length, log: log.entries,
    get busy() { return measuring; },
    get shown() { return field.tileIds.filter((_, k) => ready[k]); },
    get drawn() { return { panels: flats.mesh.count, cloths: cloths.mesh.count, ...traffic.drawn, over: field.over, bodies: Object.fromEntries(Object.entries(bodies).map(([kind, mesh]) => [kind, mesh.count])) }; },
    get watched() { const now = performance.now(); return watched.slice(0, watching).map(({ board: i }) => ({ site: sites[i].id, kind: sites[i].kind, token: field.token(i), best: field.held(i, now), done: field.counted(i) })); },
    /** 판 하나의 world 행렬·크기(시험 도구가 카메라를 판 앞에 세울 때 쓴다). */
    board(siteId) { const i = sites.findIndex(site => site.id === siteId); return i < 0 ? undefined : { matrix: [...field.pose.subarray(i * 16, i * 16 + 16)], size: sites[i].size, state: field.state[i] }; },
    /** 그리기 전: 0.4초마다 둘레를 다시 보고, 카메라가 40m 움직였거나 조각·판이 바뀌었으면 다시 담는다. 떨어지는 판은 매번 옮긴다. */
    /** `still`: 게임을 멈췄거나 움직임을 줄였다. 천과 풍선이 제자리에 있다. */
    update(now, camera, still = false) {
      const dt = lastUpdate && !still ? Math.min(.1, (now - lastUpdate) / 1000) : 0;
      lastUpdate = now;
      seconds = (seconds + dt) % 3600;
      fabric.userData.time.value = seconds;
      const { x, z } = camera.position;
      if (now - lastVisibility >= visibilityMs) {
        lastVisibility = now;
        if (look(x, z) || Math.hypot(x - atX, z - atZ) > moved) gather(x, z);
        traffic.look();
      }
      traffic.update(camera.position);
      if (seen !== field.version) gather(x, z);
      if (floating && dt) {
        for (let k = 0; k < floating; k++) if (field.sway(afloat[k], seconds)) place(afloat[k], field.pose, afloat[k] * 16);
        cloths.mesh.instanceMatrix.needsUpdate = bodies.balloon.instanceMatrix.needsUpdate = true;
      }
      if (!field.active.length) return;
      for (let k = 0; k < field.active.length; k++) {
        const item = field.active[k];
        if (slots[item.board] < 0) continue;
        field.fallPose(item, loose);
        place(item.board, loose, 0);
        const body = bodies[bodyNames[item.board]];
        if (body) { body.instanceMatrix.needsUpdate = true; widen(body, bodySlots[item.board]); }
        const { mesh } = sheafOf(sites[item.board].kind);
        mesh.instanceMatrix.needsUpdate = true;
        widen(mesh, slots[item.board]);
      }
    },
    /** 그린 뒤: 200ms마다 후보 판을 지도 깊이와 견줘 노출을 센다. 후보에서 빠진 판은 연속 시간을 처음부터 다시 센다. */
    measure(now, camera, depthTexture) {
      if (measuring || now - lastMeasure < limits.pollMs || !depthTexture || !camera.isPerspectiveCamera) return;
      lastMeasure = now;
      watching = candidates(camera);
      forget();
      if (!watching) return;
      measuring = true;
      id.measure(watched, watching, camera, depthTexture).then(settle, failed);
    },
    /** 가로등이 켜지는 만큼(0~1) 전광판과 조명 광고를 밝힌다. */
    light(level) { for (const { userData } of [material, fabric]) userData.glow.fromArray(lamps.map(name => glow[name][0] + (glow[name][1] - glow[name][0]) * level)); },
    dispose() {
      scene.remove(group);
      traffic.dispose();
      for (const { mesh } of sheaves) { mesh.geometry.dispose(); mesh.dispose(); }
      for (const body of bodyList) { body.geometry.dispose(); body.dispose(); }
      material.dispose(); fabric.dispose(); bodyMaterial.dispose();
    },
  };
}
