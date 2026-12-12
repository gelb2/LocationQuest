// 정본: [하늘 광고와 서울 광고 메쉬 기록](../../records/BILLBOARD-ADS-AERIAL-20261212.md#dusksortie-객체-도입)
// DuskSortie의 비행선(L 30)·수송기(C-130J) 모형과 비행 계산(game/flight.js)을 고치지 않고 불러와
// 실제 LocationQuest 지도에 띄우고, 그 위에 광고판(비행선 옆면)과 견인 플래카드를 단다. 운영 코드는 고치지 않는다.
// 노출 판정은 map-probe.js의 깊이 비교 판정을 그대로 쓴다.
import * as probe from './map-probe.js';

const { ads, sample, math: M } = probe;
const scene = window.__scene;
const vehicles = new sample.Group();
vehicles.name = 'Dusk aerial probe';
scene.add(vehicles);

// DuskSortie 단위: 아군기 12.38단위 = 22.18m(gfx/craft.js). 모형과 비행 계산은 이 단위로 돌리고 지도에는 m로 옮긴다.
const unitsPerMetre = 12.38 / 22.18;
const toMetre = 1 / unitsPerMetre;

/** DuskSortie 스크립트를 원래 순서로 불러온다. r128 전역 스크립트라 THREE 전역을 지도와 같은 판(0.187)의 계산용 사본으로 채운다. */
export async function loadDusk(base) {
  window.THREE = { ...M };
  window.DuskGfx = { airScale: Object.freeze({ playerMetres: 22.18, unitsPerMetre }), seaScale: Object.freeze({ unitsPerMeter: .2 }) };
  for (const file of ['game/flight.js', 'gfx/shared.js', 'gfx/parts.js', 'gfx/targets.js', 'gfx/targets-air.js']) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${base}/${file}`;
      script.onload = resolve;
      script.onerror = () => reject(new Error('DuskSortie 파일을 읽지 못했습니다 ' + file));
      document.head.append(script);
    });
  }
  return { flight: Boolean(window.DuskFlight), targets: Boolean(window.DuskGfx.targets) };
}

/** DuskSortie가 만든 모형(근거리 LOD)의 모양을 지도 번들의 메쉬로 옮긴다. 재질은 지도 쪽 정점 색 재질로 바꾼다(DuskSortie 재질은 r128 셰이더 조각을 고친다). */
function duskModel(role) {
  const made = window.DuskGfx.targets.make('air', role, {});
  let near;
  made.object.traverse(o => { if (o.isMesh && !near && /근거리/.test(o.name)) near = o; });
  const source = near.geometry, geometry = new sample.Geometry();
  for (const name of ['position', 'normal', 'color']) {
    const attribute = source.attributes[name];
    if (attribute) geometry.setAttribute(name, new sample.Attribute(attribute.array.slice(), attribute.itemSize));
  }
  if (source.index) geometry.setIndex(Array.from(source.index.array));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const mesh = new sample.Mesh(geometry, new sample.Material({ name: 'Dusk ' + role, vertexColors: true, roughness: .62, metalness: .1 }));
  mesh.scale.setScalar(toMetre);
  const tris = (source.index ? source.index.count : source.attributes.position.count) / 3;
  const size = made.size;
  made.object.traverse(o => { o.geometry?.dispose?.(); });
  return { mesh, tris, size: { length: size.length * toMetre, width: size.width * toMetre, height: size.height * toMetre } };
}

function canvasTexture([width, height], label, ground, ink) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = ink;
  ctx.font = `800 ${Math.round(height * .55)}px "Apple SD Gothic Neo", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, width / 2, height * .54, width * .92);
  const map = new sample.Texture(canvas);
  map.colorSpace = 'srgb';
  map.generateMipmaps = false;
  map.minFilter = 1006;
  return map;
}

function panel([width, height], map) {
  const g = new M.PlaneGeometry(width, height), geometry = new sample.Geometry();
  for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, new sample.Attribute(g.attributes[name].array.slice(), g.attributes[name].itemSize));
  geometry.setIndex(Array.from(g.index.array));
  geometry.computeBoundingSphere();
  g.dispose();
  const mesh = new sample.Mesh(geometry, new sample.Material({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .25, roughness: .7 }));
  mesh.name = 'Ad probe';
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  mesh.userData = { size: [width, height], moving: true };
  ads.add(mesh);
  return mesh;
}

// 광고 면. 비행선 면은 타겟픽 네이티브 320×50(6.4:1)에 맞춘 64×10m, 플래카드는 30×90피트(9.1×27.4m).
export const spec = {
  airship: { role: 'gunboat', panel: [64, 10], texel: [1024, 160], speed: 12, range: 180, radius: 150 },
  transport: { role: 'transport', banner: [27.4, 9.1], texel: [768, 256], tow: 60, speed: 22, range: 120, radius: 150 },
};

/** 비행선: DuskSortie L 30에 양옆 광고판. 기수는 −z, 옆면은 ±x. 외피 반지름 11.95m 바깥 0.4m에 세운다. */
function airship() {
  const model = duskModel(spec.airship.role), group = new sample.Group();
  group.add(model.mesh);
  const map = canvasTexture(spec.airship.texel, '하늘 광고 시험', '#123b5c', '#f3c13a');
  const panels = [panel(spec.airship.panel, map), panel(spec.airship.panel, map)];
  const local = [1, -1].map(side => new M.Matrix4().makeTranslation(side * 12.35, 0, -12).multiply(new M.Matrix4().makeRotationY(side * Math.PI / 2)));
  return { kind: 'airship', group, panels, local, tris: model.tris, size: model.size };
}

/** 수송기: DuskSortie C-130J와 꼬리 뒤 60m의 플래카드(양면 두 장). */
function transport() {
  const model = duskModel(spec.transport.role), group = new sample.Group();
  group.add(model.mesh);
  const { banner, tow } = spec.transport, tail = model.size.length / 2;
  const line = new M.CylinderGeometry(.05, .05, tow, 4).rotateX(Math.PI / 2).translate(0, 0, tail + tow / 2), lineGeometry = new sample.Geometry();
  for (const name of ['position', 'normal']) lineGeometry.setAttribute(name, new sample.Attribute(line.attributes[name].array.slice(), 3));
  lineGeometry.setIndex(Array.from(line.index.array));
  group.add(new sample.Mesh(lineGeometry, new sample.Material({ color: '#30353b' })));
  // 양쪽 판은 서로 반대로 돌려 세웠으므로 같은 그림이 양쪽에서 모두 바로 읽힌다.
  const map = canvasTexture(spec.transport.texel, '배너 광고 시험', '#f7f2e6', '#b22a20');
  const panels = [panel(banner, map), panel(banner, map)];
  // 플래카드는 진행 방향(−z)을 따라 길게 늘어진다: 판의 가로가 z축, 면은 ±x를 본다.
  const z = tail + tow + banner[0] / 2;
  const local = [1, -1].map(side => new M.Matrix4().makeTranslation(side * .05, -banner[1] / 2, z).multiply(new M.Matrix4().makeRotationY(side * Math.PI / 2)));
  return { kind: 'transport', group, panels, local, tris: model.tris + 2 * 4, size: model.size };
}

let camera;
const cameras = new Set(), hook = scene.onBeforeRender;
scene.onBeforeRender = (r, s, cam, rt) => { cameras.add(cam); hook?.(r, s, cam, rt); };
function currentCamera() {
  const at = new M.Vector3(...window.__view().position);
  for (const cam of cameras) if (cam.position.distanceTo(at) < .01) camera = cam;
  cameras.clear();
  return camera;
}

/** 띄우기 전 시야 검사(aerial-probe.js와 같은 규칙): 화면 위쪽 띠 셋을 위에서부터, 판 하나씩 놓아 보인 몫 평균 0.8 이상인 띠. */
async function clearBand(cam, size, range) {
  const checked = [];
  for (const band of [.66, .55, .44]) {
    const shares = [];
    for (const x of [-.35, 0, .35]) {
      const near = new M.Vector3(x, band, -1).unproject(cam), far = new M.Vector3(x, band, 1).unproject(cam);
      const at = near.clone().add(far.sub(near).normalize().multiplyScalar(range));
      const mesh = new sample.Mesh(new sample.Geometry(), new sample.Material());
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldAutoUpdate = false;
      mesh.userData = { size, moving: true };
      mesh.matrix.lookAt(at, cam.position, new M.Vector3(0, 1, 0)).setPosition(at).multiply(new M.Matrix4().makeRotationY(Math.PI));
      mesh.matrixWorld.copy(mesh.matrix);
      ads.add(mesh);
      const { results = [] } = await probe.viewOnce();
      shares.push(results[ads.children.indexOf(mesh)]?.creativeShare ?? 0);
      ads.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    checked.push([band, +mean.toFixed(2)]);
    if (mean >= .9) return { band, checked };
  }
  return { band: null, checked };
}

/**
 * 선회 길: DuskSortie 조기경보기 선회(stepAwacs: 일정 속도로 원을 돈다)와 적기 선회 조종(enemy-ai.js orbit)을 쓴다.
 * 원의 가장 가까운 호가 카메라에서 `range`m, 고른 띠의 높이를 지나도록 원 중심을 카메라 앞 `range + radius`m에 둔다.
 * 그 호에서 기체는 시선에 수직으로 날고 옆면이 카메라를 본다.
 */
function orbitFor(cam, s, band) {
  const forward = new M.Vector3();
  cam.getWorldDirection(forward);
  const flat = new M.Vector3(forward.x, 0, forward.z).normalize();
  const near = new M.Vector3(0, band, -1).unproject(cam), far = new M.Vector3(0, band, 1).unproject(cam);
  const anchor = near.clone().add(far.sub(near).normalize().multiplyScalar(s.range));
  const centre = anchor.clone().addScaledVector(flat, s.radius);
  const a0 = Math.atan2(anchor.z - centre.z, anchor.x - centre.x);
  // 화면 왼쪽에서 오른쪽으로 지나가도록 도는 방향을 고른다.
  const at = a => new M.Vector3(centre.x + Math.cos(a) * s.radius, anchor.y, centre.z + Math.sin(a) * s.radius);
  const sense = at(a0 + .01).project(cam).x > at(a0).project(cam).x ? 1 : -1;
  const reach = (.3687 * s.range * 1.6) / s.radius;
  return { centre, y: anchor.y, radius: s.radius, a0, sense, start: a0 - sense * reach };
}

function startFlight(kind, cam, band) {
  const s = spec[kind], vehicle = kind === 'airship' ? airship() : transport(), orbit = orbitFor(cam, s, band);
  vehicles.add(vehicle.group);
  vehicle.group.matrixAutoUpdate = false;
  const flight = { ...vehicle, s, orbit, angle: orbit.start, band, started: performance.now(), passes: [], current: null };
  if (kind === 'transport') {
    // 수송기는 DuskSortie 질점 비행 계산(flight.js)으로 난다. 단위는 DuskSortie 단위로 바꿔 넣는다.
    const F = window.DuskFlight;
    flight.frame = F.makeFrame({ cruise: s.speed * unitsPerMetre, maxAb: s.speed * unitsPerMetre * 1.4, corner: s.speed * unitsPerMetre * .85,
      vFloor: s.speed * unitsPerMetre * .5, nMax: 2, maxBank: .5, rollRate: .5, maxGamma: .15 });
    const p = new M.Vector3(orbit.centre.x + Math.cos(orbit.start) * orbit.radius, orbit.y, orbit.centre.z + Math.sin(orbit.start) * orbit.radius);
    // 진행 방향: 원의 접선. DuskSortie 전방 = (−sin yaw, 0, −cos yaw).
    const tangent = new M.Vector3(-Math.sin(orbit.start), 0, Math.cos(orbit.start)).multiplyScalar(orbit.sense);
    flight.origin = p.clone();
    flight.ac = F.makeAircraft({ x: 0, y: 0, z: 0, yaw: Math.atan2(-tangent.x, -tangent.z), speed: s.speed * unitsPerMetre });
  }
  return flight;
}

const basis = new M.Matrix4(), q = new M.Quaternion(), e = new M.Euler();
function advance(flight, dt) {
  const { orbit, s } = flight;
  let position, yaw, bank = 0;
  if (flight.kind === 'airship') {
    // stepAwacs: angle += speed·dt / radius.
    flight.angle += orbit.sense * s.speed * dt / orbit.radius;
    position = new M.Vector3(orbit.centre.x + Math.cos(flight.angle) * orbit.radius, orbit.y, orbit.centre.z + Math.sin(flight.angle) * orbit.radius);
    const tangent = new M.Vector3(-Math.sin(flight.angle), 0, Math.cos(flight.angle)).multiplyScalar(orbit.sense);
    yaw = Math.atan2(-tangent.x, -tangent.z);
  } else {
    const F = window.DuskFlight, ac = flight.ac, R = orbit.radius * unitsPerMetre;
    const cx = (orbit.centre.x - flight.origin.x) * unitsPerMetre, cz = (orbit.centre.z - flight.origin.z) * unitsPerMetre;
    // enemy-ai.js orbit: 접선 방향에 반지름 어긋남을 더해 목표 방향을 잡고, 뱅크로 돈다.
    const ox = ac.x - cx, oz = ac.z - cz, r = Math.hypot(ox, oz) || 1, turn = orbit.sense;
    const tangent = Math.atan2(-(-oz * turn), -(ox * turn));
    const heading = tangent - turn * F.clamp((r - R) / R, -.6, .6) * 1.1;
    const error = F.wrapAngle(heading - ac.yaw);
    const cmd = { bank: F.clamp(error * 2.2, -1, 1) * flight.frame.maxBank * .85, gamma: F.clamp(-ac.y * .035, -.1, .1), speed: s.speed * unitsPerMetre };
    for (let left = dt; left > 0; left -= 1 / 60) F.step(ac, cmd, Math.min(1 / 60, left), flight.frame);
    position = new M.Vector3(flight.origin.x + ac.x * toMetre, flight.origin.y + ac.y * toMetre, flight.origin.z + ac.z * toMetre);
    yaw = ac.yaw;
    bank = ac.bank;
    flight.angle = Math.atan2(position.z - orbit.centre.z, position.x - orbit.centre.x);
  }
  e.set(0, yaw, bank, 'YXZ');
  q.setFromEuler(e);
  const world = new M.Matrix4().compose(position, q, new M.Vector3(1, 1, 1));
  flight.group.matrix.copy(world);
  flight.group.updateMatrixWorld(true);
  flight.panels.forEach((mesh, i) => { mesh.matrix.copy(world).multiply(flight.local[i]); mesh.matrixWorld.copy(mesh.matrix); });
}

function remove(flight) {
  vehicles.remove(flight.group);
  flight.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  for (const mesh of flight.panels) { ads.remove(mesh); mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose(); }
}

/** 기체 하나를 선회시키며 200ms마다 판정한다. 화면에 들어온 한 번을 한 '지나감'으로 세고, 그동안 2초 연속 기준을 채우면 노출 1건. */
export async function fly(kind, durationMs) {
  const cam = currentCamera();
  if (!cam?.isPerspectiveCamera) return { error: '원근 카메라가 아니다' };
  const s = spec[kind], clear = await clearBand(cam, kind === 'airship' ? s.panel : s.banner, s.range);
  if (clear.band === null) return { kind, launched: false, checked: clear.checked };
  const flight = startFlight(kind, cam, clear.band);
  let last = performance.now(), running = true;
  const loop = now => {
    if (!running) return;
    advance(flight, Math.min(.1, (now - last) / 1000));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const passes = [];
  let pass = null;
  const started = performance.now();
  while (performance.now() - started < durationMs) {
    const t0 = performance.now(), { results = [] } = await probe.viewOnce();
    const faces = results.filter((r, i) => flight.panels.includes(ads.children[i]));
    const best = faces.sort((a, b) => b.screenShare - a.screenShare)[0];
    const onScreen = best && best.projectedShare > 0;
    if (onScreen && !pass) passes.push(pass = { at: Math.round(t0 - started), polls: 0, passing: 0, run: 0, best: 0, impression: null, maxScreen: 0, angles: [] });
    if (pass) {
      pass.polls++;
      pass.maxScreen = Math.max(pass.maxScreen, +(best?.screenShare * 100 || 0).toFixed(2));
      if (best?.passes) {
        pass.passing++;
        pass.run += 200;
        pass.best = Math.max(pass.best, pass.run);
        pass.angles.push(Math.round(best.angleDegrees));
        if (pass.run >= 2000 && pass.impression === null) pass.impression = Math.round(t0 - started - pass.at);
      } else pass.run = 0;
      if (!onScreen) { pass.ms = Math.round(t0 - started - pass.at); pass = null; }
    }
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 200 - (performance.now() - t0))));
  }
  running = false;
  remove(flight);
  for (const p of passes) { p.angle = p.angles.length ? [Math.min(...p.angles), Math.max(...p.angles)] : null; delete p.angles; delete p.run; }
  return { kind, launched: true, band: clear.band, checked: clear.checked, tris: flight.tris, size: flight.size, lapSeconds: +(2 * Math.PI * s.radius / s.speed).toFixed(1), passes };
}

/** 트리스와 크기만 본다. */
export function budget() {
  const a = airship(), t = transport(), result = { airship: { tris: a.tris, size: a.size }, transport: { tris: t.tris, size: t.size } };
  remove(a);
  remove(t);
  return result;
}
export const frames = probe.frames;
export const viewOnce = probe.viewOnce;
