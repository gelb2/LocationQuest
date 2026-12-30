// 정본: [카메라와 화면](../../../design/BATTLE-CANON.md#카메라와-화면)
import { BufferAttribute, DataTexture, RedFormat, Vector3, Vector4 } from 'three';
import { touch } from '../gpu-arrays.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { coverRegion, coverSplit } from './cover-split.js';
import { giveFrame, orShared } from './frame-values.js';
import { patchMaterial, screenDither } from './lod.js';
import { drain } from './steps.js';

const samples = 5, interval = .05;
const fadeTime = .2, linger = .12, gone = 255, size = 256;
// 갤럭시의 멈춘 전투에서 꼭짓점마다 그림을 읽으면 한 장이 7ms 넘게 길어졌다. 옅은 건물이 열두 채까지면 번호를 바로 견주고, 넘을 때만 그림에서 읽는다.
const few = 3;
/** 건물 번호표를 이만큼(구간)마다 쉬며 적는다. */
const tagStep = 400;
const sides = [0, -.5, .5, -1, 1];
const occluder = /wall|building|facade|roof|tree|trunk|bark|leav|landmark|tower|shop|sign|lamps?|utility poles|civic/i;
const position = `#include <worldpos_vertex>
  vec4 coverAt = vec4(transformed, 1.);
  #ifdef USE_BATCHING
    coverAt = batchingMatrix * coverAt;
  #endif
  #ifdef USE_INSTANCING
    coverAt = instanceMatrix * coverAt;
  #endif
  coverWorld = (modelMatrix * coverAt).xyz;
  int owner = int(coverOwner);
  coverWhole = 0.;
  if (owner != 0 && coverCount > 0) {
    if (coverCount <= ${few * 4}) for (int i = 0; i < ${few}; ++i) coverWhole += dot(vec4(equal(coverFew[i], vec4(coverOwner))), coverLevels[i]);
    else coverWhole = texelFetch(coverBuildings, ivec2(owner % ${size}, owner / ${size}), 0).r;
    // 다 걷힌 건물은 삼각형을 화면 밖으로 보내 화소를 계산하지 않는다. 그림자는 다른 재질로 그리므로 그대로 남는다.
    if (coverWhole > .999 && coverOn && dot(cameraPosition - coverNow, cameraPosition - coverNow) < 1.) gl_Position = vec4(0., 0., 2., 1.);
  }`;
const discard = `#include <alphatest_fragment>
  if (coverOn && dot(cameraPosition - coverNow, cameraPosition - coverNow) < 1.) {
    if (coverWhole > screenDither()) discard;
    vec3 away = coverWorld - coverNow;
    // Fragments well past the tank cannot obscure it.
    vec3 current = coverAim[0] - coverEye[0], local = coverWorld - coverEye[0];
    vec3 gap = cross(current, local);
    if (dot(away, away) < coverRadius2 && dot(gap, gap) < 196. * dot(current, current)) {
      float cover = 0.;
      for (int i = 0; i < ${samples}; ++i) {
        vec3 arm = coverAim[i] - coverEye[i], from = coverWorld - coverEye[i];
        float at = dot(from, arm) / max(1., dot(arm, arm));
        if (at > -.15 && at < 1.05) {
          vec3 off = from - arm * clamp(at, 0., 1.);
          cover += 1. - smoothstep(12., 30., dot(off, off));
        }
      }
      if (cover * ${1 / samples} > screenDither()) discard;
    }
  }`;

function blockers(eye, tank, cell, point, hit) {
  const dx = tank.x - eye.x, dz = tank.z - eye.z, length = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(length / 2.5));
  const sideX = length ? dz / length : 1, sideZ = length ? -dx / length : 0;
  for (let i = 0; i <= steps; i++) {
    const along = i / steps, x = eye.x + dx * along, z = eye.z + dz * along;
    const y = eye.y + (tank.y + 1.8 - eye.y) * along, width = 7 - 3 * along;
    // Include the roof under the near plane even when the centre of the view passes over it.
    const below = i < 4 ? 7 : 2;
    for (const side of sides) {
      point[0] = x + sideX * width * side; point[1] = z + sideZ * width * side;
      for (const house of cell(point[0], point[1])) {
        if (house.isDeck || house.state !== 'intact') continue;
        const owner = house.tile?.coverOwners?.get(house.id);
        if (owner && y + 2 >= house.baseY &&
            y - below <= house.baseY + house.h && containsPoint(house, point)) hit(owner, house);
      }
    }
  }
}

/** 한 골조가 기둥과 바닥에 공용으로 쓰는 가림 번호를 전투 준비 중 확보한다. */
export function reserveCover(geometry) {
  geometry.userData.cutSlot = true;
  geometry.setAttribute('coverOwner', new BufferAttribute(new Uint16Array(geometry.attributes.position.count), 1));
  return geometry;
}

export function cameraOcclusion(ground, shells = new Set()) {
  const vector = () => new Vector3(), vectors = () => Array.from({ length: samples }, vector);
  const region = coverRegion();
  const enabled = { value: false }, eye = { value: vectors() }, aim = { value: vectors() };
  const now = { value: vector() }, radius = { value: 0 }, far = vector(), seen = new WeakSet();
  const opacity = new Uint8Array(size * size), until = new Float64Array(opacity.length), levels = new Float32Array(opacity.length);
  // GPU 가 읽고 있는 그림을 고치면 Safari 는 앞 프레임이 모두 끝날 때까지 멈춘다. 같은 값을 읽는 그림 네 장을 돌려 쓴다.
  const pictures = Array.from({ length: 4 }, () => new DataTexture(opacity, size, size, RedFormat)), images = { value: pictures[0] };
  pictures[0].needsUpdate = true;
  const count = { value: 0 }, vectors4 = () => Array.from({ length: few }, () => new Vector4()), names = { value: vectors4() }, faints = { value: vectors4() };
  giveFrame({ coverNow: now, coverRadius2: radius, coverEye: eye, coverAim: aim, coverFew: names, coverLevels: faints });
  /** 지금 옅은 건물의 번호와 옅은 정도를 셰이더에 적는다. */
  function list() {
    count.value = active.size;
    if (active.size > few * 4) return;
    let at = 0;
    for (const owner of active) { names.value[at >> 2].setComponent(at & 3, owner); faints.value[at >> 2].setComponent(at++ & 3, opacity[owner] / 255); }
    for (; at < few * 4; at++) { names.value[at >> 2].setComponent(at & 3, 0); faints.value[at >> 2].setComponent(at & 3, 0); }
  }
  let turn = 0, stale = false;
  function send() {
    if (!stale) return;
    stale = false;
    turn = (turn + 1) % pictures.length;
    images.value = pictures[turn];
    images.value.needsUpdate = true;
  }
  const active = new Set(), free = [], point = [0, 0];
  let at = 0, last = -Infinity, updated = -Infinity, seenUntil = 0, next = 1;
  const homes = new Map(), hit = (owner, house) => { until[owner] = seenUntil; active.add(owner); homes.set(owner, house); };
  let split;
  function ownerOf(tile, id) {
    const owners = tile.coverOwners ??= new Map();
    let owner = owners.get(id);
    if (!owner) {
      owner = free.pop() ?? (next < opacity.length ? next++ : 0);
      if (owner) owners.set(id, owner);
    }
    return owner;
  }
  // 큰 묶음을 구역으로 나눈 조각들은 버텍스와 건물 구간을 함께 쓴다. 번호표도 한 벌만 만든다.
  const tagged = new WeakMap();
  function* tagSteps(mesh, tile, id) {
    const { geometry } = mesh, spans = geometry.userData.owners;
    // 절단 조각은 같은 버퍼를 다른 건물에 돌려 주므로 이번에 그릴 구간만 다시 표시한다.
    if (geometry.userData.cutSlot && id !== undefined) {
      const attr = geometry.attributes.coverOwner, { start } = geometry.drawRange;
      const count = Math.min(geometry.drawRange.count, attr.count - start);
      attr.array.fill(ownerOf(tile, id), start, start + count);
      touch(attr, start, count);
      return;
    }
    if ((!spans && id === undefined) || geometry.attributes.coverOwner) return;
    const same = spans && tagged.get(spans);
    if (same?.at === geometry.attributes.position) { geometry.setAttribute('coverOwner', same.owners); return; }
    const owners = new Uint16Array(geometry.attributes.position.count);
    let since = 0;
    for (const [key, start, count] of spans ?? [[id, 0, owners.length]]) {
      owners.fill(ownerOf(tile, key), start, start + count);
      if (++since % tagStep === 0) yield;
    }
    geometry.setAttribute('coverOwner', new BufferAttribute(owners, 1));
    if (spans) tagged.set(spans, { at: geometry.attributes.position, owners: geometry.attributes.coverOwner });
  }
  function patch(material) {
    if (!material || material.isShaderMaterial || seen.has(material)) return;
    seen.add(material);
    (material.defaultAttributeValues ??= {}).coverOwner = [0];
    // 외벽 재질의 사본은 원본에 붙은 처리를 그대로 갖고 온다. 두 번 붙이면 셰이더 선언이 겹쳐 컴파일되지 않는다.
    // 그 뒤에 거리·눈 처리가 덧붙은 사본도 있어 이름 전체에서 찾는다.
    if (material.customProgramCacheKey().includes('|battle-cover')) return;
    patchMaterial(material, 'battle-cover', shader => {
      Object.assign(shader.uniforms, { coverOn: enabled, coverNow: now, coverRadius2: radius, coverEye: eye, coverAim: aim, coverBuildings: images, coverCount: count, coverFew: names, coverLevels: faints });
      shader.vertexShader = `attribute float coverOwner; uniform sampler2D coverBuildings; uniform int coverCount; uniform bool coverOn; flat varying float coverWhole; varying vec3 coverWorld;\n`
        + shader.vertexShader.replace('#include <common>', orShared(`uniform vec4 coverFew[${few}], coverLevels[${few}]; uniform vec3 coverNow;`)).replace('#include <worldpos_vertex>', position);
      const dither = shader.fragmentShader.includes('float screenDither()') ? '' : screenDither;
      shader.fragmentShader = `uniform bool coverOn; flat varying float coverWhole; varying vec3 coverWorld;\n${dither}\n`
        + shader.fragmentShader.replace('#include <common>', orShared(`uniform float coverRadius2; uniform vec3 coverNow, coverEye[${samples}], coverAim[${samples}];`)).replace('#include <alphatest_fragment>', material === ground
          ? '#include <alphatest_fragment>\nif (coverOn && coverWhole > screenDither() && distance(cameraPosition, coverNow) < 1.) discard;' : discard);
    });
  }
  patch(ground);
  for (const material of shells) patch(material);
  /** 전차를 가릴 수 있는 재질들. 땅은 건물의 기초만, 나머지는 건물이거나 이미 처리했거나 이름이 가리개인 것만이다. */
  function* covering(object, force, house) {
    const foundation = object.userData.part === 'foundation' || object.name === 'Building foundations';
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material || material.isShaderMaterial || (material === ground ? !foundation && house === undefined
        : house === undefined && !force && !shells.has(material) && !seen.has(material) && !occluder.test(object.name + ' ' + material.name))) continue;
      yield material;
    }
  }
  /** 조각의 부분이 다 만들어지면 건물 번호표를 붙이기 전에 나누어 적어 둔다. 붙이는 장에 한꺼번에 적으면 갤럭시에서 3~7ms가 걸린다. */
  function* ownSteps(root, tile) {
    const meshes = [];
    root.traverse(object => { if (object.isMesh && object.geometry.userData.owners) meshes.push(object); });
    for (const mesh of meshes) if (!covering(mesh, false, mesh.userData.house).next().done) yield* tagSteps(mesh, tile, mesh.userData.house);
  }
  function add(root, force = false, tile, id) {
    root.traverse(object => {
      if (!object.isMesh) return;
      const house = id ?? object.userData.house;
      // 명소와 한옥 모형은 무너질 때 같은 재질로 잘린다. 그때 셰이더를 새로 엮지 않도록 들어올 때 고친다.
      if (object.geometry.userData.whole) for (const material of [object.material].flat()) if (material !== ground) patch(material);
      let covered = false;
      for (const material of covering(object, force, house)) { covered = true; patch(material); }
      if (covered && tile) drain(tagSteps(object, tile, house));
      if (covered) split?.add(object, tile);
    });
  }
  return {
    add, ownSteps, owner: ownerOf, region,
    /** 옅어지지 않는 건물을 버리는 명령이 없는 재질로 그린다. `scene` 을 그리는 카메라마다 부른다. */
    split(scene, sender) {
      split = coverSplit(region, camera => {
        const e = camera.matrixWorld.elements, { x, y, z } = now.value;
        return enabled.value && (e[12] - x) ** 2 + (e[13] - y) ** 2 + (e[14] - z) ** 2 < 1.01;
      }, sender);
      scene.add(split.group);
      scene.onBeforeRender = (_, drawn, camera) => split.before(drawn, camera);
      scene.onAfterRender = split.after;
      return split;
    },
    /** 전투 중에 가리개가 될 재질을 로딩 때 미리 고친다. 처음 무너진 건물에서 셰이더를 다시 엮지 않는다. */
    prepare(materials) { for (const material of materials) patch(material); },
    release(tile) {
      split?.release(tile);
      if (!tile.coverOwners) return;
      for (const owner of tile.coverOwners.values()) {
        if (opacity[owner]) { opacity[owner] = 0; stale = true; }
        levels[owner] = 0; active.delete(owner); homes.delete(owner); free.push(owner);
      }
      tile.coverOwners.clear();
      list();
      send();
    },
    releaseGroup(root) {
      split?.remove(root);
    },
    dispose() { for (const picture of pictures) picture.dispose(); },
    frame(camera, target, time, tank, cell) {
      split?.restore();
      look(camera, target, time, tank, cell);
      region.clear();
      if (!camera) return;
      for (const owner of active) { const home = homes.get(owner); if (home) region.house(home); else region.everywhere(); }
      for (let i = 0; i < samples; i++) region.sight(eye.value[i], aim.value[i]);
    },
  };
  function look(camera, target, time, tank, cell) {
    enabled.value = Boolean(camera);
    if (!camera) { last = updated = -Infinity; return; }
    if (time < updated) {
      // 시계가 되돌아가면 앞 시각에 적은 것을 버린다. 두면 그 시각이 다시 올 때까지 옛 시선에 머문다.
      last = updated = -Infinity;
      for (const owner of active) until[owner] = -Infinity;
    }
    now.value.copy(camera.position);
    const reach = camera.position.distanceTo(target);
    radius.value = (reach + 21) ** 2;
    if (tank && cell) {
      if (time - last >= interval) {
        seenUntil = time + linger;
        blockers(camera.position, tank, cell, point, hit);
      }
      const change = gone * Math.min(1, (time - updated) / fadeTime);
      updated = time;
      for (const owner of active) {
        const level = levels[owner] = time <= until[owner] ? Math.min(gone, levels[owner] + change) : Math.max(0, levels[owner] - change);
        const byte = Math.round(level);
        if (opacity[owner] !== byte) { opacity[owner] = byte; stale = true; }
        if (!level) { active.delete(owner); homes.delete(owner); }
      }
      list();
      send();
    }
    if (time - last < interval) return;
    // Keep each recent sightline for 0.2 seconds while the new sightline comes into view.
    far.subVectors(target, camera.position).multiplyScalar(1 + 9 / Math.max(1, reach)).add(camera.position);
    if (time - last >= interval * samples) {
      for (let i = 0; i < samples; i++) { eye.value[i].copy(camera.position); aim.value[i].copy(far); }
    } else {
      const steps = Math.floor((time - last) / interval);
      for (let i = 0; i < steps; i++) {
        at = (at + 1) % samples;
        eye.value[at].copy(camera.position);
        aim.value[at].copy(far);
      }
    }
    last = last === -Infinity || time - last >= interval * samples ? time : last + Math.floor((time - last) / interval) * interval;
  }
}
