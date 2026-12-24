// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 비행선(L 30)과 수송기(C-130J)를 지도 하늘에 띄우고, 비행선 옆면 광고판과 수송기 견인 현수막에 광고 소재를 올린다.
// 모형·그림·셰이더는 준비할 때 한 번 만들고, 나는 동안에는 같은 배열과 물체를 다시 쓴다.
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { airshipPanel, bannerPanel, testCreative } from './catalog.js';
import { exposureLog, limits, meets } from './exposure.js';
import { aimAgain, craft, drapeBanner, heightMemory, launchAcross, makeFlight, ropePoints, tow } from './flight.js';
import { idPass } from './id-pass.js';
import { readSkyModels, skyMesh } from './models.js';
import { loadTexture } from './texture.js';

// 비행선 옆면 판의 자리: 몸통 가운데에서 옆으로 12.35m, 앞으로 12m.
const side = 12.35, along = -12;
// 화면 가운데에서 위로 이만큼(화면 높이 절반의 몫) 올라간 곳에 광고가 오는 높이를 고른다. 지붕 위 높이가 더 높으면 그 높이로 난다.
const band = .5, highest = .85, gapMs = 1500, lookMs = 500, columns = 24;

/** 준비한 조절기를 그리기 고리에서 부른다. `id`·`log`를 넘기면 지상 광고판과 판정 그리기·노출 기록을 함께 쓴다. */
export async function prepareSkyAds({ renderer, scene, base, world, provider = 'metamoa', signal, id: sharedId, log = exposureLog() }) {
  const id = sharedId ?? idPass(renderer);
  const response = await fetchAgain(base + 'ads/sky-models.bin', { signal });
  if (!response.ok) throw new Error('하늘 광고 모형을 받지 못했습니다');
  const { header, models } = readSkyModels(await response.arrayBuffer());
  const mapOptions = { mipmaps: true, anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()) };
  const [airshipMap, bannerMap] = await Promise.all([loadTexture(testCreative(base, 'airship', provider).src, mapOptions), loadTexture(testCreative(base, 'banner', provider).src, mapOptions)]);
  const material = new THREE.MeshStandardMaterial({ name: 'Sky ad bodies', vertexColors: true, roughness: .62, metalness: .1 });
  const paint = (name, map) => new THREE.MeshStandardMaterial({ name, map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .25, roughness: .7 });
  const airshipPaint = paint('Sky ad airship panel', airshipMap), bannerPaint = paint('Sky ad banner', bannerMap), ropePaint = new THREE.LineBasicMaterial({ name: 'Sky ad tow line', color: '#30353b' });

  const group = new THREE.Group();
  group.name = 'Sky ads';
  scene.add(group);
  const lengthOf = model => model.lods[0].bounds[5] - model.lods[0].bounds[2];
  function vehicle(kind, size) {
    const body = new THREE.Group();
    body.add(skyMesh(THREE, models[kind], material));
    body.matrixAutoUpdate = false;
    const root = new THREE.Group();
    root.add(body);
    root.visible = false;
    group.add(root);
    return { kind, root, body, size, length: lengthOf(models[kind]), flight: makeFlight(craft[kind]) };
  }
  const airship = vehicle('airship', airshipPanel[provider]), transport = vehicle('transport', bannerPanel);
  const airshipFace = new THREE.PlaneGeometry(...airship.size);
  for (const sign of [1, -1]) {
    const panel = new THREE.Mesh(airshipFace, airshipPaint);
    panel.name = 'Sky ad airship panel';
    panel.position.set(sign * side, 0, along);
    panel.rotation.y = sign * Math.PI / 2;
    airship.body.add(panel);
  }
  // 현수막: 면마다 24줄, 앞뒤 두 면이 한 메쉬다. 두 면의 그림을 서로 뒤집어 양쪽에서 바로 읽힌다.
  const cloth = new THREE.BufferGeometry(), rope = new THREE.BufferGeometry(), dynamic = count => new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  {
    const uv = new Float32Array(columns * 8), index = [];
    for (let face = 0; face < 2; face++) for (let i = 0; i < columns; i++) for (let edge = 0; edge < 2; edge++) uv.set([face ? 1 - i / (columns - 1) : i / (columns - 1), edge], (face * columns * 2 + i * 2 + edge) * 2);
    for (let face = 0; face < 2; face++) for (let i = 0; i < columns - 1; i++) {
      const a = face * columns * 2 + i * 2;
      index.push(...face ? [a, a + 3, a + 2, a, a + 1, a + 3] : [a, a + 2, a + 3, a, a + 3, a + 1]);
    }
    cloth.setAttribute('position', dynamic(columns * 4));
    cloth.setAttribute('normal', dynamic(columns * 4));
    cloth.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    cloth.setIndex(index);
    rope.setAttribute('position', dynamic(ropePoints));
    const banner = new THREE.Mesh(cloth, bannerPaint), line = new THREE.LineSegments(rope, ropePaint);
    banner.name = 'Sky ad banner'; line.name = 'Sky ad tow line';
    for (const object of [banner, line]) { object.frustumCulled = false; object.matrixAutoUpdate = false; transport.root.add(object); }
  }
  const shape = { tail: models.transport.lods[0].bounds[5], length: bannerPanel[0], height: bannerPanel[1], columns, time: 0 }, scratch = new Float32Array(6);
  if (renderer.compileAsync) {
    // 판정 셰이더도 함께 엮어 첫 판정 때 멈추지 않게 한다.
    await renderer.compileAsync(group, new THREE.PerspectiveCamera(57, 1, .8, 9500), scene);
    await renderer.compileAsync(id.mesh, new THREE.PerspectiveCamera(57, 1, .8, 9500));
  }

  const order = [transport, airship];
  let current = null, waitUntil = 0, turn = 0, trial = 0, measuring = false, lastMeasure = 0, lastUpdate = 0, lastLook = 0, token = '', since = -1, best = 0, counted = false, sortie = 0;
  const forward = new THREE.Vector3(), at = new Float32Array(3), spin = new THREE.Euler(0, 0, 0, 'YXZ'), turned = new THREE.Quaternion(), place = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(), face = { matrix: new THREE.Matrix4(), size: [1, 1] }, faces = [face], across = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const from = { x: 0, y: 0, z: 0, fx: 0, fz: -1, pitch: 0, tan: .5, aspect: 1 };
  const pageActive = () => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());
  /** 그 자리에서 지켜야 할 높이: 지붕에서 `clear`, 땅에서 `least`. */
  const floors = Object.fromEntries(order.map(({ kind, flight: { spec } }) => [kind, heightMemory((x, z) => Math.max(world.roadAt(x, z) + spec.least, world.topAt(x, z) + spec.clear))]));
  const trailing = { transport: shape.tail + tow.line + bannerPanel[0], airship: airship.length / 2 };

  /** 카메라 자리와 수평 앞쪽을 적는다. */
  function lookFrom(camera) {
    camera.getWorldDirection(forward);
    const flat = Math.hypot(forward.x, forward.z) || 1;
    from.fx = forward.x / flat; from.fz = forward.z / flat;
    from.x = camera.position.x; from.y = camera.position.y; from.z = camera.position.z;
    from.pitch = Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1)); from.tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); from.aspect = camera.aspect;
  }
  /** 화면 옆으로 벗어날 때까지의 거리. */
  const reachAt = range => from.tan * from.aspect * range * 1.2 + (current.kind === 'transport' ? trailing.transport : current.length / 2) + 20;
  /** 광고가 화면의 `band`(`top`이면 `highest`) 높이에 오는 비행 높이. 현수막은 기체보다 줄이 처진 만큼 아래에 있다. */
  const heightAt = (range, top) => from.y + Math.tan(Math.max(-1.3, Math.min(1.3, from.pitch + Math.atan((top ? highest : band) * from.tan)))) * range + (current.kind === 'transport' ? tow.line * tow.sag : 0);
  function newToken() { token = `test-${current.kind === 'airship' ? 'airship' : 'banner'}-${++sortie}`; since = -1; best = 0; counted = false; }
  /** 다음 매체를 띄운다. 프레임마다 지나갈 선을 하나씩 견준다. */
  function launch(camera, now) {
    current = order[turn % order.length];
    lookFrom(camera);
    if (!launchAcross(current.flight, trial++, from, heightAt, reachAt, floors[current.kind], trailing[current.kind])) { current = null; return false; }
    turn++; trial = 0;
    current.root.visible = true;
    lastLook = now;
    newToken();
    return true;
  }
  function draw(now) {
    const { flight, body, kind } = current;
    flight.shown(at);
    body.matrix.compose(place.fromArray(at), turned.setFromEuler(spin.set(flight.pitch, flight.yaw, flight.spec.level ? 0 : flight.bank)), one);
    body.matrixWorldNeedsUpdate = true;
    if (kind !== 'transport') return;
    shape.time = now / 1000 % 3600;
    drapeBanner(flight, shape, cloth.attributes.position.array, cloth.attributes.normal.array, rope.attributes.position.array, scratch);
    cloth.attributes.position.needsUpdate = cloth.attributes.normal.needsUpdate = rope.attributes.position.needsUpdate = true;
  }
  /** 다 지나간 매체가 화면 밖인가. 멀리 간 것은 화면 안이어도 거둔다. */
  function away(camera) {
    const { x, y, z } = current.flight;
    ball.center.set(x, y, z); ball.radius = current.length + (current.kind === 'transport' ? 130 : 0);
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return !frustum.setFromProjectionMatrix(view).intersectsSphere(ball) || ball.center.distanceTo(camera.position) > 2500;
  }
  /** 카메라 쪽을 보는 광고 면. 휜 현수막보다 0.8m 앞에 평평한 판을 놓아 판정한다. */
  function facing(camera) {
    const { kind, size, flight, body } = current;
    face.size[0] = size[0]; face.size[1] = size[1];
    if (kind === 'transport') {
      const { array } = cloth.attributes.position, end = (columns - 1) * 6;
      place.set((array[0] + array[end]) / 2, (array[1] + array[4] + array[end + 1] + array[end + 4]) / 4, (array[2] + array[end + 2]) / 2);
      across.set(array[0] - array[end], 0, array[2] - array[end + 2]).normalize();
    } else {
      place.set(0, 0, along).applyMatrix4(body.matrix);
      across.set(-Math.sin(flight.yaw), 0, -Math.cos(flight.yaw));
    }
    out.crossVectors(across, up);
    const sign = (camera.position.x - place.x) * out.x + (camera.position.z - place.z) * out.z < 0 ? -1 : 1;
    out.multiplyScalar(sign); across.crossVectors(up, out);
    place.addScaledVector(out, kind === 'transport' ? .8 : side + .1);
    face.matrix.makeBasis(across, up, out).setPosition(place);
  }
  function settle(results) {
    measuring = false;
    if (!current) return;
    const now = performance.now(), result = results[0];
    if (!pageActive() || !meets(result)) { since = -1; return; }
    if (since < 0) since = now;
    best = Math.max(best, now - since);
    if (counted || now - since < limits.movingMs) return;
    counted = true;
    log.record({ token, provider, slot: current.kind === 'airship' ? 'airship' : 'banner', at: Math.round(now), continuousMs: Math.round(now - since),
      screen: +result.screenShare.toFixed(4), inside: +result.creativeShare.toFixed(3), angle: Math.round(result.angleDegrees), kind: current.kind });
  }
  const failed = error => { measuring = false; console.error(error); };

  return {
    header, log: log.entries,
    get busy() { return measuring; },
    get flying() { return current && { kind: current.kind, phase: current.flight.phase, run: current.flight.run, at: [current.flight.x, current.flight.y, current.flight.z], bank: current.flight.bank, token, best, done: counted }; },
    /** 그리기 전: 매체를 움직인다. 쉬는 때가 지났고 원근 카메라이면 새로 띄운다. `held`: 게임을 멈춘 동안에는 제자리에 둔다. */
    update(now, camera, held) {
      const dt = lastUpdate ? Math.min(.1, (now - lastUpdate) / 1000) : 0;
      lastUpdate = now;
      if (held) return;
      if (!current) {
        if (now < waitUntil || !camera.isPerspectiveCamera || !pageActive()) return;
        if (!launch(camera, now)) return;
      }
      const { flight } = current, before = flight.run;
      flight.step(dt);
      if (now - lastLook > lookMs) {
        lastLook = now;
        // 돌아가는 길에서는 지금 카메라 앞으로 다음 선을 다시 잡는다. 바로 앞을 지나는 동안에는 그대로 둔다.
        const near = camera.isPerspectiveCamera;
        if (near) lookFrom(camera);
        flight.goalY = Math.max(aimAgain(flight, near ? from : null, reachAt, floors[current.kind], trailing[current.kind]), heightAt(flight.range, false));
      }
      if (flight.run !== before) newToken();
      if (flight.phase === 'leave' && away(camera)) { current.root.visible = false; current = null; waitUntil = now + gapMs; return; }
      draw(now);
    },
    /** 그린 뒤: 200ms마다 카메라 쪽 광고 면을 지도 깊이와 견줘 노출을 센다. */
    measure(now, camera, depthTexture) {
      if (!current || counted || measuring || now - lastMeasure < limits.pollMs || !depthTexture || !camera.isPerspectiveCamera) return;
      lastMeasure = now;
      facing(camera);
      measuring = true;
      id.measure(faces, 1, camera, depthTexture).then(settle, failed);
    },
    /** 움직임 줄이기를 켰다. 띄운 매체를 거둔다. */
    hide() { if (current) { current.root.visible = false; current = null; } },
    dispose() {
      scene.remove(group);
      group.traverse(object => { object.geometry?.dispose(); });
      for (const each of [airshipPaint, bannerPaint, ropePaint, material]) each.dispose();
      airshipMap.dispose();
      bannerMap.dispose();
      if (!sharedId) id.dispose();
    },
  };
}
