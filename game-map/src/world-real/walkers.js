// 정본: [걷는 사람](../../../design/GRAPHICS-RENDERING-CANON.md#걷는-사람)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { areaIndex } from '../mapped/area-index.js';
import { aside } from '../mapped/aside.js';
import { walkLines } from '../mapped/walk-lines.js';
import { detailLayer } from './detail-range.js';

const skin = '#c79a7c', hair = '#231d1a', trousers = '#2b3038', shoes = '#d8d6cf';
const clothes = ['#d9d6cc', '#2f3b52', '#8c2f2b', '#4f6b57', '#c2a15a', '#1f2226', '#7c8fa6', '#b7b0a2', '#5a4a6b'];
/** 멀리서도 윤곽이 다른 네 차림: 짧은 겉옷, 긴 외투, 치마와 긴 머리, 배낭. */
const looks = ['short', 'coat', 'skirt', 'pack'];

/** 한 사람. `swing`은 팔다리를 관절에서 흔들고 `paint`는 그 사람의 옷 색을 받는 몫이다. `close`는 25m 안에서 쓰는 촘촘한 모형이다. */
function figure(look, close) {
  const pieces = [];
  const part = (geometry, hex, { swing = 0, joint = 0, paint = 0, clear = 1 } = {}) => {
    const count = geometry.attributes.position.count, tone = new THREE.Color(hex).toArray();
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, (_, i) => [...tone, typeof clear === 'function' ? clear(i) : clear]).flat(), 4));
    geometry.setAttribute('limb', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [swing, joint, paint]).flat(), 3));
    pieces.push(geometry);
  };
  /** [반지름, 높이]의 윤곽을 돌려 만든다. 먼 모형은 `rough` 번째 점만 쓴다. */
  const turned = (outline, sides, rough, [deep, wide] = [1, 1], [x, z] = [0, 0]) =>
    new THREE.LatheGeometry((close ? outline : rough.map(i => outline[i])).map(([r, y]) => new THREE.Vector2(r, y)), sides).scale(deep, 1, wide).translate(x, 0, z);
  const ball = (size, at, [wide, tall]) => new THREE.SphereGeometry(.5, wide, tall).scale(...size).translate(...at);
  const long = look === 'coat', skirt = look === 'skirt', stride = skirt ? .26 : long ? .3 : .5;
  for (const side of [-1, 1]) {
    const leg = { swing: side * stride, joint: .88 }, arm = { swing: -side * stride * .8, joint: 1.36 };
    part(turned([[0, .06], [.046, .07], [.056, .30], [.058, .46], [.074, .66], [.078, .84], [.05, .92]], close ? 8 : 5, [1, 3, 5], [1, 1], [0, side * .088]), skirt ? skin : trousers, { ...leg, paint: skirt ? 0 : .12 });
    part(ball([.27, .11, .105], [.045, .055, side * .09], close ? [8, 5] : [5, 3]), shoes, leg);
    // 소매 위쪽은 안으로 휘어 어깨선을 따라 몸통 속으로 들어간다. 팔꿈치 아래는 앞으로 조금 굽는다.
    const sleeve = turned([[0, .82], [.040, .83], [.045, .97], [.054, 1.12], [.062, 1.24], [.062, 1.32], [.052, 1.385], [0, 1.43]], close ? 8 : 5, [0, 1, 3, 5, 7], [1, 1], [0, side * .196]), hand = ball([.085, .11, .06], [0, .80, side * .196], close ? [6, 4] : [4, 2]);
    for (const { attributes: { position } } of [sleeve, hand]) for (let i = 0; i < position.count; i++) {
      const y = position.getY(i), fall = 1.34 - y, bend = Math.max(0, y - 1.22);
      position.setX(i, position.getX(i) + Math.max(0, 1.10 - y) * .3);
      position.setZ(i, position.getZ(i) + side * (Math.max(0, fall) * .09 - bend * bend * 3.2));
    }
    part(sleeve, '#fff', { ...arm, paint: 1 });
    part(hand, skin, arm);
  }
  const shoulders = [[.176, 1.22], [.186, 1.31], [.172, 1.375], [.112, 1.43], [.066, 1.475], [0, 1.50]];
  const hem = long ? [[0, .50], [.215, .50], [.190, .72], [.166, .92], [.150, 1.06]]
    : skirt ? [[0, .94], [.138, .94], [.143, .98], [.147, 1.02], [.152, 1.08]] : [[0, .82], [.162, .82], [.170, .90], [.156, 1.00], [.152, 1.08]];
  const body = turned([...hem, ...shoulders], close ? 14 : 7, [1, 4, 6, 8, 10], [.66, 1.10]), { position } = body.attributes;
  // 아랫단은 앞뒤로 두꺼워 내디딘 다리가 옷을 뚫지 않는다.
  for (let i = 0; i < position.count; i++) position.setX(i, position.getX(i) * (1 + Math.max(0, 1.05 - position.getY(i)) * 1.1));
  part(body, '#fff', { paint: 1 });
  if (skirt) part(turned([[.215, .50], [.200, .66], [.182, .82], [.152, 1.00]], close ? 14 : 7, [0, 3], [1, 1.12]), '#2a2833', { paint: .2 });
  if (look === 'pack') {
    const pack = new THREE.CapsuleGeometry(.13, .16, close ? 3 : 1, close ? 10 : 5).scale(.72, 1, 1.12).translate(-.185, 1.16, 0);
    part(pack, '#39424e', { paint: .25 });
  }
  part(turned([[.056, 1.42], [.050, 1.55]], close ? 8 : 4, [0, 1]), skin);
  part(ball([.185, .245, .165], [.018, 1.625, 0], close ? [12, 9] : [6, 4]), skin);
  // 머리카락은 뒤로 기울인 반구라 이마선이 매끈하다.
  part(new THREE.SphereGeometry(.5, close ? 14 : 6, close ? 6 : 3, 0, Math.PI * 2, 0, Math.PI * .54).scale(.232, .262, .196).rotateZ(.5).translate(.004, 1.647, 0), hair);
  if (skirt) part(ball([.13, .36, .185], [-.062, 1.53, 0], close ? [10, 7] : [5, 3]), hair);
  // 발밑의 접촉 그늘. 달리는 차처럼(traffic.js) 가장자리가 옅은 판을 땅에 붙인다. 관절 높이 -1이 이 판을 가리킨다.
  part(new THREE.CircleGeometry(.44, close ? 14 : 7).rotateX(-Math.PI / 2).translate(0, .025, 0), '#05070a', { joint: -1, clear: i => i ? 0 : .72 });
  return mergeGeometries(pieces);
}

const reach = 180, fade = 12, turnRoom = .8, close = 25;
/** 사람이 걷는 선에서 옆으로 벗어나는 가장 먼 거리(m). 쉼터 앞마당의 1.5m가 가장 멀다. */
export const strayed = 2;
// 차림이 나오는 비율. 이름의 차례는 `looks`와 같다.
const figures = [0, 1, 3, 0, 2, 1, 0, 2, 3, 0, 1, 2];
const middleOf = (from, to, share) => from + (to - from) * share;

/** 선을 [x, y, z, 처음부터 잰 거리, 옆으로 벗어나도 되는 거리]의 숫자 배열로 바꾼다. 높이를 미리 재 두어 매 프레임 지면을 묻지 않는다. */
function walkOf(line, ground, { loop = false, plaza = false, room = 1.2 } = {}) {
  const points = new Float32Array(line.length * 5);
  let length = 0, west = Infinity, north = Infinity, east = -Infinity, south = -Infinity, low = Infinity, high = -Infinity;
  line.forEach(([x, z, beside = 9], i) => {
    const y = ground(x, z);
    if (i) length += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
    points.set([x, y, z, length, beside], i * 5);
    west = Math.min(west, x); east = Math.max(east, x); north = Math.min(north, z); south = Math.max(south, z);
    low = Math.min(low, y); high = Math.max(high, y);
  });
  return { points, length, loop, plaza, room, west, north, east, south, low, high, people: [] };
}

// 거리 시설의 반지름(m). 지하철 입구는 커서 자리를 통째로 비운다.
const girth = { utility_pole: .3, hydrant: .3, power_box: .5, bench: 1, traffic_sign: .15, guide_sign: .2 }, entrance = 3.4;
function inTheWay(data, trees, shut) {
  const posts = trees.map(({ x, z }) => [x, z, .3]), closed = [...shut];
  for (const { role, point } of data.street.signals ?? []) {
    if (role === 'subway_entrance') closed.push({ ring: Array.from({ length: 9 }, (_, i) => [point[0] + entrance * Math.cos(i * Math.PI / 4), point[1] + entrance * Math.sin(i * Math.PI / 4)]) });
    else posts.push([point[0], point[1], girth[role] ?? .2]);
  }
  return { posts, shut: closed };
}

/** 거리에 놓은 모형이 사람 키 안에서 차지하는 네모. 사람은 그 안에 들지 않는다. */
export function standingRing(mesh) {
  const shape = mesh.userData.make?.(), placed = new THREE.Matrix4(), at = new THREE.Vector3();
  if (!shape) return;
  mesh.getMatrixAt(0, placed);
  const { position } = shape.attributes;
  let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (y < .15 || y > 2) continue;
    west = Math.min(west, x); east = Math.max(east, x); north = Math.min(north, z); south = Math.max(south, z);
  }
  shape.dispose();
  if (west > east) return;
  return { ring: [[west, north], [east, north], [east, south], [west, south], [west, north]].map(([x, z]) => { at.set(x, 0, z).applyMatrix4(placed); return [at.x, at.z]; }) };
}

/** 한 조각의 걷는 길과 사람. 사람은 꾸밈이고 그 거리의 유동 인구를 나타내지 않는다. */
export function* walkSteps(data, ground, { pavilion, terrain = ground, streets = false, blocked, trees = data.vegetation?.trees.map(({ point: [x, z] }) => ({ x, z })) ?? [], shut = [] } = {}) {
  const walks = [];
  if (streets) {
    const lines = yield* walkLines(data, { blocked, ...inTheWay(data, trees, shut) });
    for (const [index, { line, room }] of lines.entries()) {
      const walk = walkOf(line, ground, { room });
      const count = Math.max(1, Math.round(walk.length / 14));
      for (let one = 0; one < count; one++) {
        const seed = (index * 7919 + one * 104729 + 17) % 9973, start = (one + seed % 89 / 89) * walk.length * 2 / count, speed = 1 + seed % 11 * .045;
        // 오른쪽으로 걸어 마주 오는 사람과 겹치지 않는다. 넓은 보도에서는 셋에 하나가 둘이 나란히 걷는다.
        const wide = Math.min(room, .15 + seed % 7 * .15);
        walk.people.push({ start, speed, wide, seed });
        if (seed % 3 === 0 && room >= .7) walk.people.push({ start: start + .5, speed, wide: wide >= .65 ? wide - .62 : wide + .62, seed: seed + 5 });
      }
      walks.push(walk);
      if (index % 16 === 15) yield;
    }
  } else {
    const footway = areaIndex(data.street.roadSurfaces.filter(shape => shape.role === 'sidewalk'));
    let index = 0;
    for (const road of data.mobility.roads) for (const { path, widthM } of road.middles ?? []) for (const side of [-1, 1]) {
      const line = aside(path, side * (widthM / 2 + 1));
      if (line.filter(([x, z]) => footway(x, z)).length < line.length * .8) continue;
      const walk = walkOf(line, ground);
      if (walk.length <= 22) continue;
      for (let one = 0; one < Math.ceil(walk.length / 60); one++) walk.people.push({ start: one * 41 + index * 17 % 60, speed: 1.05 + (index + one) % 5 * .09, wide: ((index * 3 + one) % 5 - 2) * .16, seed: index * 3 + one });
      walks.push(walk);
      index++;
    }
  }
  if (pavilion) {
    const [x, z] = pavilion.point, floor = (u, v) => terrain(u, v) + .15;
    const loop = walkOf(Array.from({ length: 41 }, (_, i) => [x + 9.1 * Math.cos(i * Math.PI / 20), z + 9.1 * Math.sin(i * Math.PI / 20)]), floor, { loop: true, plaza: true });
    const east = walkOf([[x + 11, z + 5], [x + 16.5, z + 5], [x + 22, z + 5]], floor, { plaza: true });
    for (const wide of [-.4, .4]) {
      for (const start of [0, 17, 38]) loop.people.push({ start, speed: 1.1, wide, seed: start + (wide > 0) });
      for (const start of [1, 12]) east.people.push({ start, speed: .94, wide: 1.1 + wide, seed: start + 3 + (wide > 0) });
    }
    walks.push(loop, east);
  }
  return walks;
}

/** 지도 전체의 걷는 사람을 한 묶음으로 그린다. 눈에서 180m 안이고 화면의 좌우에 드는 사람만 앞자리에 모아, 그 수만큼만 올리고 그린다.
 * 2026-12-25에 서울 762조각의 사람 442,638명을 놓아 세면 180m 원 안의 가장 많은 수는 341명이다. 걸어 옮겨 갈 몫을 더해 자리를 잡았다. */
export function makeCrowd(capacity = 384) {
  // 발밑 그늘의 옅은 가장자리 때문에 투명 재질이다. 몸은 불투명하게 깊이까지 적는다.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, transparent: true }), time = { value: 0 };
  material.name = 'Walkers';
  material.onBeforeCompile = shader => {
    shader.uniforms.stepTime = time;
    // 옷 색의 네 번째 값에 걸음의 때를 싣는다.
    shader.vertexShader = 'attribute vec3 limb; uniform float stepTime;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `vec4 wear = getBatchingColor(getIndirectIndex(gl_DrawID));
      vColor = vec4(mix(color.rgb, wear.rgb, limb.z), color.a);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      float stride = limb.x * sin(stepTime * 6.2 + wear.a);
      vec2 hung = vec2(transformed.x, transformed.y - limb.y);
      if (limb.x != 0.) transformed.xy = vec2(hung.x * cos(stride) - hung.y * sin(stride), hung.x * sin(stride) + hung.y * cos(stride) + limb.y);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n      if (limb.y < 0.) gl_Position.z -= .0004 * gl_Position.w;');
  };
  // 차림 넷의 가까운 모형과 먼 모형을 한 묶음에 담아 드로우콜 하나로 그린다.
  const shapes = [true, false].flatMap(close => looks.map(look => figure(look, close)));
  const mesh = new THREE.BatchedMesh(capacity, shapes.reduce((sum, { attributes }) => sum + attributes.position.count, 0), shapes.reduce((sum, { index }) => sum + index.count, 0), material);
  const kinds = shapes.map(shape => mesh.addGeometry(shape)), tints = clothes.map(hex => new THREE.Color(hex)), triangles = shapes.map(({ index }) => index.count / 3);
  const place = new THREE.Matrix4(), cells = place.elements, wear = new THREE.Vector4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < capacity; i++) { mesh.addInstance(kinds[looks.length]); mesh.setMatrixAt(i, hidden); mesh.setColorAt(i, wear.set(1, 1, 1, 0)); if (i) mesh.setVisibleAt(i, false); }
  for (const shape of shapes) shape.dispose();
  mesh.perObjectFrustumCulled = mesh.sortObjects = false;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.name = 'Walkers';
  mesh.receiveShadow = true;
  mesh.layers.set(detailLayer);
  const parts = [], sight = new THREE.Frustum(), view = new THREE.Matrix4(), moved = new Float64Array(3), spot = new Float64Array(4);
  let count = 0, before = 1, closer = close, drawn = 0;

  /** 길 하나가 통째로 화면의 왼쪽이나 오른쪽 밖인가. */
  function beyond({ west, east, north, south, low, high }, { x, z }) {
    for (let k = 0; k < 2; k++) {
      const { normal: n, constant } = sight.planes[k];
      if (n.x * (x + (n.x > 0 ? east : west)) + n.y * (n.y > 0 ? high : low) + n.z * (z + (n.z > 0 ? south : north)) + constant < -2 - strayed) return true;
    }
    return false;
  }
  /** `spot`의 사람이 너무 멀거나 화면의 좌우 밖인가. 눈에서 잰 거리를 `spot[3]`에 적는다. */
  function unseen(eye) {
    // Math.hypot은 부를 때마다 메모리를 쓴다.
    const x = spot[0], y = spot[1], z = spot[2], ex = x - eye.x, ey = y - eye.y, ez = z - eye.z, away = spot[3] = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (away >= reach) return true;
    // 위아래로 벗어난 사람은 강 반사에 들 수 있어 남긴다.
    for (let k = 0; k < 2; k++) { const { normal: n, constant } = sight.planes[k]; if (n.x * x + n.y * y + n.z * z + constant < -2) return true; }
    return false;
  }

  /** `pushed`면 전차에 밀려 화면 안으로 들어올 수 있으므로 비킨 뒤에 화면을 본다. */
  function stand({ points, length, loop }, person, part, seconds, eye, pushed) {
    const { ground, avoid, x: ox, z: oz } = part, { start, speed, wide, seed } = person;
    const round = (start + seconds * speed) % (loop ? length : length * 2), back = !loop && round >= length, at = back ? length * 2 - round : round;
    let low = 1, high = points.length / 5 - 1;
    while (low < high) { const half = low + high >> 1; if (points[half * 5 + 3] >= at) high = half; else low = half + 1; }
    const b = low * 5, a = b - 5, span = points[b + 3] - points[a + 3] || 1, share = (at - points[a + 3]) / span;
    const dx = (points[b] - points[a]) / span, dz = (points[b + 2] - points[a + 2]) / span;
    // 길 끝에서는 0.8m 안에서 반 바퀴를 돌아 반대쪽 보행선으로 옮긴다.
    const toward = back ? -1 : 1;
    let way = toward, turned = 0;
    if (!loop && length > turnRoom * 4) {
      const past = round < turnRoom ? round : round > length * 2 - turnRoom ? round - length * 2 : Math.abs(round - length) < turnRoom ? round - length : undefined;
      if (past !== undefined) { way *= Math.abs(past) / turnRoom; turned = (past < 0 ? past + turnRoom : past - turnRoom) / turnRoom * Math.PI / 2; }
    }
    // 나무나 기둥 옆에서는 비는 폭 안으로 모인다.
    const out = Math.min(wide, middleOf(points[a + 4], points[b + 4], share)) * way;
    const x = middleOf(points[a], points[b], share) - dz * out, y = middleOf(points[a + 1], points[b + 1], share), z = middleOf(points[a + 2], points[b + 2], share) + dx * out;
    spot[0] = x + ox; spot[1] = y; spot[2] = z + oz;
    if (count >= capacity || !pushed && unseen(eye)) return;
    let heading;
    if (avoid?.(x, z, moved)) {
      if (moved[0] > 1e5) return;
      spot[0] = moved[0] + ox; spot[1] = ground(moved[0], moved[1]); spot[2] = moved[1] + oz; heading = -moved[2];
    } else heading = Math.atan2(dz * toward, dx * toward) - turned;
    if (pushed && unseen(eye)) return;
    const away = spot[3];
    // 키와 어깨 너비가 사람마다 조금씩 다르다.
    const size = Math.min(1, (reach - away) / fade), tall = (.92 + seed % 7 * .025) * size, broad = (.92 + seed % 5 * .045) * size, c = Math.cos(heading) * broad, s = Math.sin(heading) * broad;
    const tint = tints[seed * 7 % tints.length], kind = figures[seed % figures.length] + (away < closer ? 0 : looks.length);
    // 소수를 인자로 넘기면 부를 때마다 메모리를 쓴다. 행렬의 배열에 바로 적는다.
    cells[0] = c; cells[2] = s; cells[5] = tall; cells[8] = -s; cells[10] = c; cells[12] = spot[0]; cells[13] = spot[1]; cells[14] = spot[2];
    mesh.setMatrixAt(count, place);
    wear.x = tint.r; wear.y = tint.g; wear.z = tint.b; wear.w = seed * 1.7 % 6.283;
    mesh.setColorAt(count, wear);
    if (mesh.getGeometryIdAt(count) !== kinds[kind]) mesh.setGeometryIdAt(count, kinds[kind]);
    drawn += triangles[kind];
    count++;
  }

  return {
    mesh,
    /** `avoid(x, z, out)`는 비켜설 자리와 방향을 `out`에 적고 참을 돌려준다. 자리가 1e5m를 넘으면 그 사람을 그리지 않는다.
     * `near(walk)`는 그 길에 밀려날 사람이 있을 때만 참이다. 없으면 모든 길에 있다고 본다. */
    add(key, [x, z], walks, ground, avoid, near) { parts.push({ key, x, z, walks, ground, avoid, near }); },
    remove(key) { const at = parts.findIndex(part => part.key === key); if (at >= 0) parts.splice(at, 1); },
    update(seconds, camera) {
      count = drawn = 0;
      if (camera.isPerspectiveCamera) {
        time.value = seconds;
        camera.updateMatrixWorld();
        sight.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        // 확대하면 먼 사람도 크게 보이므로 화각에 맞춰 가까운 모형의 거리를 늘린다.
        closer = close * .4663 / Math.tan(camera.fov * Math.PI / 360) * camera.zoom;
        const eye = camera.position;
        for (let p = 0; p < parts.length; p++) {
          const part = parts[p], x = eye.x - part.x, z = eye.z - part.z, { walks } = part;
          for (let i = 0; i < walks.length; i++) {
            const walk = walks[i], { people } = walk;
            if (walk.west - x > reach || x - walk.east > reach || walk.north - z > reach || z - walk.south > reach) continue;
            const pushed = Boolean(part.avoid && (!part.near || part.near(walk)));
            if (!pushed && beyond(walk, part)) continue;
            for (let k = 0; k < people.length; k++) stand(walk, people[k], part, seconds, eye, pushed);
          }
        }
      }
      // 첫 자리는 늘 켜 두어 로딩 때 셰이더가 준비된다.
      for (let i = Math.max(1, count); i < before; i++) mesh.setVisibleAt(i, false);
      for (let i = before; i < count; i++) mesh.setVisibleAt(i, true);
      before = Math.max(1, count);
      mesh.visible = count > 0;
    },
    counts: () => ({ drawn: count, triangles: drawn, shapes: triangles, capacity, people: parts.reduce((sum, { walks }) => sum + walks.reduce((all, { people }) => all + people.length, 0), 0) }),
    dispose() { parts.length = 0; mesh.removeFromParent(); mesh.dispose(); material.dispose(); },
  };
}

/** 구역 하나만 여는 지도의 걷는 사람. */
export function makeWalkers(group, data, ground, pavilion, terrain = ground) {
  const steps = walkSteps(data, ground, { pavilion, terrain });
  let made = steps.next();
  while (!made.done) made = steps.next();
  const people = made.value.reduce((sum, walk) => sum + walk.people.length, 0);
  if (!people) return () => {};
  const crowd = makeCrowd(people);
  crowd.add(group, [0, 0], made.value, ground);
  group.add(crowd.mesh);
  return Object.assign(crowd.update, { counts: crowd.counts });
}
