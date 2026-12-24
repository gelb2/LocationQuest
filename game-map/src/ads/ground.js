// 정본: [지상 광고판 모형](../../../SKY-ADS-CANON.md#지상-광고판-모형)
// 서울 지도의 지상 광고판과 전광판을 인스턴스 묶음으로 그린다. 광고 면은 종류와 상관없이 묶음 하나, 몸체는 종류마다 묶음 하나다.
// 카메라 둘레의 판만 묶음에 담는다. 밤(가로등이 켜질 때)에는 전광판과 쉘터 광고가 빛난다. 노출은 하늘 광고와 같은 판정·같은 기준으로 센다.
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { artSheets, fitOf, nearestArt } from './art.js';
import { boardField, falling } from './boards.js';
import { groundArt, groundSlot } from './catalog.js';
import { limits } from './exposure.js';
import { boardPieces, canonical, ledPitch, pieceColor, screens } from './ground-parts.js';
import { maxPanels } from './id-pass.js';
import { readTile } from './sites.js';

// 빛: 낮에도 전광판은 스스로 빛나고, 밤에는 더 밝다. 인쇄 광고판·광고탑은 밤에 조명을 받고, 쉘터 광고 상자는 뒤에서 비춘다.
export const glow = { screen: [.55, 1.5], pole: [.55, 1.5], board: [0, .55], column: [0, .6], shelter: [.12, .9] };
const lamps = ['screen', 'board', 'column', 'shelter'];
/** 자리 종류마다 빛 묶음의 번호. */
export const lampOf = kind => Math.max(0, lamps.indexOf(groundSlot[kind]));
/** 같은 모양의 몸체를 함께 쓰는 종류. */
export const bodyOf = kind => ({ 'roof-board': 'roof-screen', 'pole-board': 'pole-screen' })[kind] ?? kind;
/** 한 번에 담는 판의 수. 서울에서 가장 붐비는 자리의 판은 140면이다. */
export const most = 256;
const visibilityMs = 400, moved = 40;

/** 화면 몫 1.5%를 채울 수 있는 가장 먼 거리(정면). 세로 시야각과 화면 비율로 화면 면적을 잰다. */
export function farthestCounted([w, h], camera, screen = limits.screen) {
  const tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return Math.sqrt(w * h / (tall * tall * camera.aspect * screen));
}

/** 광고 면의 재질. 그림 배열에서 판마다 한 장을 고르고 전광판의 픽셀 격자와 빛을 더한다. */
export function panelMaterial(sheets) {
  const uniforms = { adSheets: { value: sheets }, adGlow: { value: new THREE.Vector4(...lamps.map(name => glow[name][0])) } };
  const material = new THREE.MeshStandardMaterial({ name: 'Ground ad panels', emissive: '#ffffff', roughness: .6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  material.userData.glow = uniforms.adGlow.value;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    // aPanel: 그림 층, 빛 묶음, 켜짐(떨어지는 판은 0), 전광판인가. aFit: 그림 좌표의 곱과 더하기.
    shader.vertexShader = `attribute vec4 aPanel; attribute vec4 aFit; uniform vec4 adGlow; varying vec3 vArt; varying vec2 vLed; varying vec3 vLamp;
${shader.vertexShader}`.replace('#include <uv_vertex>', `#include <uv_vertex>
  vArt = vec3(uv.x * aFit.x + aFit.y, uv.y * aFit.z + aFit.w, aPanel.x);
  vLed = uv * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)) / ${ledPitch.toFixed(3)};
  vLamp = vec3(adGlow[int(aPanel.y + .5)] * aPanel.z, aPanel.z, aPanel.w);`);
    // 전광판의 픽셀 격자: 8cm마다 어두운 틈. 틈이 화면 픽셀보다 좁아지면 고른 어둠으로 바꾼다.
    shader.fragmentShader = `uniform sampler2DArray adSheets; varying vec3 vArt; varying vec2 vLed; varying vec3 vLamp;
${shader.fragmentShader}`.replace('#include <map_fragment>', `vec2 ledCell = fract(vLed), ledStep = fwidth(vLed);
  float ledGap = mix(.588 * (1. - step(.125, ledCell.x) * step(.125, ledCell.y)), .138, clamp(max(ledStep.x, ledStep.y) * 5. - .5, 0., 1.));
  vec3 adArt = texture(adSheets, vArt).rgb * (1. - ledGap * vLamp.z);
  diffuseColor.rgb *= adArt * mix(.25, 1., vLamp.y);`)
      // 전광판 앞면은 빛을 고르게 흩는 검은 차광 갓이다. 매끈하면 기둥을 감싼 화면의 조각 하나만 햇빛에 하얗게 번쩍인다.
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(.6, .9, vLamp.z);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= adArt * vLamp.x;');
  };
  return material;
}

/** 종류 하나의 몸체(광고 면 말고 전부)를 기준 크기로 깎아 한 도형으로 합친다. */
export function bodyGeometry(kind) {
  const color = new THREE.Color(), parts = [];
  for (const { piece, geometry } of boardPieces(kind, canonical[kind])) {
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
export async function prepareGroundAds({ renderer, scene, base, world, signal, id, log, slice = async work => work() }) {
  const response = await fetchAgain(base + 'ads/seoul-ground-sites.json', { signal });
  if (!response.ok) throw new Error('지상 광고판 자리를 받지 못했습니다');
  const file = await response.json(), sites = [], tiles = Object.keys(file.tiles), arts = groundArt(base);
  for (let i = 0; i < tiles.length; i += 40) await slice(() => { for (const tile of tiles.slice(i, i + 40)) readTile(file, tile, sites); });
  // 여러 벽을 감싼 전광판 조각은 판 전체의 비율로 그림을 고른다.
  const wide = site => site.size[0] / (site.share ? site.share[1] - site.share[0] : 1) / site.size[1];
  const field = boardField(sites, tile => world.frame.middle(tile), site => nearestArt(wide(site), arts), { later: true });
  for (let i = 0; i < sites.length; i += 1500) await slice(() => field.lay(i, i + 1500));
  if (!sites.length) field.lay();
  const middles = field.tileIds.map(tile => world.frame.middle(tile));
  const sheets = await artSheets(arts, Math.min(4, renderer.capabilities.getMaxAnisotropy()), slice);
  await slice(() => renderer.initTexture(sheets));
  sheets.image.data = null;

  const group = new THREE.Group(), material = panelMaterial(sheets), bodyMaterial = new THREE.MeshStandardMaterial({ name: 'Ground ad bodies', vertexColors: true, roughness: .55, metalness: .35 });
  group.name = 'Ground ads';
  group.matrixAutoUpdate = false;
  const instanced = (geometry, paint, name, cast) => {
    const mesh = new THREE.InstancedMesh(geometry, paint, most);
    mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.castShadow = cast; mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  const panel = new THREE.PlaneGeometry(1, 1), paint = new Float32Array(most * 4), fit = new Float32Array(most * 4);
  // 전차를 가리는 건물이 옅어지면 거기 달린 판도 함께 옅어진다.
  world.cover?.prepare([material, bodyMaterial]);
  const paintAttribute = new THREE.InstancedBufferAttribute(paint, 4).setUsage(THREE.DynamicDrawUsage), fitAttribute = new THREE.InstancedBufferAttribute(fit, 4).setUsage(THREE.DynamicDrawUsage);
  panel.setAttribute('aPanel', paintAttribute);
  panel.setAttribute('aFit', fitAttribute);
  const owners = geometry => { const attribute = new THREE.InstancedBufferAttribute(new Uint16Array(most), 1).setUsage(THREE.DynamicDrawUsage); geometry.setAttribute('coverOwner', attribute); return attribute; };
  const panelOwner = owners(panel);
  const panels = instanced(panel, material, 'Ground ad panels', false), bodies = {}, bodyList = [];
  for (const kind of new Set(sites.map(site => bodyOf(site.kind)))) {
    const geometry = await slice(() => bodyGeometry(kind));
    if (geometry) owners(geometry);
    if (geometry) bodyList.push(bodies[kind] = instanced(geometry, bodyMaterial, 'Ground ad ' + kind, true));
  }
  scene.add(group);
  if (renderer.compileAsync) await renderer.compileAsync(group, new THREE.PerspectiveCamera(57, 1, .8, 9500), scene);

  const shown = new Int32Array(most), slots = new Int32Array(sites.length).fill(-1), bodySlots = new Int32Array(sites.length).fill(-1), ready = new Uint8Array(middles.length), standing = new Array(middles.length);
  const loose = new Float32Array(16), frustum = new THREE.Frustum(), view = new THREE.Matrix4(), toCamera = new THREE.Vector3(), sphere = new THREE.Sphere();
  // 판정에 넘기는 판은 열두 자리를 다시 쓴다.
  const watched = Array.from({ length: maxPanels }, () => ({ board: -1, weight: 0, matrix: new THREE.Matrix4(), size: [0, 0] }));
  let count = 0, lastVisibility = -Infinity, lastMeasure = 0, measuring = false, watching = 0, seen = -1, atX = Infinity, atZ = Infinity;
  const pageActive = () => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());

  /** 판 행렬 `from[start..]`에 가로·세로를 곱해 묶음의 `slot`번에 쓴다. */
  function write(array, slot, from, start, sx, sy) {
    const at = slot * 16;
    for (let k = 0; k < 4; k++) { array[at + k] = from[start + k] * sx; array[at + 4 + k] = from[start + 4 + k] * sy; array[at + 8 + k] = from[start + 8 + k]; array[at + 12 + k] = from[start + 12 + k]; }
  }
  function place(i, from, start) {
    const [w, h] = sites[i].size, slot = slots[i], body = bodies[bodyOf(sites[i].kind)];
    write(panels.instanceMatrix.array, slot, from, start, w, h);
    if (!body) return;
    const [cw, ch] = canonical[bodyOf(sites[i].kind)];
    write(body.instanceMatrix.array, bodySlots[i], from, start, w / cw, h / ch);
  }
  /** 카메라 둘레의 판을 묶음에 다시 담는다. */
  function gather(x, z) {
    for (let k = 0; k < count; k++) slots[shown[k]] = bodySlots[shown[k]] = -1;
    for (const body of bodyList) body.count = 0;
    count = field.around(x, z, ready, shown);
    for (let k = 0; k < count; k++) {
      const i = shown[k], site = sites[i], body = bodies[bodyOf(site.kind)], art = arts[field.layer[i]], at = k * 4;
      slots[i] = k;
      const owner = world.coverOwner?.(site.tile, site.building) ?? 0;
      panelOwner.array[k] = owner;
      if (body) { body.geometry.attributes.coverOwner.array[body.count] = owner; bodySlots[i] = body.count++; }
      const [fx, fy] = fitOf(wide(site), art.aspect), from = site.share ? site.share[0] : 0, to = site.share ? site.share[1] : 1;
      paint[at] = field.layer[i]; paint[at + 1] = lampOf(site.kind); paint[at + 2] = field.state[i] === falling ? 0 : 1; paint[at + 3] = screens.has(site.kind) ? 1 : 0;
      fit[at] = (to - from) * fx; fit[at + 1] = (from - .5) * fx + .5; fit[at + 2] = fy; fit[at + 3] = .5 - .5 * fy;
      place(i, field.pose, i * 16);
    }
    panels.count = count;
    panels.visible = count > 0;
    panelOwner.needsUpdate = paintAttribute.needsUpdate = fitAttribute.needsUpdate = panels.instanceMatrix.needsUpdate = true;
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
      log.record({ token: field.token(i), slot: groundSlot[kind], at: Math.round(now), continuousMs: Math.round(field.held(i, now)), screen: +result.screenShare.toFixed(4), inside: +result.creativeShare.toFixed(3), angle: Math.round(result.angleDegrees), kind, site, source, basis });
    }
  }
  const failed = error => { measuring = false; console.error(error); };

  return {
    field, sites: sites.length, log: log.entries,
    get busy() { return measuring; },
    get shown() { return field.tileIds.filter((_, k) => ready[k]); },
    get drawn() { return { panels: count, over: field.over, bodies: Object.fromEntries(Object.entries(bodies).map(([kind, mesh]) => [kind, mesh.count])) }; },
    get watched() { const now = performance.now(); return watched.slice(0, watching).map(({ board: i }) => ({ site: sites[i].id, kind: sites[i].kind, token: field.token(i), best: field.held(i, now), done: field.counted(i) })); },
    /** 판 하나의 world 행렬·크기(시험 도구가 카메라를 판 앞에 세울 때 쓴다). */
    board(siteId) { const i = sites.findIndex(site => site.id === siteId); return i < 0 ? undefined : { matrix: [...field.pose.subarray(i * 16, i * 16 + 16)], size: sites[i].size, state: field.state[i] }; },
    /** 그리기 전: 0.4초마다 둘레를 다시 보고, 카메라가 40m 움직였거나 조각·판이 바뀌었으면 다시 담는다. 떨어지는 판은 매번 옮긴다. */
    update(now, camera) {
      const { x, z } = camera.position;
      if (now - lastVisibility >= visibilityMs) {
        lastVisibility = now;
        if (look(x, z) || Math.hypot(x - atX, z - atZ) > moved) gather(x, z);
      }
      if (seen !== field.version) gather(x, z);
      if (!field.active.length) return;
      for (let k = 0; k < field.active.length; k++) {
        const item = field.active[k];
        if (slots[item.board] < 0) continue;
        field.fallPose(item, loose);
        place(item.board, loose, 0);
        const body = bodies[bodyOf(sites[item.board].kind)];
        if (body) body.instanceMatrix.needsUpdate = true;
        panels.instanceMatrix.needsUpdate = true;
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
    light(level) { material.userData.glow.fromArray(lamps.map(name => glow[name][0] + (glow[name][1] - glow[name][0]) * level)); },
    dispose() {
      scene.remove(group);
      panels.dispose();
      for (const body of bodyList) { body.geometry.dispose(); body.dispose(); }
      panel.dispose(); material.dispose(); bodyMaterial.dispose(); sheets.dispose();
    },
  };
}
