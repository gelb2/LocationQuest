// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// DuskSortie 비행선(L 30)과 수송기(C-130J)를 지도 하늘에 띄우고, 비행선 옆면 광고판과 수송기 견인 플래카드에 광고 소재를 올린다.
// 모형·그림·셰이더는 지도 로딩 중에 준비한다(prepareSkyAds). 매체는 한 번에 하나, 띄우기 전에 시야를 검사한다.
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { airshipPanel, bannerPanel, testCreative } from './catalog.js';
import { exposureGate, exposureLog, limits } from './exposure.js';
import { idPass } from './id-pass.js';
import { readSkyModels, skyMesh } from './models.js';
import { loadTexture } from './texture.js';
import { planOrbit, planRacetrack, stepOrbit, stepRoute } from './routes.js';

// 매체 규격. 비행선: 카메라 앞 180m 호를 12m/s로 도는 반지름 150m 원. 수송기: 카메라 앞 120m를 15m/s로 곧게 가로지르는 경기장형 길.
const media = {
  airship: { model: 'airship', range: 180, radius: 150, speed: 12, hull: 11.95, side: 12.35, along: -12 },
  transport: { model: 'transport', range: 120, speed: 15, depth: 200, tow: 60 },
};
// 화면 위쪽 띠(화면 높이의 위 66%·55%·44%). 지도 머리 버튼 줄 아래부터 본다. 보인 몫 평균 0.9 이상인 가장 높은 띠를 쓴다.
const bands = [.66, .55, .44], clearNeed = .9, retryMs = 10000, gapMs = 1500, halfWidth = .3687;

function adPanel([width, height], map) {
  const material = new THREE.MeshStandardMaterial({ name: 'Sky ad panel', map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .25, roughness: .7 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.name = 'Sky ad panel';
  mesh.userData.size = [width, height];
  return mesh;
}

/** 지도 로딩 중에 모형·그림·셰이더를 준비한다. 돌려준 조절기를 그리기 고리에서 부른다. */
/** `id`·`log`를 넘기면 지상 광고판과 판정 그리기·노출 기록을 함께 쓴다. 넘기지 않으면 자기 것을 만들고 dispose 때 지운다. */
export async function prepareSkyAds({ renderer, scene, base, provider = 'metamoa', signal, id: sharedId, log = exposureLog() }) {
  const id = sharedId ?? idPass(renderer);
  const response = await fetchAgain(base + 'ads/sky-models.bin', { signal });
  if (!response.ok) throw new Error('하늘 광고 모형을 받지 못했습니다');
  const { header, models } = readSkyModels(await response.arrayBuffer());
  const airshipCreative = testCreative(base, 'airship', provider), bannerCreative = testCreative(base, 'banner', provider);
  const [airshipMap, bannerMap] = await Promise.all([loadTexture(airshipCreative.src), loadTexture(bannerCreative.src)]);
  const material = new THREE.MeshStandardMaterial({ name: 'Sky ad bodies', vertexColors: true, roughness: .62, metalness: .1 });

  const group = new THREE.Group();
  group.name = 'Sky ads';
  scene.add(group);
  const vehicles = {};
  {
    const spec = media.airship, body = new THREE.Group(), size = airshipPanel[provider];
    body.add(skyMesh(THREE, models.airship, material));
    const panels = [1, -1].map(side => {
      const panel = adPanel(size, airshipMap);
      panel.position.set(side * spec.side, 0, spec.along);
      panel.rotation.y = side * Math.PI / 2;
      body.add(panel);
      return panel;
    });
    vehicles.airship = { kind: 'airship', body, panels, length: models.airship.lods[0].bounds[5] - models.airship.lods[0].bounds[2] };
  }
  {
    const spec = media.transport, body = new THREE.Group(), model = models.transport, tail = model.lods[0].bounds[5];
    body.add(skyMesh(THREE, model, material));
    const line = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, spec.tow, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#30353b' }));
    line.position.z = tail + spec.tow / 2;
    body.add(line);
    // 양면 플래카드: 두 장을 서로 반대로 돌려 세워 양쪽에서 같은 그림이 바로 읽힌다.
    const panels = [1, -1].map(side => {
      const panel = adPanel(bannerPanel, bannerMap);
      panel.position.set(side * .05, -bannerPanel[1] / 2, tail + spec.tow + bannerPanel[0] / 2);
      panel.rotation.y = side * Math.PI / 2;
      body.add(panel);
      return panel;
    });
    vehicles.transport = { kind: 'transport', body, panels, length: model.lods[0].bounds[5] - model.lods[0].bounds[2] };
  }
  for (const vehicle of Object.values(vehicles)) {
    vehicle.body.visible = false;
    vehicle.body.matrixAutoUpdate = false;
    group.add(vehicle.body);
  }
  // 셰이더를 미리 컴파일한다: 매체 몸체·광고 판·판정 셰이더. 첫 비행이나 첫 판정 때 컴파일로 멈추지 않는다.
  {
    const warm = new THREE.Scene(), camera = new THREE.PerspectiveCamera(57, 1, .8, 9500);
    for (const vehicle of Object.values(vehicles)) { const copy = vehicle.body.clone(); copy.visible = true; warm.add(copy); }
    warm.add(id.mesh);
    await (renderer.compileAsync ? renderer.compileAsync(warm, camera) : renderer.compile(warm, camera));
    warm.remove(id.mesh);
  }

  const order = ['airship', 'transport'];
  let current = null, waitUntil = 0, launching = false, turn = 0, measuring = false, lastMeasure = 0, lastUpdate = 0;
  const forward = new THREE.Vector3(), point = new THREE.Vector3(), farPoint = new THREE.Vector3();
  const pageActive = () => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());
  const along = (camera, x, band, range) => {
    point.set(x, band, -1).unproject(camera);
    farPoint.set(x, band, 1).unproject(camera);
    return point.clone().add(farPoint.sub(point).normalize().multiplyScalar(range));
  };

  async function clearBand(camera, depthTexture, size, range) {
    const checked = [];
    for (const band of bands) {
      const shares = [];
      // 판은 한 장씩 판정한다(겹친 판은 서로의 픽셀을 덮는다).
      for (const x of [-.35, 0, .35]) {
        const at = along(camera, x, band, range), matrix = new THREE.Matrix4().lookAt(at, camera.position, THREE.Object3D.DEFAULT_UP).setPosition(at).multiply(new THREE.Matrix4().makeRotationY(Math.PI));
        const [result] = await id.measure([{ matrix, size }], 1, camera, depthTexture);
        shares.push(result.creativeShare);
      }
      const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
      checked.push([band, +mean.toFixed(2)]);
      if (mean >= clearNeed) return { band, checked };
    }
    return { band: null, checked };
  }

  async function launch(camera, depthTexture, now) {
    const kind = order[turn % order.length], vehicle = vehicles[kind], spec = media[kind];
    const size = kind === 'airship' ? airshipPanel[provider] : bannerPanel;
    const clear = await clearBand(camera, depthTexture, size, spec.range);
    if (clear.band === null) return null;
    turn++;
    camera.getWorldDirection(forward);
    const flat = new THREE.Vector2(forward.x, forward.z).normalize();
    const anchor = along(camera, 0, clear.band, spec.range);
    let rightward = [-flat.y, flat.x];
    if (anchor.clone().add(new THREE.Vector3(rightward[0], 0, rightward[1])).project(camera).x < anchor.clone().project(camera).x) rightward = rightward.map(v => -v);
    const frame = { anchor: anchor.toArray(), flat: [flat.x, flat.y], rightward };
    const reach = halfWidth * spec.range * 1.6 + (kind === 'transport' ? spec.tow + bannerPanel[0] + vehicle.length : vehicle.length / 2);
    const path = kind === 'airship' ? planOrbit(frame, { radius: spec.radius, speed: spec.speed, reach }) : planRacetrack(frame, { reach, depth: spec.depth, speed: spec.speed });
    // 매체가 한 번 지나가는 동안 광고 하나(토큰 하나). 시험 소재를 쓴다.
    const creative = kind === 'airship' ? testCreative(base, 'airship', provider) : testCreative(base, 'banner', provider);
    return { kind, vehicle, path, end: kind === 'airship' ? path.angle + path.sense * 2 * reach / path.radius : null, creative,
      gate: exposureGate(creative, entry => log.record({ ...entry, kind, band: clear.band })), started: now, band: clear.band };
  }

  function place(flight, dt) {
    const at = flight.kind === 'airship' ? stepOrbit(flight.path, dt) : stepRoute(flight.path, dt);
    const body = flight.vehicle.body;
    body.matrix.compose(new THREE.Vector3(at.x, at.y, at.z), new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, at.yaw), new THREE.Vector3(1, 1, 1));
    body.matrixWorldNeedsUpdate = true;
    body.updateMatrixWorld(true);
    // 원 선회는 정한 호를 지나면, 경기장형 길은 가까운 다리 끝(첫 경유점)에 닿으면 이번 지나감이 끝난다.
    return flight.kind === 'airship' ? (flight.path.angle - flight.end) * flight.path.sense >= 0 : flight.path.next !== 0;
  }

  return {
    header, log: log.entries,
    get busy() { return measuring; },
    get flying() { return current && { kind: current.kind, band: current.band, token: current.creative.token, best: current.gate.best, done: current.gate.done }; },
    /** 그리기 전: 매체를 움직이거나, 원근 근접 카메라이고 쉴 때가 지났으면 새 매체를 띄운다. */
    update(now, camera, depthTexture) {
      const dt = lastUpdate ? Math.min(.1, (now - lastUpdate) / 1000) : 0;
      lastUpdate = now;
      if (current) {
        if (place(current, dt)) {
          current.vehicle.body.visible = false;
          current = null;
          waitUntil = now + gapMs;
        }
        return;
      }
      if (launching || now < waitUntil || !camera.isPerspectiveCamera || !depthTexture || !pageActive()) return;
      launching = true;
      launch(camera, depthTexture, now).then(flight => {
        launching = false;
        if (!flight) { waitUntil = performance.now() + retryMs; return; }
        current = flight;
        current.vehicle.body.visible = true;
        place(current, 0);
      }, error => { launching = false; waitUntil = performance.now() + retryMs; console.error(error); });
    },
    /** 그린 뒤: 200ms마다 지금 매체의 광고 판을 지도 깊이와 견줘 노출을 센다. */
    measure(now, camera, depthTexture) {
      if (!current || measuring || now - lastMeasure < limits.pollMs || !depthTexture) return;
      lastMeasure = now;
      measuring = true;
      const flight = current, panels = flight.vehicle.panels.map(panel => ({ matrix: panel.matrixWorld.clone(), size: panel.userData.size }));
      id.measure(panels, panels.length, camera, depthTexture).then(results => {
        measuring = false;
        const best = results.slice(0, panels.length).sort((a, b) => b.screenShare - a.screenShare)[0];
        flight.gate.update(performance.now(), best, pageActive());
      }, error => { measuring = false; console.error(error); });
    },
    dispose() {
      scene.remove(group);
      group.traverse(object => { object.geometry?.dispose(); });
      for (const vehicle of Object.values(vehicles)) for (const panel of vehicle.panels) panel.material.dispose();
      airshipMap.dispose();
      bannerMap.dispose();
      material.dispose();
      if (!sharedId) id.dispose();
    },
  };
}
