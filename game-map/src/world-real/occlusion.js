// 정본: [카메라와 화면](../../../game-mode/README.md#카메라와-화면)
import { BufferAttribute, DataTexture, RedFormat, Vector3 } from 'three';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { patchMaterial, screenDither } from './lod.js';

const samples = 5, interval = .05;
const fadeTime = .2, linger = .12, faint = 249, size = 256;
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
  coverWhole = owner == 0 ? 0. : texelFetch(coverBuildings, ivec2(owner % ${size}, owner / ${size}), 0).r;`;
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
            y - below <= house.baseY + house.h && containsPoint(house, point)) hit(owner);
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
  const enabled = { value: false }, eye = { value: vectors() }, aim = { value: vectors() };
  const now = { value: vector() }, radius = { value: 0 }, far = vector(), seen = new WeakSet();
  const opacity = new Uint8Array(size * size), until = new Float64Array(opacity.length), levels = new Float32Array(opacity.length);
  const texture = new DataTexture(opacity, size, size, RedFormat), images = { value: texture };
  texture.needsUpdate = true;
  const active = new Set(), free = [], point = [0, 0];
  let at = 0, last = -Infinity, updated = -Infinity, seenUntil = 0, next = 1;
  const hit = owner => { until[owner] = seenUntil; active.add(owner); };
  function ownerOf(tile, id) {
    const owners = tile.coverOwners ??= new Map();
    let owner = owners.get(id);
    if (!owner) {
      owner = free.pop() ?? (next < opacity.length ? next++ : 0);
      if (owner) owners.set(id, owner);
    }
    return owner;
  }
  function tag(mesh, tile, id) {
    const { geometry } = mesh, spans = geometry.userData.owners;
    // 절단 조각은 같은 버퍼를 다른 건물에 돌려 주므로 이번에 그릴 구간만 다시 표시한다.
    if (geometry.userData.cutSlot && id !== undefined) {
      const attr = geometry.attributes.coverOwner, { start } = geometry.drawRange;
      const count = Math.min(geometry.drawRange.count, attr.count - start);
      attr.array.fill(ownerOf(tile, id), start, start + count);
      attr.clearUpdateRanges();
      attr.addUpdateRange(start, count);
      attr.needsUpdate = true;
      return;
    }
    if ((!spans && id === undefined) || geometry.attributes.coverOwner) return;
    const owners = new Uint16Array(geometry.attributes.position.count);
    for (const [key, start, count] of spans ?? [[id, 0, owners.length]]) owners.fill(ownerOf(tile, key), start, start + count);
    geometry.setAttribute('coverOwner', new BufferAttribute(owners, 1));
  }
  function patch(material) {
    if (!material || material.isShaderMaterial || seen.has(material)) return;
    seen.add(material);
    (material.defaultAttributeValues ??= {}).coverOwner = [0];
    patchMaterial(material, 'battle-cover', shader => {
      Object.assign(shader.uniforms, { coverOn: enabled, coverNow: now, coverRadius2: radius, coverEye: eye, coverAim: aim, coverBuildings: images });
      shader.vertexShader = 'attribute float coverOwner; uniform sampler2D coverBuildings; flat varying float coverWhole; varying vec3 coverWorld;\n'
        + shader.vertexShader.replace('#include <worldpos_vertex>', position);
      const dither = shader.fragmentShader.includes('float screenDither()') ? '' : screenDither;
      shader.fragmentShader = `uniform bool coverOn; uniform float coverRadius2; uniform vec3 coverNow, coverEye[${samples}], coverAim[${samples}]; flat varying float coverWhole; varying vec3 coverWorld;\n${dither}\n`
        + shader.fragmentShader.replace('#include <alphatest_fragment>', material === ground
          ? '#include <alphatest_fragment>\nif (coverOn && coverWhole > screenDither() && distance(cameraPosition, coverNow) < 1.) discard;' : discard);
    });
  }
  patch(ground);
  for (const material of shells) patch(material);
  function add(root, force = false, tile, id) {
    root.traverse(object => {
      if (!object.isMesh) return;
      const house = id ?? object.userData.house;
      const foundation = object.userData.part === 'foundation' || object.name === 'Building foundations';
      let covered = false;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!material || material.isShaderMaterial || (material === ground ? !foundation && house === undefined
          : house === undefined && !force && !shells.has(material) && !seen.has(material) && !occluder.test(object.name + ' ' + material.name))) continue;
        covered = true;
        patch(material);
      }
      if (covered && tile) tag(object, tile, house);
    });
  }
  return {
    add,
    release(tile) {
      if (!tile.coverOwners) return;
      for (const owner of tile.coverOwners.values()) {
        if (opacity[owner]) { opacity[owner] = 0; texture.needsUpdate = true; }
        levels[owner] = 0; active.delete(owner); free.push(owner);
      }
      tile.coverOwners.clear();
    },
    dispose() { texture.dispose(); },
    frame(camera, target, time, tank, cell) {
      enabled.value = Boolean(camera);
      if (!camera) { last = updated = -Infinity; return; }
      now.value.copy(camera.position);
      const reach = camera.position.distanceTo(target);
      radius.value = (reach + 21) ** 2;
      if (tank && cell) {
        if (time - last >= interval) {
          seenUntil = time + linger;
          blockers(camera.position, tank, cell, point, hit);
        }
        const change = faint * Math.min(1, (time - updated) / fadeTime);
        updated = time;
        for (const owner of active) {
          const level = levels[owner] = time <= until[owner] ? Math.min(faint, levels[owner] + change) : Math.max(0, levels[owner] - change);
          const byte = Math.round(level);
          if (opacity[owner] !== byte) { opacity[owner] = byte; texture.needsUpdate = true; }
          if (!level) active.delete(owner);
        }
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
    },
  };
}
