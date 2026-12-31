// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 비행선(L 30), 수송기(C-130J), 농업기(PA-25)를 지도 하늘에 띄우고, 비행선 옆면 광고판과 비행기가 끄는 현수막에 광고 소재를 올린다.
// 모형·그림·셰이더는 준비할 때 한 번 만들고, 나는 동안에는 같은 배열과 물체를 다시 쓴다.
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { argosLayouts, argosVariant } from './argos-ci.js';
import { argosPictureOf, fitOf, nearestFormat, pictureOf } from './art.js';
import { advertisers, airshipPanel, bannerPanel } from './catalog.js';
import { towedBanner } from './cloth.js';
import { exposureLog, limits, meets } from './exposure.js';
import { aloneFace, faceMaterial, forms, neverFaded } from './face-paint.js';
import { adFlightAltitude, adFlightClearance, adFlightFloor, aimAgain, craft, hasAdFlightRoom, heightMemory, launchAcross, makeFlight } from './flight.js';
import { idPass } from './id-pass.js';
import { readSkyModels, skyShapes } from './models.js';
import { pawnee, pawneeBody, pawneePropeller } from './pawnee.js';
import { transportParts } from './propeller-model.js';
import { argosAdvertiser } from './ground-art.js';
import { formatNames, formats } from './sheet.js';
import { skyStages } from './sky-stages.js';
import { weaveFor } from './weave.js';

// 비행선 옆면 판의 자리: 몸통 가운데에서 옆으로 12.35m, 앞으로 12m.
const side = 12.35, along = -12;
// 화면 가운데에서 위로 이만큼(화면 높이 절반의 몫) 올라간 곳에 광고가 오는 높이를 고른다. 지붕 위 높이가 더 높으면 그 높이로 난다.
const band = .5, highest = .85, gapMs = 1500, lookMs = 500;

/** 비행선 옆면 판의 도형과 재질. `number.value`에 적은 번호의 그림을 판의 비율에 맞춰 바른다. */
export function airshipSkin(sheets, [w, h] = airshipPanel, cover) {
  const face = aloneFace(new THREE.PlaneGeometry(w, h), fitOf(w / h, formats[formatNames[nearestFormat(w / h)]]));
  const paint = faceMaterial({ name: 'Sky ad airship panel', sheets, form: forms.flat, glow: [.25, 0, 0, 0], roughness: .7 });
  neverFaded(cover, [paint]);
  return { face, paint, number: paint.userData.number };
}
/** 기체의 재질. */
const bodyPaint = name => new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: .62, metalness: .1 });

/** 하늘 광고의 모형 파일. */
export async function skyFile(base, signal) {
  const response = await fetchAgain(base + 'ads/sky-models.bin', { signal });
  if (!response.ok) throw new Error('하늘 광고 모형을 받지 못했습니다');
  return response.arrayBuffer();
}

/** 준비한 조절기를 그리기 고리에서 부른다. `file`은 먼저 받기 시작한 모형 파일이다. `id`·`log`를 넘기면 지상 광고판과 판정 그리기·노출 기록을 함께 쓴다. */
export async function prepareSkyAds({ renderer, scene, base, world, sheets, signal, file = skyFile(base, signal), id: sharedId, log = exposureLog() }) {
  const id = sharedId ?? idPass(renderer);
  const { header, models } = readSkyModels(await file);
  // 나는 기체는 지상 광고판의 몸체와, 광고 면은 지상의 면과 셰이더를 함께 쓴다. 그림판은 가림 처리가 없는 재질로 찍는다.
  const { cover } = world, material = bodyPaint('Sky ad bodies'), film = bodyPaint('Sky ad film');
  neverFaded(cover, [material]);
  const skin = airshipSkin(sheets, airshipPanel, cover), banner = towedBanner({ sheets, size: bannerPanel, cover });

  const group = new THREE.Group();
  group.name = 'Sky ads';
  // 위에서 본 정지 그림에서도 따로 그린다.
  group.userData.moving = true;
  scene.add(group);
  group.add(banner.group);
  const stages = skyStages({ renderer, world, group, material, film });
  /** `tail`: 기체 가운데에서 견인줄을 맨 꼬리까지(m). 0이면 현수막을 끌지 않는다. */
  function vehicle(kind, made, size, bounds, towing = false) {
    const root = new THREE.Group(), { body } = made;
    root.add(body);
    root.visible = false;
    group.add(root);
    const hull = { below: -bounds[1], halfWidth: Math.max(-bounds[0], bounds[3]), nose: -bounds[2], tail: bounds[5] };
    return { kind, root, body, made, size, hull, length: hull.nose + hull.tail, tail: towing ? hull.tail : 0, flight: makeFlight(craft[kind]), flightTime: 0 };
  }
  const airship = vehicle('airship', stages.craft(models.airship.name, skyShapes(THREE, models.airship)), airshipPanel, models.airship.lods[0].bounds);
  const transportShapes = skyShapes(THREE, models.transport).map(geometry => {
    const parts = transportParts(geometry);
    geometry.dispose();
    return parts;
  });
  const transportBody = stages.craft(models.transport.name, transportShapes.map(({ body }) => body), { kind: 'transport', blades: transportShapes.map(({ blades }) => blades) });
  const transport = vehicle('transport', transportBody, bannerPanel, models.transport.lods[0].bounds, true);
  const dusterBounds = [-pawnee.span / 2, -pawnee.height, pawnee.nose, pawnee.span / 2, pawnee.height, pawnee.tail];
  const duster = vehicle('duster', stages.craft('농업기', [pawneeBody(), pawneeBody(true)], { kind: 'duster', blades: [[pawneePropeller()]] }), bannerPanel, dusterBounds, true);
  for (const sign of [1, -1]) {
    const panel = new THREE.InstancedMesh(skin.face, skin.paint, 1);
    panel.name = 'Sky ad airship panel';
    panel.position.set(sign * side, 0, along);
    panel.rotation.y = sign * Math.PI / 2;
    stages.panel(airship.made, panel);
  }
  for (const { made } of [airship, transport, duster]) { stages.guard(made); await stages.shoot(made); }
  await stages.done();
  await weaveFor(renderer, world.film?.picture, group, scene);
  // 판정 셰이더도 함께 엮어 첫 판정 때 멈추지 않게 한다.
  await id.weave?.();

  const order = [transport, airship, duster];
  let current = null, waitUntil = 0, turn = 0, trial = 0, measuring = false, lastMeasure = 0, lastUpdate = 0, lastLook = 0, token = '', since = -1, best = 0, share = 0, counted = false, sortie = 0, rider = 0;
  const forward = new THREE.Vector3(), at = new Float32Array(3), spin = new THREE.Euler(0, 0, 0, 'YXZ'), turned = new THREE.Quaternion(), place = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(), face = { matrix: new THREE.Matrix4(), size: [1, 1] }, faces = [face], across = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const from = { x: 0, y: 0, z: 0, fx: 0, fz: -1, pitch: 0, tan: .5, aspect: 1 };
  const pageActive = () => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());
  const surfaceAt = (x, z) => Math.max(world.roadAt(x, z), world.waterAt?.(x, z) ?? -Infinity);
  const obstacleAt = (x, z) => Math.max(surfaceAt(x, z), world.topAt(x, z));
  const ends = new Float32Array(6), hook = new THREE.Vector3();
  for (const carrier of order) {
    const { flight, hull, tail } = carrier;
    const { spec } = flight;
    const clearance = adFlightClearance(spec, hull, tail ? bannerPanel[1] : 0);
    carrier.floor = heightMemory((x, z) => adFlightFloor(spec, surfaceAt(x, z), world.topAt(x, z), clearance));
    carrier.trailing = tail ? tail + flight.tow.span + bannerPanel[0] + 2 : hull.tail;
  }

  /** 카메라 자리와 수평 앞쪽을 적는다. */
  function lookFrom(camera) {
    camera.getWorldDirection(forward);
    const flat = Math.hypot(forward.x, forward.z) || 1;
    from.fx = forward.x / flat; from.fz = forward.z / flat;
    from.x = camera.position.x; from.y = camera.position.y; from.z = camera.position.z;
    from.pitch = Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1)); from.tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); from.aspect = camera.aspect;
  }
  /** 화면 옆으로 벗어날 때까지의 거리. */
  const reachAt = range => from.tan * from.aspect * range * 1.2 + current.trailing + 20;
  /** 광고 면의 가운데가 화면 가운데에서 위로 `share`(1이면 화면 위 끝)에 오는 높이. */
  const levelAt = (range, share) => from.y + Math.tan(Math.max(-1.3, Math.min(1.3, from.pitch + Math.atan(share * from.tan)))) * range;
  const heightAt = (range, top) => {
    const drop = current.tail ? current.flight.tow.drop : 0;
    if (top) return levelAt(range, highest) + drop;
    const surface = surfaceAt(from.x + from.fx * range, from.z + from.fz * range);
    return adFlightAltitude(surface, levelAt(range, band)) + drop;
  };
  const shapes = { airship: nearestFormat(airshipPanel[0] / airshipPanel[1]), banner: nearestFormat(bannerPanel[0] / bannerPanel[1]) };
  const argosPasses = { banner: 0, airship: 0 };
  const fit = skin.face.attributes.aFit, regular = fit.getZ(0);
  const exact = argosLayouts.banner.width / argosLayouts.banner.height * airshipPanel[1] / airshipPanel[0];
  let creative = null;
  /** 지나갈 때마다 다음 광고주의 그림을 건다. 이미 올린 배열에서 번호만 바꾼다. */
  function newToken() {
    const slot = current.tail ? 'banner' : 'airship';
    rider = sortie++ % advertisers.length;
    creative = rider === argosAdvertiser ? argosVariant(argosPasses[slot]++) : null;
    (current.tail ? banner : skin).number.value = creative === null ? pictureOf(rider, shapes[slot]) : argosPictureOf('banner', creative);
    if (!current.tail) {
      // 일반 현수막은 2048×683, 아르고스는 정확히 3∶1이다.
      const y = creative === null ? regular : exact;
      if (fit.getZ(0) !== Math.fround(y)) { fit.setZ(0, y); fit.setW(0, .5 - .5 * y); fit.needsUpdate = true; }
    }
    token = `test-${slot}-${sortie}`; since = -1; best = share = 0; counted = false;
  }
  /** 다음 매체를 띄운다. 프레임마다 지나갈 선을 하나씩 견준다. 안전 높이가 모든 선에서 화면 위로 벗어나면 띄우지 않고 잠시 뒤 그때의 카메라로 다시 본다. */
  function launch(camera, now) {
    current = order[turn % order.length];
    lookFrom(camera);
    if (!launchAcross(current.flight, trial++, from, heightAt, reachAt, current.floor, current.trailing, current.hull.nose)) { current = null; return false; }
    turn++; trial = 0;
    if (current.flight.goalY > levelAt(current.flight.range, 1) + (current.tail ? current.flight.tow.drop : 0)) { current = null; waitUntil = now + gapMs; return false; }
    current.root.visible = true;
    banner.group.visible = current.tail > 0;
    lastLook = now;
    newToken();
    return true;
  }
  function draw(now) {
    const { flight, body, tail } = current;
    body.matrix.compose(place.fromArray(at), turned.setFromEuler(spin.set(flight.pitch, flight.yaw, flight.spec.level ? 0 : flight.bank)), one);
    body.matrixWorldNeedsUpdate = true;
    if (tail) banner.lay(flight, tail, now / 1000 % 3600, hook.set(0, 0, tail).applyMatrix4(body.matrix));
  }
  /** 기체의 단계를 고르고, 기체와 현수막이 건물에 가렸는지 잰다. */
  function sight(camera, speed, dt) {
    stages.stand(current.made, camera, speed, dt, current.flightTime);
    if (current.tail) {
      banner.group.visible = current.made.body.visible;
      if (banner.group.visible) banner.look(camera, speed);
    }
  }
  /** 다 지나간 매체가 화면 밖인가. 멀리 간 것은 화면 안이어도 거둔다. */
  function away(camera) {
    const { x, y, z } = current.flight;
    ball.center.set(x, y, z); ball.radius = current.length + (current.tail ? 130 : 0);
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return !frustum.setFromProjectionMatrix(view).intersectsSphere(ball) || ball.center.distanceTo(camera.position) > 2500;
  }
  /** 카메라 쪽을 보는 광고 면. 휜 현수막보다 0.8m 앞에 평평한 판을 놓아 판정한다. */
  function facing(camera) {
    const { tail, size, flight, body } = current;
    face.size[0] = size[0]; face.size[1] = size[1];
    if (tail) {
      banner.ends(flight, tail, ends);
      place.set((ends[0] + ends[3]) / 2, (ends[1] + ends[4]) / 2, (ends[2] + ends[5]) / 2);
      across.set(ends[0] - ends[3], 0, ends[2] - ends[5]).normalize();
    } else {
      place.set(0, 0, along).applyMatrix4(body.matrix);
      across.set(-Math.sin(flight.yaw), 0, -Math.cos(flight.yaw));
    }
    out.crossVectors(across, up);
    const sign = (camera.position.x - place.x) * out.x + (camera.position.z - place.z) * out.z < 0 ? -1 : 1;
    out.multiplyScalar(sign); across.crossVectors(up, out);
    place.addScaledVector(out, tail ? .8 : side + .1);
    face.matrix.makeBasis(across, up, out).setPosition(place);
  }
  /** `asked`: 판정을 맡길 때의 소재. 그 사이 매체를 거뒀거나 광고가 바뀌었으면 결과를 버린다. */
  function settle(results, asked) {
    measuring = false;
    if (!current || asked !== token) return;
    const now = performance.now(), result = results[0];
    share = Math.max(share, result.screenShare);
    if (!pageActive() || !meets(result)) { since = -1; return; }
    if (since < 0) since = now;
    best = Math.max(best, now - since);
    if (counted || now - since < limits.movingMs) return;
    counted = true;
    log.record({ token, advertiser: advertisers[rider].id, slot: current.tail ? 'banner' : 'airship', at: Math.round(now), continuousMs: Math.round(now - since),
      screen: +result.screenShare.toFixed(4), inside: +result.creativeShare.toFixed(3), angle: Math.round(result.angleDegrees), kind: current.kind });
  }
  /** 매체를 거둔다. */
  function clear() { stages.clear(current.made); current.root.visible = false; banner.group.visible = false; current = null; }
  const failed = error => { measuring = false; console.error(error); };

  return {
    header, log: log.entries,
    get busy() { return measuring; },
    get flying() { return current && { kind: current.kind, phase: current.flight.phase, run: current.flight.run, at: [current.flight.x, current.flight.y, current.flight.z], bank: current.flight.bank, advertiser: advertisers[rider].id, creative, token, best, share, done: counted }; },
    /** 그리기 전: 매체를 움직인다. 쉬는 때가 지났고 원근 카메라이면 새로 띄운다. `held`: 게임을 멈춘 동안에는 제자리에 둔다. */
    update(now, camera, held) {
      const dt = lastUpdate ? Math.min(.1, (now - lastUpdate) / 1000) : 0;
      lastUpdate = now;
      if (held) { if (current) sight(camera, 0, dt); return; }
      if (!current) {
        if (now < waitUntil || !camera.isPerspectiveCamera || camera.userData.mapHigh || !pageActive()) return;
        if (!launch(camera, now)) return;
      }
      const { flight } = current, before = flight.run;
      flight.step(dt);
      if (now - lastLook > lookMs) {
        lastLook = now;
        // 돌아가는 길에서는 지금 카메라 앞으로 다음 선을 다시 잡는다. 바로 앞을 지나는 동안에는 그대로 둔다.
        const near = camera.isPerspectiveCamera && !camera.userData.mapHigh;
        if (near) lookFrom(camera);
        flight.goalY = Math.max(aimAgain(flight, near ? from : null, reachAt, current.floor, current.trailing, current.hull.nose), heightAt(flight.range, false));
      }
      if (flight.run !== before) newToken();
      flight.shown(at);
      if ((flight.phase === 'leave' && away(camera)) ||
          !hasAdFlightRoom(flight, at, current.hull, obstacleAt, current.tail, current.size)) {
        clear(); waitUntil = now + gapMs; return;
      }
      current.flightTime += dt;
      draw(now);
      sight(camera, flight.spec.speed, dt);
    },
    /** 그린 뒤: 200ms마다 카메라 쪽 광고 면을 지도 깊이와 견줘 노출을 센다. */
    measure(now, camera, depthTexture) {
      if (!current || counted || measuring || now - lastMeasure < limits.pollMs || !depthTexture || !camera.isPerspectiveCamera) return;
      lastMeasure = now;
      facing(camera);
      measuring = true;
      const asked = token;
      id.measure(faces, 1, camera, depthTexture).then(results => settle(results, asked), failed);
    },
    /** 움직임 줄이기를 켰거나 모드가 바뀌었다. 띄운 매체를 거두고, 다음에는 그때의 카메라로 선을 처음부터 고른다. */
    hide() { if (current) clear(); trial = waitUntil = 0; },
    dispose() {
      scene.remove(group);
      group.traverse(object => { object.geometry?.dispose(); if (object.isInstancedMesh) object.dispose(); });
      stages.dispose();
      banner.dispose();
      skin.paint.dispose(); material.dispose(); film.dispose();
      if (!sharedId) id.dispose();
    },
  };
}
